/**
 * Uji webcam per huruf di Mode Belajar: baca isyarat 3 detik, lalu simpan gambar dan hasil.csv
 * ke data/uji_webcam_2/ lewat server lokal (src/server_uji.py). Tidak ada yang dikirim ke internet.
 */
import { MIN_CONFIDENCE, MODEL_NAMES, readCrop, topLetters } from "./detector.js";

const READY_MS = 5000; // waktu melihat contoh dan menyiapkan tangan
const READ_MS = 3000; // lama isyarat dibaca
const MOMENTS = [["awal", 0], ["tengah", 0.5], ["akhir", 1]]; // kapan gambar diambil, 0 sampai 1
const TRIES = 3; // jumlah percobaan per huruf
const EXTRA_LETTERS = "MNDPSK"; // huruf yang paling sering salah
const EXTRA_TRIES = 8; // 3 percobaan biasa + 5 tambahan
const CSV_URL = "uji/hasil.csv";
const COLUMNS = ["percobaan", "waktu", "kondisi", "huruf", "momen", "model", "model_kamera",
  "tebakan1", "yakin1", "tebakan2", "yakin2", "tebakan3", "yakin3", "benar",
  "huruf_layar", "yakin_layar", "terbaca", "jumlah_tangan", "fps", "ketajaman", "file_crop", "file_kamera", "tutup_wajah"];

/** Hasil uji sebelumnya, disimpan di browser. */
export function loadResults() {
  try {
    return JSON.parse(localStorage.getItem("hasil-uji-2")) ?? [];
  } catch {
    return [];
  }
}

export function saveResults(results) {
  try {
    localStorage.setItem("hasil-uji-2", JSON.stringify(results));
  } catch { /* hasil hilang saat halaman ditutup, tetapi masih bisa diunduh sekarang */ }
}

/**
 * Satu uji untuk satu huruf. Panggil update di setiap frame kamera.
 * result berisi catatan hasil setelah waktu baca habis, sebelum itu null. shots berisi gambar yang diambil.
 * video diisi null kalau gambar kamera utuh tidak boleh disimpan.
 */
export function createTest(target, model, condition, video, startedAt) {
  const frames = [], shots = [];
  return {
    update(frame, now) {
      const elapsed = now - startedAt;
      if (elapsed < READY_MS) {
        const seconds = Math.ceil((READY_MS - elapsed) / 1000);
        return { progress: 0, message: `Siapkan huruf ${target}: ${seconds}`, result: null };
      }
      frames.push(frame);
      const progress = Math.min((elapsed - READY_MS) / READ_MS, 1);
      const next = MOMENTS[shots.length];
      if (next && progress >= next[1]) shots.push(takeShot(next[0], frame, next[0] === "tengah" ? video : null));
      return {
        progress,
        message: `Tahan huruf ${target}…`,
        result: progress < 1 ? null : { ...summarize(target, model, frames), kondisi: condition },
        shots,
      };
    },
  };
}

/** Salin gambar, karena kanvas asalnya dipakai lagi di frame berikutnya. */
function copyImage(source, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d", { willReadFrequently: true }).drawImage(source, 0, 0, width, height);
  return canvas;
}

/** Simpan satu frame apa adanya, termasuk kalau tangannya tidak terbaca (crop = null). */
function takeShot(moment, frame, video) {
  const crop = frame.crop ? copyImage(frame.crop, frame.crop.width, frame.crop.height) : null;
  return {
    moment,
    crop,
    photo: video ? copyImage(video, video.videoWidth, video.videoHeight) : null,
    top3: frame.probs ? topLetters(frame.probs) : [],
    screen: frame.top3[0],
    hands: frame.hands,
    fps: frame.fps,
  };
}

/**
 * Nilai ketajaman: seberapa besar beda tiap piksel dengan 4 tetangganya (varians Laplacian).
 * Gambar buram bernilai kecil. Bintik menaikkan nilainya, jadi gambarnya tetap harus dilihat.
 */
function sharpness(canvas) {
  const { width, height } = canvas;
  const { data } = canvas.getContext("2d").getImageData(0, 0, width, height);
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++) gray[i] = 0.299 * data[4 * i] + 0.587 * data[4 * i + 1] + 0.114 * data[4 * i + 2];
  let sum = 0, sumSquares = 0, count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const edge = gray[i - 1] + gray[i + 1] + gray[i - width] + gray[i + width] - 4 * gray[i];
      sum += edge;
      sumSquares += edge * edge;
      count += 1;
    }
  }
  return sumSquares / count - (sum / count) ** 2;
}

/** Kirim satu file ke server lokal. Gagal = error dengan alasannya. */
async function send(url, body) {
  const response = await fetch(url, { method: "POST", body });
  if (!response.ok) throw new Error(await response.text());
}

/**
 * Hitung percobaan yang sudah tersimpan di hasil.csv, contoh: { "M|cahaya biasa": 2 }.
 * Kembalikan null kalau halaman tidak dibuka lewat pdm run uji, jadi hasilnya tidak bisa disimpan.
 */
export async function countTries() {
  const response = await fetch(CSV_URL).catch(() => null);
  if (!response || response.status === 404) return null;
  if (!response.ok) throw new Error(await response.text());
  const text = await response.text();
  if (!text) await send(CSV_URL, `${COLUMNS.join(",")}\n`); // judul kolom, sekaligus mengetes penyimpanan
  const counts = {}, seen = new Set();
  for (const line of text.trim().split("\n").slice(1)) {
    const [id, , condition, letter] = line.split(",");
    if (seen.has(id)) continue;
    seen.add(id);
    const key = `${letter}|${condition}`;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

/**
 * Huruf berikutnya: dipilih dari huruf yang paling sedikit diuji, jadi 26 huruf selesai dulu
 * sebelum ada yang diulang. random = true mengacak urutannya, false berarti urut abjad.
 * Kembalikan { letter, done, total }. letter = null kalau semua sudah cukup.
 */
export function nextLetter(letters, counts, condition, random = false) {
  const tries = (letter) => counts[`${letter}|${condition}`] ?? 0;
  const goal = (letter) => (EXTRA_LETTERS.includes(letter) ? EXTRA_TRIES : TRIES);
  const left = letters.filter((letter) => tries(letter) < goal(letter));
  const fewest = Math.min(...left.map(tries));
  const options = left.filter((letter) => tries(letter) === fewest);
  return {
    letter: options[random ? Math.floor(Math.random() * options.length) : 0] ?? null,
    done: letters.reduce((sum, letter) => sum + Math.min(tries(letter), goal(letter)), 0),
    total: letters.reduce((sum, letter) => sum + goal(letter), 0),
  };
}

async function sendImage(name, canvas) {
  await send(`uji/${name}`, await new Promise((resolve) => canvas.toBlob(resolve, "image/png")));
}

/** Simpan gambar satu percobaan dan barisnya di hasil.csv (satu per crop per model). Kembalikan jumlah gambar. */
export async function saveTest(result, shots) {
  const id = `${result.waktu.replace(/[-:]/g, "").replace(" ", "_")}_${result.huruf}`; // 20261227_140322_M
  const photoShot = shots.find((shot) => shot.photo);
  const photoName = photoShot ? `${id}_kamera.png` : "";
  if (photoShot) await sendImage(photoName, photoShot.photo);

  const rows = [];
  for (const shot of shots) {
    const cropName = shot.crop ? `${id}_${shot.moment}.png` : "";
    if (shot.crop) await sendImage(cropName, shot.crop);
    for (const model of Object.keys(MODEL_NAMES)) {
      const isCamera = model === result.model; // model yang sedang dipakai kamera
      let guesses = [];
      if (shot.crop) guesses = isCamera ? shot.top3 : await readCrop(shot.crop, model);
      const cells = [0, 1, 2].flatMap((i) => (guesses[i] ? [guesses[i].label, guesses[i].confidence.toFixed(3)] : ["", ""]));
      rows.push([id, result.waktu, result.kondisi, result.huruf, shot.moment, model, isCamera ? 1 : 0,
        ...cells, guesses[0]?.label === result.huruf ? 1 : 0,
        isCamera && shot.screen ? shot.screen.label : "", isCamera && shot.screen ? shot.screen.confidence.toFixed(3) : "",
        isCamera ? result.terbaca : "", shot.hands, shot.fps.toFixed(1),
        shot.crop ? sharpness(shot.crop).toFixed(1) : "", cropName, photoName, result.tutup_wajah]);
    }
  }
  await send(CSV_URL, rows.map((row) => `${row.join(",")}\n`).join(""));
  return shots.filter((shot) => shot.crop).length + (photoShot ? 1 : 0);
}

/** Ringkas semua frame menjadi satu catatan. Huruf dianggap terbaca kalau muncul di minimal separuh frame. */
function summarize(target, model, frames) {
  const read = frames.filter((frame) => frame.confidence >= MIN_CONFIDENCE);
  const count = (letter) => read.filter((frame) => frame.label === letter).length;
  const most = read.map((frame) => frame.label).sort((a, b) => count(b) - count(a))[0];
  const letter = most && count(most) >= frames.length / 2 ? most : "";
  const average = (values) => values.reduce((sum, v) => sum + v, 0) / (values.length || 1);
  const percent = (part) => Math.round(100 * part / frames.length);
  return {
    waktu: new Date().toLocaleString("sv-SE"), // format 2026-12-27 14:03:22
    model,
    huruf: target,
    terbaca: letter,
    benar: letter === target ? 1 : 0,
    keyakinan: Math.round(100 * average(read.filter((frame) => frame.label === letter).map((frame) => frame.confidence))),
    persen_frame_benar: percent(count(target)),
    persen_frame_dua_tangan: percent(frames.filter((frame) => frame.hands === 2).length),
    jumlah_frame: frames.length,
    tutup_wajah: frames[0].faceCover ? 1 : 0,
    fps: Number(average(frames.map((frame) => frame.fps)).toFixed(1)),
  };
}

/** Unduh semua catatan sebagai uji_webcam.csv. */
export function downloadCsv(results) {
  const lines = [Object.keys(results.at(-1)), // catatan terbaru punya kolom paling lengkap
    ...results.map((result) => Object.values(result))];
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([lines.map((line) => line.join(",")).join("\n")], { type: "text/csv" }));
  link.download = "uji_webcam.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}
