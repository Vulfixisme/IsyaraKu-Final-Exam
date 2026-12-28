/**
 * Halaman uji webcam (uji.html): huruf muncul bergantian, hasilnya disimpan ke data/uji_webcam_2/.
 * Buka lewat pdm run uji. Cara menilai dan menyimpannya ada di uji.js.
 */
import { MODEL_NAMES, loadModel } from "./detector.js";
import { $, LETTERS, createHandCheck, renderLetters, setGuide, setupCamera, showExample, showHold, showReading, showResult } from "./halaman-huruf.js";
import { countTries, createTest, downloadCsv, loadResults, nextLetter, saveResults, saveTest } from "./uji.js";

const handCheck = createHandCheck();
const camera = setupCamera({ onFrame, onReady, onReset: retry, showGuide });

let target = "A";
let lastTested = null; // huruf yang baru diuji, dipakai tombol Ulangi
let test = null; // uji huruf yang sedang berjalan
let running = false; // uji berlanjut sendiri ke huruf berikutnya sampai tombol Berhenti ditekan
let results = loadResults();
let tries = null; // jumlah percobaan per huruf dan kondisi. null = halaman ini tidak bisa menyimpan hasil
let saving = false; // gambar sedang ditulis, uji berikutnya menunggu

const cameraOn = () => Boolean(camera.detector && !camera.detector.isDemo);

/** Satu kalimat petunjuk sesuai langkah sekarang. Yang paling mendesak diperiksa lebih dulu. */
function guideText() {
  if (camera.problem) return camera.problem;
  if ($("btn-start").disabled) return "Siapkan tangan di depan dada sambil menunggu kamera menyala.";
  if (!camera.detector) return "Tekan Mulai kamera, lalu tekan Mulai uji.";
  if (handCheck.text()) return handCheck.text();
  if (running) return "Ikuti huruf yang muncul, uji lanjut sendiri sampai Berhenti ditekan.";
  return "Tekan Mulai uji, lalu ikuti huruf yang muncul.";
}

/** Tombol utamanya Mulai kamera, lalu Mulai uji. Selama uji berjalan, tombol Berhenti tetap berupa teks. */
function showGuide() {
  setGuide(guideText(), !cameraOn() ? "start" : running ? "stop" : "test", Boolean(camera.problem));
}

/** Daftar huruf. Tanda centang berarti hasilnya sudah tersimpan untuk kondisi ini. */
function showLetters() {
  const done = new Set(LETTERS.filter((letter) => tries?.[`${letter}|${$("condition").value}`]));
  $("letters-title").textContent = `Sudah diuji: ${done.size} dari 26`;
  renderLetters({ target, done, doneText: "sudah diuji", onSelect: setTarget });
}

function setTarget(letter) {
  target = letter;
  lastTested = null;
  showExample(letter);
  retry();
  showProgress();
}

/** Batalkan uji yang sedang berjalan, supaya satu catatan tidak berisi dua huruf, model, atau kondisi. */
function retry() {
  running = false;
  showHold(0);
  stopTest();
  showResult("", "");
  showLetters();
  showGuide();
}

/** Hentikan uji. Tombolnya mati kalau hasilnya tidak bisa disimpan. Mode demo tidak dicatat. */
function stopTest() {
  test = null;
  $("btn-test").disabled = (saving && !running) || camera.loadingModel || !tries || !cameraOn();
  $("btn-test").textContent = running ? "Berhenti" : "Mulai uji";
}

/** Tanda besar di bawah tombol uji: hasilnya tersimpan atau tidak. */
function showSaved(kind, text) {
  $("save-status").className = `save-status ${kind}`;
  $("save-status").textContent = text;
}

/** Tampilkan berapa kali huruf ini sudah diuji dan berapa yang selesai. */
function showProgress() {
  if (!tries || !cameraOn()) return;
  const condition = $("condition").value;
  const { done, total } = nextLetter(LETTERS, tries, condition);
  $("test-progress").textContent = `Huruf ${target} sudah diuji ${tries[`${target}|${condition}`] ?? 0} kali `
    + `(${condition}). Semua huruf: ${done} dari ${total} percobaan.`;
}

/** Pindah ke huruf uji berikutnya. Kembalikan huruf itu, atau null kalau semua sudah selesai. */
function pickNext() {
  if (!tries || !cameraOn()) return null;
  const { letter } = nextLetter(LETTERS, tries, $("condition").value, $("random").checked);
  setTarget(letter ?? target);
  return letter;
}

/** Kamera menyala atau gagal: tombol uji mulai bisa dipakai. */
function onReady() {
  stopTest();
  pickNext();
}

/** Mulai uji huruf yang sedang tampil. Setelah tersimpan, uji berlanjut sendiri ke huruf berikutnya. */
function startTest() {
  retry();
  running = true;
  const video = $("save-photo").checked ? $("video") : null;
  test = createTest(target, camera.detector.modelName, $("condition").value, video, performance.now());
  $("btn-test").textContent = "Berhenti";
  showGuide();
}

/** Lanjutkan uji dengan satu frame, lalu catat hasilnya kalau sudah selesai. */
async function runTest(frame) {
  const { progress, message, result, shots } = test.update(frame, performance.now());
  showHold(progress);
  if (!result) {
    showResult("", message);
    return;
  }
  saving = true;
  stopTest();
  showResult("", "Menyimpan…");
  showSaved("", "Menyimpan…");
  try {
    await Promise.all(Object.keys(MODEL_NAMES).map((name) => loadModel(name))); // crop yang sama dibaca semua model
    const images = await saveTest(result, shots);
    showSaved("ok", `✓ TERSIMPAN: huruf ${result.huruf} ${result.terbaca ? `terbaca ${result.terbaca}` : "tidak terbaca"}, `
      + `${images} gambar, pukul ${result.waktu.slice(11)}`);
  } catch (error) {
    console.error(error);
    showResult("bad", `Huruf ${result.huruf} gagal disimpan. Ulangi hurufnya.`);
    showSaved("bad", `✗ TIDAK TERSIMPAN: ${error.message}`);
    running = false;
    return;
  } finally {
    saving = false;
    stopTest();
  }
  results.push(result);
  saveResults(results);
  renderResults();
  const key = `${result.huruf}|${result.kondisi}`;
  tries[key] = (tries[key] ?? 0) + 1;
  const keepGoing = running; // false kalau Berhenti ditekan saat gambar disimpan
  const next = pickNext();
  if (keepGoing && next) startTest();
  if (!next) showResult("ok", "Semua huruf untuk kondisi ini selesai diuji.");
  lastTested = result.huruf;
}

/** Tabel hasil uji: satu baris per huruf, satu kolom per model. */
function renderResults() {
  const models = Object.keys(MODEL_NAMES);
  const fillRow = (row, texts) => row.replaceChildren(...texts.map((text, i) => {
    const cell = document.createElement(i === 0 || row.id === "test-head" ? "th" : "td");
    cell.textContent = text;
    return cell;
  }));
  /** Contoh: "2 dari 3 benar (salah: M)". */
  const describe = (letter, model) => {
    const tests = results.filter((r) => r.huruf === letter && r.model === model);
    if (!tests.length) return "–";
    const wrong = tests.filter((r) => !r.benar).map((r) => r.terbaca || "tidak terbaca");
    return `${tests.length - wrong.length} dari ${tests.length} benar${wrong.length ? ` (salah: ${wrong.join(", ")})` : ""}`;
  };
  const total = (model) => {
    const tests = results.filter((r) => r.model === model);
    if (!tests.length) return "–";
    const correct = tests.filter((r) => r.benar).length;
    const fps = tests.reduce((sum, r) => sum + r.fps, 0) / tests.length;
    return `${correct} dari ${tests.length} benar (${Math.round(100 * correct / tests.length)}%), ${fps.toFixed(0)} fps`;
  };
  $("test-table").hidden = $("test-actions").hidden = !results.length;
  fillRow($("test-head"), ["Huruf", ...models.map((model) => MODEL_NAMES[model].split(" (")[0])]);
  $("test-rows").replaceChildren(...LETTERS.filter((letter) => results.some((r) => r.huruf === letter)).map((letter) => {
    const row = document.createElement("tr");
    fillRow(row, [letter, ...models.map((model) => describe(letter, model))]);
    return row;
  }));
  fillRow($("test-total"), ["Total", ...models.map(total)]);
}

function onFrame(frame) {
  showReading(frame);
  handCheck.update(frame);
  showGuide();
  if (test) runTest(frame);
}

$("btn-test").addEventListener("click", () => (running ? retry() : startTest()));
$("btn-retry").addEventListener("click", () => {
  setTarget(lastTested ?? target);
  if (!$("btn-test").disabled) startTest(); // huruf tadi langsung diuji lagi
});
$("condition").addEventListener("change", () => { retry(); pickNext(); });
$("random").addEventListener("change", () => { retry(); pickNext(); });
$("save-photo").checked = false; // wajah bisa ikut terekam, jadi selalu dipilih ulang setiap halaman dibuka
$("save-photo").addEventListener("change", retry);
$("btn-download").addEventListener("click", () => downloadCsv(results));
$("btn-clear").addEventListener("click", () => {
  if (!confirm(`Hapus ${results.length} hasil uji? Unduh CSV dulu kalau masih diperlukan.`)) return;
  results = [];
  saveResults(results);
  renderResults();
});
renderResults();
setTarget("A");

try {
  tries = await countTries();
  if (tries) {
    showSaved("ok", "✓ Penyimpanan siap. Belum ada huruf yang diuji sejak halaman dibuka.");
  } else {
    showSaved("bad", "✗ Alamat ini tidak menyimpan hasil uji. Jalankan pdm run uji, lalu buka http://localhost:8001/uji.html");
  }
  retry();
  pickNext();
} catch (error) {
  showSaved("bad", `✗ Hasil uji tidak bisa disimpan: ${error.message}`);
}
