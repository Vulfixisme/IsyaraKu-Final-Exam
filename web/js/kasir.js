/**
 * Mode Kasir, layar pelanggan.
 * Isyarat -> huruf -> saran menu -> pesanan -> suara. Balasan kasir tampil sebagai teks.
 * Kalau layar-kasir.html terbuka di jendela lain, kontrol kasir pindah ke sana lewat BroadcastChannel.
 */
import { createReplyControls } from "./balasan.js";
import { MIN_CONFIDENCE, createHoldTracker, setupModelSelect, startDetector } from "./detector.js";
import { slideIn } from "./gerak.js";
import { calculate, findExact, loadMenu, rupiah, splitOpening, suggest } from "./menu.js";
import { hasIndonesianVoice, listenSpeaking, speak } from "./suara.js";

const HAND_DOWN_MS = 1500; // tangan turun selama ini berarti kata selesai
const GUESS_DOWN_MS = 3000; // kalimat yang baru tebakan menunggu lebih lama, supaya pelanggan sempat lanjut mengeja
const GUESS_LETTERS = 4; // kalimat baru ditebak setelah huruf sebanyak ini, misalnya SAYA
const HAND_RESET_MS = 600; // setelah pindah antara huruf dan jari, tangan turun selama ini baru dibaca lagi
const HAND_RESET_MAX_MS = 3000; // paling lama menunggu, kalau benda lain terus terbaca sebagai tangan
const HAND_PROBLEM_MS = 700; // saran posisi tangan baru tampil setelah masalahnya bertahan selama ini
const SUBTITLE_MS = 4000; // subtitle ucapan tampil minimal selama ini
const SUBTITLE_LETTER_MS = 120; // kalimat panjang tampil lebih lama: 120 ms per huruf

const $ = (id) => document.getElementById(id);
const channel = new BroadcastChannel("isyaraku");
const tracker = createHoldTracker({ holdMs: 1000 });
const menu = await loadMenu();

let detector = null;
let mode = "huruf";        // "angka" (jumlah jari) setelah COMBO atau PAKET dieja, lihat setSpelling
let resetSince = null;     // saat mode berganti. Isyarat yang masih terangkat belum dibaca sampai tangan turun
let spelling = "";
let signed = false;        // ejaan sekarang memuat huruf dari kamera
let spokenSpelling = "";   // ejaan terakhir yang sudah diucapkan
let spokenSentence = "";   // sama, tetapi hanya untuk kalimat, lihat addLetter
let spellingSince = 0;     // saat ejaan terakhir berubah
let corrected = false;     // Hapus baru ditekan, dan belum ada huruf baru
let lastSpoken = "";       // kalimat terakhir yang diucapkan, dipakai Ulangi suara
let subtitleTimer = 0;
let handDownSince = null;
let order = emptyOrder();
let cameraProblem = "";    // pesan kesalahan kamera, kosong kalau tidak ada
let handProblem = { text: "", since: 0 }; // saran posisi tangan dari frame terakhir
let startCount = 0;        // berapa kali Mulai kamera atau Coba lagi ditekan

function emptyOrder() {
  // status: "draf" | "terkirim"
  return { lines: [], note: "", viaSign: false, discountApproved: false, status: "draf" };
}

function setStep(number) {
  document.querySelectorAll("#steps li").forEach((li, i) => {
    if (i + 1 === number) li.setAttribute("aria-current", "step");
    else li.removeAttribute("aria-current");
  });
}

/** Satu kalimat petunjuk sesuai langkah sekarang. Yang paling mendesak diperiksa lebih dulu. */
function guideText() {
  const hasOrder = order.lines.length > 0 || order.note !== "";
  const started = spelling !== "" || hasOrder;
  if (cameraProblem && !(detector?.isDemo && started)) return cameraProblem;
  if ($("btn-start").disabled) return "Siapkan tangan di depan dada sambil menunggu kamera menyala.";
  if (resetSince !== null && handDownSince === null) {
    return mode === "angka" ? "Turunkan tangan dulu, lalu angkat jari sesuai nomor combo."
      : `Turunkan tangan dulu, lalu ${hasOrder ? "isyaratkan menu lain" : "lanjut mengeja"}.`;
  }
  if (handProblem.text && performance.now() - handProblem.since > HAND_PROBLEM_MS) return handProblem.text;
  if (mode === "angka") return "Angkat jari sesuai nomor combo, tahan 1 detik.";
  if (spelling && !isSentenceDone()) {
    const [best] = suggest(menu.entries, spelling);
    if (!best) {
      if (spelling.endsWith(" ")) return "Isyaratkan kata berikutnya.";
      return handDownFor() > HAND_RESET_MS ? "Segera diucapkan. Angkat tangan kalau mau lanjut mengeja."
        : "Tidak ada di menu. Turunkan tangan untuk mengucapkannya.";
    }
    const last = spelling.at(-1);
    const next = splitGuess(best.text)[2].match(/[a-z]/i)?.[0].toUpperCase(); // huruf berikutnya, spasi dan koma dilewati
    if (next === last) return `Huruf ${last} dua kali: turunkan tangan dulu, lalu isyaratkan lagi.`;
    if (best.isPackage) return `Tekan "Ya, pilih combo", atau lanjut mengeja ${best.text.toUpperCase()}.`;
    if (best.isSentence) {
      if (speakDelay() === Infinity) return 'Tekan "Ya, ucapkan" kalau kalimatnya benar, atau lanjut mengeja.';
      return handDownFor() > HAND_RESET_MS ? "Segera diucapkan. Angkat tangan kalau mau lanjut mengeja."
        : "Turunkan tangan untuk mengucapkannya, atau lanjut mengeja.";
    }
    return 'Tekan "Ya, tambah" kalau menunya benar, atau lanjut mengeja.';
  }
  if (order.status === "terkirim") {
    return $("reply").textContent ? "Baca balasan kasir di kamera, lalu jawab dengan isyarat." : "Pesanan terkirim, tunggu balasan kasir.";
  }
  if (hasOrder) return "Isyaratkan menu lain, atau tekan Kirim pesanan.";
  if (!detector) return "Tekan Mulai kamera, lalu isyaratkan pesananmu.";
  return "Eja nama menu atau COMBO, tahan tiap huruf 1 detik.";
}

/** Tombol utama saat ini: Ya, tambah kalau ada menu yang cocok, Kirim pesanan kalau pesanan berisi, selain itu Mulai kamera. */
function mainButton() {
  if ($("suggestions").children.length && !isSentenceDone()) return "add";
  return $("btn-send").disabled ? "start" : "send";
}

/** Perbarui petunjuk dan tombol utama. Dipanggil setiap kali ejaan, pesanan, kamera, atau balasan berubah. */
function showGuide() {
  document.body.dataset.main = mainButton();
  const text = guideText();
  const guide = $("camera-hint");
  if (guide.textContent !== text) guide.textContent = text; // pembaca layar tidak mengulang kalimat yang sama
  guide.classList.toggle("error", text === cameraProblem);
}

function makeButton(text, className, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  button.addEventListener("click", onClick);
  return button;
}

function makePrice(value) {
  const price = document.createElement("span");
  price.className = "price";
  price.textContent = rupiah(value);
  return price;
}

/** Subtitle di bawah kamera, seperti di film: huruf yang sudah masuk, atau kalimat yang sedang diucapkan. */
function showSubtitle(text) {
  clearTimeout(subtitleTimer);
  $("spoken").textContent = text;
  $("spoken").style.setProperty("--length", text.length); // CSS mengecilkan kalimat yang panjang
}

/** Ucapkan teks dan tulis juga di kamera, supaya pelanggan Tuli tahu apa yang didengar kasir. */
function say(text) {
  lastSpoken = text[0].toUpperCase() + text.slice(1);
  showSubtitle(lastSpoken);
  // Setelah itu subtitle kembali ke huruf yang sudah masuk. Kalau belum ada huruf, subtitle hilang.
  subtitleTimer = setTimeout(() => showSubtitle(typedText()), Math.max(SUBTITLE_MS, text.length * SUBTITLE_LETTER_MS));
  showActions();
  speak(text);
}

/** Hapus dan Spasi tampil selama ada huruf. Ulangi suara tetap tampil selama ada ucapan yang bisa diulang.
 *  Saat memilih paket cukup Hapus, supaya daftar paket dan pesanan muat. */
function showActions() {
  $("btn-delete").hidden = !spelling;
  $("btn-space").hidden = !spelling || mode === "angka";
  $("btn-repeat").hidden = mode === "angka" || !lastSpoken;
}

/* ---------- Ejaan dan saran ---------- */

/** Bagi nama menu menjadi [sebelum, sudah dieja, sisa]. Ejaan "LAT" untuk "Aren Latte" menjadi ["Aren ", "Lat", "te"]. */
function splitGuess(name) {
  const letters = (text) => text.toUpperCase().replace(/[^A-Z]/g, "");
  const typed = letters(spelling);
  const words = [...name.matchAll(/\S+/g)].map((word) => word.index);
  const start = words.find((index) => letters(name.slice(index)).startsWith(typed)) ?? 0;
  let end = start;
  while (end < name.length && letters(name.slice(start, end)).length < typed.length) end += 1;
  return [name.slice(0, start), name.slice(start, end), name.slice(end)];
}

/** Huruf yang sudah masuk, dengan spasi dari kalimat atau menu yang cocok: "SAYAMAU" menjadi "SAYA MAU". */
function typedText() {
  const [best] = suggest(menu.entries, spelling);
  return best ? splitGuess(best.text)[1].toUpperCase() : splitOpening(spelling);
}

/** Huruf yang sudah masuk hitam (<b>), sisa tebakan abu-abu (<span>). Kalau tidak ada tebakan, tulis ejaannya saja. */
function showSpelling(guess, hasNewLetter) {
  const name = guess ?? splitOpening(spelling);
  const [before, typed] = guess ? splitGuess(guess) : ["", name];
  const end = before.length + typed.length; // huruf sebelum posisi ini sudah dieja
  const parts = [[0, before.length, "span"], [before.length, end - 1, "b"], [end - 1, end, "b"], [end, name.length, "span"]];
  const words = name ? name.split(" ") : [];
  let start = 0;
  // Satu <span> per kata, supaya nama yang turun baris tidak terpotong di tengah kata.
  $("spelling").replaceChildren(...words.flatMap((word) => {
    const box = document.createElement("span");
    for (const [from, to, tag] of parts) {
      const text = name.slice(Math.max(from, start), Math.min(to, start + word.length));
      if (!text) continue;
      const part = document.createElement(tag);
      part.textContent = text;
      box.append(part);
    }
    start += word.length + 1;
    return [box, " "];
  }));
  if (hasNewLetter) slideIn([...$("spelling").querySelectorAll("b")].at(-1), { y: 16 });
  $("spelling").style.setProperty("--length", name.length); // CSS mengecilkan nama yang panjang
  $("suggestion-hint").textContent = spelling && `Ejaan ${spelling}. ${guess ? `Menu yang cocok: ${guess}.` : ""}`;
}

function setSpelling(text) {
  const hasNewLetter = text.length > spelling.length && !text.endsWith(" ");
  spelling = text;
  spellingSince = performance.now();
  if (!spelling) signed = false;
  if (!spelling.startsWith(spokenSpelling)) spokenSpelling = "";
  if (!spelling.startsWith(spokenSentence)) spokenSentence = "";
  showSubtitle(typedText());
  const suggestions = suggest(menu.entries, spelling);
  showSpelling(suggestions[0]?.text, hasNewLetter);
  // COMBO atau PAKET sudah lengkap: kamera membaca jumlah jari. Selain itu, kamera membaca huruf.
  const choosingPackage = Boolean(findExact(menu.entries, spelling)?.isPackage);
  if (choosingPackage !== (mode === "angka")) setMode(choosingPackage ? "angka" : "huruf");
  // Saran pertama menjadi tombol Ya, tambah. Saran lain tampil sebagai nama menu.
  $("suggestions").replaceChildren(...(choosingPackage ? [] : suggestions).map((entry, i) => {
    const add = entry.item ? "Ya, tambah" : entry.isPackage ? "Ya, pilih combo" : entry.isSentence ? "Ya, ucapkan" : "Ya, tambah catatan";
    const button = makeButton(i ? entry.text : add, "suggestion", () => chooseEntry(entry));
    if (entry.item) button.append(makePrice(entry.item.harga));
    if (!i) button.setAttribute("aria-label", `${add} ${entry.text} ${entry.item ? rupiah(entry.item.harga) : ""}`.trim());
    return button;
  }));
  if (spelling) setStep(2);
  showActions();
  showGuide();
}

/**
 * Tambah satu huruf dari kamera. Setelah kalimat diucapkan, huruf yang tidak cocok lagi memulai kata baru.
 * Contoh: SAYA (sudah diucapkan) lalu M menjadi SAYAM, tetapi SAYA lalu L menjadi L.
 * Setelah tombol Spasi, huruf selalu melanjutkan kalimat yang sama.
 */
function addLetter(letter) {
  const text = spelling + letter;
  const isNewWord = spokenSentence !== "" && !spelling.endsWith(" ") && !suggest(menu.entries, text).length;
  corrected = false;
  setSpelling(isNewWord ? text.slice(spokenSentence.length) : text);
}

/** Benar kalau ejaan di layar adalah kalimat yang baru saja diucapkan. Kalimat tidak masuk pesanan, jadi tidak ada lagi yang perlu ditekan. */
function isSentenceDone() {
  return spelling !== "" && spelling === spokenSentence;
}

/** Sudah berapa lama tangan turun. Dihitung lagi dari nol kalau ejaan berubah, misalnya setelah Hapus ditekan. */
function handDownFor() {
  return handDownSince === null ? 0 : performance.now() - Math.max(handDownSince, spellingSince);
}

/**
 * Berapa lama tangan harus turun sebelum ejaan diucapkan sendiri. Infinity berarti tidak diucapkan sendiri.
 * - Kalimat yang sudah lengkap: langsung.
 * - Kata lengkap yang masih bisa berlanjut (YA menjadi YAKULT), dan nama menu: 1,5 detik.
 * - Kalimat yang baru tebakan (SAYA menjadi "Saya mau pesan"): 3 detik. Tidak diulang kalau hurufnya ditambah
 *   dan tebakannya masih kalimat yang sama.
 * - Kata di luar daftar, misalnya nama orang: 1,5 detik, atau 3 detik setelah Hapus supaya sempat mengulang huruf.
 *   Setelah Spasi menunggu kata berikutnya.
 */
function speakDelay() {
  const [best, other] = suggest(menu.entries, spelling);
  if (!spelling || spelling === spokenSpelling) return Infinity;
  if (!best) return spelling.endsWith(" ") ? Infinity : corrected ? GUESS_DOWN_MS : HAND_DOWN_MS;
  if (findExact(menu.entries, spelling)) return best.isSentence && !other ? 0 : HAND_DOWN_MS;
  const isRepeat = spokenSentence !== "" && best.text === lastSpoken;
  return best.isSentence && spelling.length >= GUESS_LETTERS && !isRepeat ? GUESS_DOWN_MS : Infinity;
}

/** Ucapkan ejaan tanpa tombol. Huruf dan saran tetap di layar, jadi pelanggan masih bisa melanjutkan atau memilih yang lain. */
function speakSpelling() {
  // Kata di luar daftar diucapkan apa adanya. Huruf kecil, supaya tidak dibaca huruf demi huruf.
  const unknown = { text: splitOpening(spelling).toLowerCase(), isSentence: true };
  const best = suggest(menu.entries, spelling)[0] ?? unknown;
  spokenSpelling = spelling;
  if (best.isSentence) spokenSentence = spelling;
  say(best.isSentence ? best.text : best.text.toLowerCase());
  showGuide();
}

function chooseEntry(entry) {
  if (entry.isPackage) {
    setSpelling(entry.text.toUpperCase());
    return;
  }
  if (entry.isSentence) {
    setSpelling("");
    setStep(1);
    say(entry.text);
    return;
  }
  const viaSign = signed;
  if (entry.item) {
    addLine({ name: entry.item.nama, price: entry.item.harga, variants: entry.item.varian, variant: entry.variant ?? "" }, viaSign);
  } else {
    changeOrder(() => {
      order.note = order.note ? `${order.note}, ${entry.text}` : entry.text;
      order.viaSign ||= viaSign;
    });
  }
  setSpelling("");
  setStep(3);
  say(entry.text.toLowerCase());
}

/* ---------- Pesanan ---------- */

/** Setiap perubahan membatalkan status terkirim dan potongan, supaya kasir memeriksa ulang. */
function changeOrder(change) {
  change();
  order.status = "draf";
  order.discountApproved = false;
  renderOrder();
}

function addLine(line, viaSign) {
  changeOrder(() => {
    const same = order.lines.find((l) => l.name === line.name && l.variant === line.variant);
    if (same) same.quantity += 1;
    else order.lines.push({ ...line, quantity: 1 });
    order.viaSign ||= viaSign;
  });
  const index = order.lines.findIndex((l) => l.name === line.name && l.variant === line.variant);
  showLine(index);
  slideIn($("order-lines").children[index], { x: -24 });
}

/** Di laptop, daftar yang panjang bergulir di tempatnya. Geser ke baris ini supaya terlihat. */
function showLine(index) {
  const list = $("order-lines");
  list.scrollTop = list.children[index].offsetTop - list.offsetTop;
}

function addPackage(number, viaSign) {
  const item = menu.packages.find((p) => p.nomor === number);
  addLine({ name: `Combo ${number}`, detail: item.isi.join(" + "), price: item.harga, variant: "" }, viaSign);
  if (mode === "angka") setSpelling(""); // paket sudah dipilih, kamera membaca huruf lagi
  setStep(3);
  say(`Combo ${number}, ${item.isi.join(" dan ")}`);
}

function renderLine(line) {
  const li = document.createElement("li");
  const name = document.createElement("div");
  name.className = "line-name";
  name.textContent = line.name;
  if (line.detail) {
    const detail = document.createElement("small");
    detail.textContent = line.detail;
    name.append(detail);
  }
  if (line.variants) {
    const select = document.createElement("select");
    select.setAttribute("aria-label", `Pilihan ${line.name}`);
    select.add(new Option("Pilih jenis", ""));
    line.variants.forEach((variant) => select.add(new Option(variant, variant)));
    select.value = line.variant;
    select.addEventListener("change", () => changeOrder(() => { line.variant = select.value; }));
    name.append(select);
  }
  const quantity = document.createElement("div");
  quantity.className = "quantity";
  const minus = makeButton("−", "btn small", () => changeOrder(() => {
    line.quantity -= 1;
    order.lines = order.lines.filter((l) => l.quantity > 0);
    if (!order.lines.length && !order.note) order.viaSign = false;
  }));
  minus.setAttribute("aria-label", `Kurangi ${line.name}`);
  const plus = makeButton("+", "btn small", () => changeOrder(() => { line.quantity += 1; }));
  plus.setAttribute("aria-label", `Tambah ${line.name}`);
  const count = document.createElement("strong");
  count.textContent = line.quantity;
  quantity.append(minus, count, plus);
  li.append(name, quantity, makePrice(line.price * line.quantity));
  return li;
}

function renderOrder() {
  const { subtotal, discount, total } = calculate(order, menu.discountRate);
  const sent = order.status === "terkirim";
  const empty = !order.lines.length && !order.note;
  $("order-lines").replaceChildren(...order.lines.map(renderLine));
  $("order-empty").hidden = !empty;
  $("order-note").hidden = !order.note;
  $("order-note-text").textContent = order.note;
  $("subtotal").textContent = rupiah(subtotal);
  $("discount-row").hidden = !discount;
  $("discount").textContent = `−${rupiah(discount)}`;
  if ($("total").textContent !== rupiah(total)) {
    $("total").textContent = rupiah(total);
    slideIn($("total"), { y: 8 });
  }
  $("item-count").textContent = `${order.lines.reduce((sum, line) => sum + line.quantity, 0)} item`;
  $("sign-badge").hidden = !order.viaSign;
  $("sign-badge").textContent = order.discountApproved ? "Potongan isyarat 5% sudah diberikan"
    : "Potongan isyarat 5% menunggu kasir";
  $("btn-discount").hidden = !(sent && order.viaSign && order.lines.length && !order.discountApproved);
  $("btn-send").disabled = empty || sent;
  $("btn-send").textContent = sent ? "Pesanan terkirim" : "Kirim pesanan";
  $("btn-new").hidden = !sent;
  showGuide();
  sendToCashier();
}

function sendToCashier() {
  channel.postMessage({ type: "pesanan", order: order.status === "terkirim" ? order : null,
    discountRate: menu.discountRate });
}

function sendOrder() {
  const missing = order.lines.find((line) => line.variants && !line.variant);
  if (missing) {
    $("order-warning").textContent = `Pilih jenis ${missing.name}, lalu kirim lagi.`;
    showLine(order.lines.indexOf(missing));
    return;
  }
  $("order-warning").textContent = "";
  order.status = "terkirim";
  renderOrder();
  setStep(4);
  showReply(""); // balasan lama hilang, petunjuk berganti menjadi "Tunggu balasan kasir"
  // Spasi biasa diganti \u00a0, supaya di subtitle jumlah dan nama menu tidak terpisah baris.
  const lines = order.lines.map((l) => `${l.quantity} ${l.name} ${l.variant}`.trim().replaceAll(" ", "\u00a0"));
  if (order.note) lines.push(order.note.toLowerCase());
  say(`Pesanan: ${lines.join(", ")}.`);
}

function approveDiscount() {
  order.discountApproved = true;
  renderOrder();
}

/** Tampilkan balasan kasir di kamera. Di HP kamera bisa sudah tergulir ke atas, jadi balasannya digulir ke tengah layar. */
function showReply(text, isFinal = true) {
  $("reply").textContent = text;
  if (text && isFinal) $("reply").scrollIntoView({ block: "center" });
  showGuide();
}

/* ---------- Isyarat dari kamera ---------- */

/** Catat saran posisi tangan. "1 tangan terbaca." berarti posisinya sudah baik, jadi bukan masalah. */
function checkHand(frame, now) {
  let text = "";
  if (frame.hasHand && !/^\d/.test(frame.hint)) text = frame.hint;
  if (frame.hasHand && !text && frame.confidence < MIN_CONFIDENCE) text = "Huruf belum jelas, perbaiki posisi tangan.";
  if (text !== handProblem.text) handProblem = { text, since: now };
  showGuide();
}

/** Benar selama isyarat sebelum mode berganti masih terangkat, supaya satu jari tidak terbaca sebagai huruf. */
function isResetting(now) {
  if (resetSince === null) return false;
  const handDown = handDownSince !== null && now - handDownSince > HAND_RESET_MS;
  if (handDown || now - resetSince > HAND_RESET_MAX_MS) resetSince = null;
  return resetSince !== null;
}

function onFrame(frame) {
  const now = performance.now();
  if (frame.hasHand) handDownSince = null;
  else handDownSince ??= now;
  const { progress, locked } = isResetting(now) ? { progress: 0, locked: null } : tracker.update(frame, now);
  $("hold-progress").style.setProperty("--hold", progress); // cincin di sekeliling huruf
  $("fps").textContent = `${frame.fps.toFixed(0)} fps`;
  $("hand-hint").textContent = frame.hint;
  $("letter").classList.toggle("unsure", frame.hasHand && frame.confidence < MIN_CONFIDENCE);
  checkHand(frame, now);

  if (!frame.hasHand) {
    $("letter").textContent = "";
    $("confidence").textContent = "Tangan belum terlihat";
  } else if (mode === "angka") {
    $("letter").textContent = frame.label;
    $("confidence").textContent = "Jumlah jari";
  } else {
    $("letter").textContent = frame.label;
    $("confidence").textContent = frame.confidence >= MIN_CONFIDENCE
      ? `Yakin ${Math.round(frame.confidence * 100)}%`
      : `Baru yakin ${Math.round(frame.confidence * 100)}%`;
  }

  if (locked && mode === "huruf") {
    signed ||= !detector?.isDemo;
    addLetter(locked);
  } else if (locked >= 1 && locked <= 4) {
    addPackage(Number(locked), !detector?.isDemo);
  }

  // Ejaan selesai: ucapkan tanpa tombol. Selama menunggu, tombol "Ya, ucapkan" terisi sedikit demi sedikit (--wait di CSS).
  if (mode === "huruf") {
    const delay = speakDelay();
    const isSentence = suggest(menu.entries, spelling)[0]?.isSentence;
    $("suggestions").style.setProperty("--wait", isSentence && delay ? handDownFor() / delay : 0);
    if (handDownFor() >= delay) speakSpelling();
  }
}

/** Ganti yang dibaca kamera: "huruf" atau "angka". CSS menampilkan daftar paket selama "angka". */
function setMode(value) {
  mode = value;
  document.body.dataset.mode = value;
  resetSince = performance.now();
  tracker.reset();
  detector?.setMode(value);
  handProblem = { text: "", since: 0 };
  showGuide();
}

/** Pesan dari detector.js. Selain "Memuat ..." dan "Kamera aktif", semuanya kesalahan. */
function setStatus(text) {
  $("status").textContent = text;
  cameraProblem = /^(Memuat|Kamera aktif)/.test(text) ? "" : text;
  showGuide();
}

$("btn-start").addEventListener("click", async () => {
  const count = ++startCount;
  $("btn-start").disabled = true;
  $("btn-start").textContent = "Menyalakan kamera…";
  showGuide();
  // Klik ini juga mengizinkan Chrome memutar suara otomatis.
  hasIndonesianVoice().then((available) => { $("voice-warning").hidden = available; });
  detector = await startDetector({
    video: $("video"), overlay: $("overlay"), cropView: $("crop"),
    modelName: $("model").value, onStatus: setStatus,
    // Setelah Coba lagi, mode demo dari percobaan sebelumnya masih mengirim frame. Frame itu diabaikan.
    onFrame: (frame) => { if (count === startCount) onFrame(frame); },
  });
  detector.setMode(mode);
  // Kalau izin kamera ditolak, tombolnya tetap ada. Ejaan dan pesanan tidak hilang saat ditekan.
  $("btn-start").hidden = !detector.isDemo;
  $("btn-start").disabled = false;
  $("btn-start").textContent = "Coba lagi";
  if (!spelling && !order.lines.length) setStep(1);
  showGuide();
});
setupModelSelect($("model"), (name) => {
  if (detector && !detector.isDemo) {
    detector.setModel(name).catch(() => {
      setStatus("Model gagal dimuat, model sebelumnya tetap dipakai.");
      setTimeout(() => setStatus("Kamera aktif"), 6000); // petunjuk kembali ke langkah memesan
    });
  }
});

$("btn-space").addEventListener("click", () => { if (spelling && !spelling.endsWith(" ")) setSpelling(`${spelling} `); });
$("btn-delete").addEventListener("click", () => {
  corrected = true;
  setSpelling(spelling.slice(0, -1));
  if (!spelling) $("camera-hint").focus(); // tombol Hapus baru saja hilang, fokus keyboard pindah ke petunjuk
});
$("btn-repeat").addEventListener("click", () => say(lastSpoken));
$("btn-send").addEventListener("click", sendOrder);
$("btn-discount").addEventListener("click", approveDiscount);
$("btn-clear-note").addEventListener("click", () => changeOrder(() => {
  order.note = "";
  if (!order.lines.length) order.viaSign = false;
}));
$("btn-new").addEventListener("click", () => {
  order = emptyOrder();
  lastSpoken = ""; // ucapan untuk pelanggan sebelumnya
  setSpelling("");
  showReply("");
  renderOrder();
  setStep(1);
});
$("packages").replaceChildren(...menu.packages.map((p) => {
  const button = makeButton("", "package", () => {
    addPackage(p.nomor, mode === "angka" && signed);
    if (!button.checkVisibility()) $("btn-send").focus(); // di laptop daftar paket tertutup setelah dipilih
  });
  const number = document.createElement("strong");
  number.textContent = `Combo ${p.nomor}`;
  const detail = document.createElement("small");
  detail.textContent = p.isi.join(" + ");
  button.append(number, detail, makePrice(p.harga));
  return button;
}));

// Daftar pesanan digambar ulang setiap kali diubah. Kembalikan fokus supaya pengguna keyboard tidak kehilangan tempat.
function keepFocus(event) {
  const controls = () => [...$("order-lines").querySelectorAll("button, select")];
  const index = controls().indexOf(event.target);
  if (index >= 0) setTimeout(() => (controls()[index] ?? $("btn-send")).focus());
}
$("order-lines").addEventListener("click", keepFocus, true); // true = sebelum daftarnya digambar ulang
$("order-lines").addEventListener("change", keepFocus, true);

/* ---------- Kasir: di layar ini atau di jendela kedua ---------- */

const controls = createReplyControls($("reply-controls"), showReply);
// Di laptop, balasan cepat dibuka lewat satu tombol (#btn-quick) supaya alat kasir cukup satu baris.
const quickReplies = document.querySelector("[data-quick]");
quickReplies.id = "quick-replies";
quickReplies.popover = "auto";
quickReplies.addEventListener("click", () => quickReplies.hidePopover());
listenSpeaking((speaking) => {
  controls.pause(speaking);
  channel.postMessage({ type: "bicara", speaking });
});
channel.onmessage = ({ data }) => {
  if (data.type === "hadir" || data.type === "pergi") {
    const connected = data.type === "hadir";
    $("reply-controls").hidden = connected;
    $("cashier-connected").hidden = !connected;
    controls.pause(connected); // hanya satu mikrofon yang boleh mendengar
    if (connected) sendToCashier();
  } else if (data.type === "balasan") {
    showReply(data.text);
  } else if (data.type === "potongan") {
    approveDiscount();
  }
};
channel.postMessage({ type: "halo" });
$("btn-second-screen").addEventListener("click", () => {
  window.open("layar-kasir.html", "layar-kasir", "width=900,height=700");
});

setSpelling("");
renderOrder();
setStep(1);
