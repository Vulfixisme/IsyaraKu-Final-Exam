/**
 * Bagian yang sama di belajar.html dan uji.html: kamera, huruf yang terbaca, contoh isyarat,
 * petunjuk, dan daftar huruf. Aturan latihan ada di belajar.js, aturan uji ada di halaman-uji.js.
 */
import { MIN_CONFIDENCE, setFaceCover, setupModelSelect, startDetector } from "./detector.js";

const HAND_PROBLEM_MS = 700; // saran posisi tangan baru tampil setelah masalahnya bertahan selama ini
export const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
export const $ = (id) => document.getElementById(id);

/**
 * Pasang tombol kamera, pilihan model, dan pilihan tutup wajah.
 * onFrame dipanggil setiap frame, onReady setelah kamera menyala atau gagal, onReset setelah pengaturan berubah.
 * Kembalikan { detector, problem, loadingModel }. problem berisi pesan kesalahan kamera, kosong kalau tidak ada.
 */
export function setupCamera({ onFrame, onReady, onReset, showGuide }) {
  const camera = { detector: null, problem: "", loadingModel: false };
  let startCount = 0; // berapa kali Mulai kamera atau Coba lagi ditekan

  /** Pesan dari detector.js. Selain "Memuat ..." dan "Kamera aktif", semuanya kesalahan. */
  function setStatus(text) {
    $("status").textContent = text;
    camera.problem = /^(Memuat|Kamera aktif)/.test(text) ? "" : text;
    showGuide();
  }

  $("btn-start").addEventListener("click", async () => {
    const count = ++startCount;
    $("btn-start").disabled = true;
    $("btn-start").textContent = "Menyalakan kamera…";
    showGuide();
    camera.detector = await startDetector({
      video: $("video"), overlay: $("overlay"), cropView: $("crop"),
      modelName: $("model").value, onStatus: setStatus,
      // Setelah Coba lagi, mode demo dari percobaan sebelumnya masih mengirim frame. Frame itu diabaikan.
      onFrame: (frame) => { if (count === startCount) onFrame(frame); },
    });
    $("btn-start").hidden = !camera.detector.isDemo; // kalau izin kamera ditolak, tombolnya tetap ada
    $("btn-start").disabled = false;
    $("btn-start").textContent = "Coba lagi";
    onReady();
    showGuide();
  });

  setupModelSelect($("model"), async (name) => {
    const { detector } = camera;
    if (!detector || detector.isDemo) return;
    camera.loadingModel = true;
    onReset();
    try {
      await detector.setModel(name);
    } catch {
      $("model").value = detector.modelName;
      setStatus("Model gagal dimuat, model sebelumnya tetap dipakai.");
      setTimeout(() => setStatus("Kamera aktif"), 6000); // petunjuk kembali ke langkah semula
    }
    camera.loadingModel = false;
    onReset();
  });

  $("face-cover").checked = true; // Firefox mengingat pilihan lama setelah halaman dimuat ulang
  $("face-cover").addEventListener("change", () => {
    onReset();
    setFaceCover($("face-cover").checked);
  });
  return camera;
}

/** Ingat saran posisi tangan dari setiap frame. text() mengembalikan sarannya kalau sudah bertahan cukup lama. */
export function createHandCheck() {
  let problem = { text: "", since: 0 };
  return {
    /** "1 tangan terbaca." berarti posisinya sudah baik, jadi bukan masalah. */
    update(frame) {
      let text = "";
      if (frame.hasHand && !/^\d/.test(frame.hint)) text = frame.hint;
      if (frame.hasHand && !text && frame.confidence < MIN_CONFIDENCE) text = "Huruf belum jelas, perbaiki posisi tangan.";
      if (text !== problem.text) problem = { text, since: performance.now() };
    },
    text: () => (performance.now() - problem.since > HAND_PROBLEM_MS ? problem.text : ""),
  };
}

/** Tulis bacaan satu frame: huruf di lingkaran, tiga tebakan teratas, dan keterangan di Pengaturan kamera. */
export function showReading(frame) {
  $("fps").textContent = `${frame.fps.toFixed(0)} fps`;
  $("hand-hint").textContent = frame.hint;
  $("letter").textContent = frame.hasHand ? frame.label : "";
  $("letter").classList.toggle("unsure", frame.confidence < MIN_CONFIDENCE);
  $("top3").replaceChildren(...frame.top3.map(({ label, confidence }) => {
    const li = document.createElement("li");
    li.textContent = `${label} ${Math.round(confidence * 100)}%`;
    return li;
  }));
}

/** Isi cincin di sekeliling huruf, dari 0 sampai 1. */
export function showHold(progress) {
  $("hold-progress").style.setProperty("--hold", progress);
}

/** Tulis hasil di atas kamera. */
export function showResult(kind, text) {
  if ($("result").textContent === text) return; // jangan dibacakan ulang oleh pembaca layar di setiap frame
  $("result").className = `result ${kind}`;
  $("result").textContent = text;
}

/** Tulis petunjuk dan pilih tombol utamanya. */
export function setGuide(text, mainButton, isError) {
  document.body.dataset.main = mainButton;
  if ($("guide").textContent !== text) $("guide").textContent = text; // pembaca layar tidak mengulang kalimat yang sama
  $("guide").classList.toggle("error", isError);
}

export function showExample(letter) {
  $("target").textContent = letter;
  $("example").src = `assets/huruf/${letter}.jpg`;
  $("example").alt = `Contoh isyarat huruf ${letter}`;
}

/** Daftar huruf A sampai Z. Huruf di dalam done diberi centang. Centang huruf drawn tergambar pelan-pelan (gerakannya di CSS). */
export function renderLetters({ target, done, doneText, onSelect, drawn }) {
  const focused = $("letters").contains(document.activeElement);
  $("letters").replaceChildren(...LETTERS.map((letter) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = letter;
    if (done.has(letter)) {
      const tick = document.createElement("i");
      tick.className = letter === drawn ? "tick drawn" : "tick";
      button.append(tick);
    }
    button.setAttribute("aria-label", `Huruf ${letter}${done.has(letter) ? `, ${doneText}` : ""}`);
    if (letter === target) button.setAttribute("aria-current", "true");
    button.addEventListener("click", () => onSelect(letter));
    return button;
  }));
  if (focused) $("letters").querySelector("[aria-current]").focus(); // tombolnya baru, jadi fokus keyboard dikembalikan
}
