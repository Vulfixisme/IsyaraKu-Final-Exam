/** Mode Belajar: tirukan contoh huruf, lalu lihat hasilnya. Uji webcam ada di uji.html. */
import { TWO_HAND_LETTERS, createHoldTracker } from "./detector.js";
import { $, LETTERS, createHandCheck, renderLetters, setGuide, setupCamera, showExample, showHold, showReading, showResult } from "./halaman-huruf.js";

const tracker = createHoldTracker({ holdMs: 1000, needBothHands: true });
const handCheck = createHandCheck();
const camera = setupCamera({ onFrame, onReady: showGuide, onReset: retry, showGuide });

let target = "A";
let practiced = false; // huruf ini baru saja tepat: mulai lagi sendiri setelah tangan diturunkan
let handSeen = 0; // kapan tangan terakhir terlihat
let learned = loadLearned();
let tip = ""; // langkah berikutnya setelah isyarat dinilai

/** Huruf yang pernah tepat, disimpan di browser. */
function loadLearned() {
  try {
    return new Set(JSON.parse(localStorage.getItem("huruf-tepat")) ?? []);
  } catch {
    return new Set();
  }
}

function saveLearned() {
  try {
    localStorage.setItem("huruf-tepat", JSON.stringify([...learned]));
  } catch { /* kemajuan tidak tersimpan, latihan tetap jalan */ }
}

/** Satu kalimat petunjuk sesuai langkah sekarang. Yang paling mendesak diperiksa lebih dulu. */
function guideText() {
  if (camera.problem) return camera.problem;
  if ($("btn-start").disabled) return "Siapkan tangan di depan dada sambil menunggu kamera menyala.";
  if (!camera.detector) return "Nyalakan kamera, lalu tirukan contohnya.";
  if (handCheck.text() && !practiced) return handCheck.text();
  if (tip) return tip;
  if (learned.has(target)) return `Huruf ${target} sudah tepat, ulangi atau lanjut ke huruf berikutnya.`;
  return "Tirukan contohnya, lalu tahan 1 detik.";
}

/** Tombol utamanya Mulai kamera, lalu Huruf berikutnya kalau huruf ini sudah tepat. */
function showGuide() {
  const cameraOn = camera.detector && !camera.detector.isDemo;
  setGuide(guideText(), !cameraOn ? "start" : learned.has(target) ? "next" : "practice", Boolean(camera.problem));
}

/** drawn: huruf yang baru saja tepat, centangnya digambar. */
function showLetters(drawn) {
  $("letters-title").textContent = `Sudah tepat: ${learned.size} dari 26`;
  $("btn-relearn").hidden = !learned.size;
  renderLetters({ target, done: learned, doneText: "sudah tepat", onSelect: setTarget, drawn });
}

function setTarget(letter) {
  target = letter;
  showExample(letter);
  retry();
}

/** Mulai lagi dari awal untuk huruf yang sama. */
function retry() {
  practiced = false;
  tip = "";
  showHold(0);
  tracker.reset();
  showResult("", "");
  showLetters();
  showGuide();
}

function onFrame(frame) {
  showReading(frame);
  handCheck.update(frame);
  showGuide();
  if (frame.hasHand) handSeen = performance.now();
  if (practiced && performance.now() - handSeen > 1000) retry();
  if (practiced) return; // sudah dinilai, tunggu tangan diturunkan
  const { progress, locked, oneHandOnly } = tracker.update(frame, performance.now());
  showHold(progress);
  if (!locked && !oneHandOnly) return;
  if (locked === target) {
    practiced = true;
    learned.add(target);
    saveLearned();
    showLetters(target);
    showResult("ok", `Tepat, ini ${locked} (yakin ${Math.round(frame.confidence * 100)}%)`);
    tip = "Turunkan tangan untuk mengulang, atau lanjut ke huruf berikutnya.";
  } else if (frame.hands === 1 && TWO_HAND_LETTERS.includes(target)) {
    showResult("bad", "Baru 1 tangan terbaca");
    tip = `Huruf ${target} memakai 2 tangan, geser sedikit supaya keduanya terlihat.`;
  } else {
    showResult("bad", `Terbaca ${frame.label}, bukan ${target}`);
    tip = "Bandingkan dengan contoh, lalu ulangi isyaratmu.";
  }
}

$("btn-relearn").addEventListener("click", () => {
  if (!confirm("Kosongkan semua tanda huruf yang sudah tepat?")) return;
  learned = new Set();
  saveLearned();
  retry();
});
$("btn-next").addEventListener("click", () => setTarget(LETTERS[(LETTERS.indexOf(target) + 1) % LETTERS.length]));
setTarget("A");
