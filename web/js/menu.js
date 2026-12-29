/** Data menu, saran kata, dan perhitungan harga. */
import { CUSTOMER_SENTENCES, GREETINGS, OPENING_WORDS, ORDER_OPENINGS } from "./kalimat.js";

const PACKAGE_WORDS = ["Combo", "Paket"]; // setelah kata ini dieja, kamera membaca nomor paket dari jumlah jari

/** Buang spasi dan tanda baca, supaya "ARENLATTE" cocok dengan "Aren Latte". */
const normalize = (text) => text.toUpperCase().replace(/[^A-Z]/g, "");

export const rupiah = (value) => `Rp${Math.round(value).toLocaleString("id-ID")}`;

export async function loadMenu() {
  const [menu, vocab] = await Promise.all(
    ["data/menu.json", "data/vocab.json"].map(async (path) => (await fetch(path)).json()));
  const items = menu.kategori.flatMap((category) => category.item);
  // Satu entri untuk setiap menu, setiap varian (Americano adalah varian Black), kata paket, kalimat, dan setiap kata.
  const entries = [
    ...items.map((item) => ({ text: item.nama, item })),
    ...items.flatMap((item) => (item.varian ?? []).map((variant) =>
      ({ text: `${item.nama} ${variant}`, item, variant }))),
    ...PACKAGE_WORDS.map((word) => ({ text: word, isPackage: true })),
    ...[...CUSTOMER_SENTENCES, ...GREETINGS].map((text) => ({ text, isSentence: true })), // diucapkan saja, tidak masuk pesanan
    ...vocab.words.map((word) => ({ text: word })),
  ];
  return { items, entries, packages: menu.paket, discountRate: menu.potongan_isyarat };
}

/**
 * Semua yang bisa ditebak dari ejaan:
 * 1. menu, kata paket, dan kalimat apa adanya;
 * 2. menu dengan kata pembuka yang sudah dieja, misalnya "Saya mau Levi";
 * 3. kata pembuka yang belum selesai dieja (isOpening), misalnya SAYAPENG menjadi "Saya pengen pesan";
 * 4. semuanya lagi dengan sapaan yang sudah dieja, misalnya "Mas, saya mau Levi".
 */
function candidates(entries, typed) {
  const opening = ORDER_OPENINGS.find((text) => typed.startsWith(normalize(text)) && typed !== normalize(text));
  const greeting = GREETINGS.find((text) => typed.startsWith(normalize(text)));
  const list = [...entries];
  if (opening) {
    list.push(...entries.filter((entry) => !entry.isSentence)
      .map((entry) => ({ ...entry, text: `${opening} ${entry.text}`, hasOpening: true })));
  }
  list.push(...ORDER_OPENINGS.map((text) => ({ text, isSentence: true, hasOpening: true, isOpening: true })));
  if (greeting) {
    const rest = typed.slice(normalize(greeting).length);
    list.push(...candidates(entries, rest)
      .filter((entry) => rest || entry.isSentence) // baru sapaannya: tawarkan kalimat, belum menu
      .map((entry) => {
        const text = entry.isSentence || entry.hasOpening ? entry.text[0].toLowerCase() + entry.text.slice(1) : entry.text;
        return { ...entry, text: `${greeting}, ${text}`, hasOpening: true };
      }));
  }
  return list;
}

/**
 * Pisahkan kata pembuka walaupun menunya tidak ditemukan: "MASSAYAMAULEBI" menjadi "MAS SAYA MAU LEBI".
 * Kalau kata pembukanya cuma satu, ejaan dibiarkan, supaya "MASIH" tidak menjadi "MAS IH".
 */
export function splitOpening(spelling) {
  const words = [];
  let rest = spelling;
  for (const group of OPENING_WORDS) {
    const word = group.find((text) => rest.startsWith(text.toUpperCase()));
    if (!word) continue;
    words.push(word.toUpperCase());
    rest = rest.slice(word.length).trimStart();
  }
  return words.length > 1 ? [...words, rest].filter(Boolean).join(" ") : spelling;
}

/**
 * Saran untuk ejaan. Yang persis sama didahulukan, lalu yang awalannya cocok,
 * lalu yang salah satu katanya cocok (ejaan "LATTE" menyarankan "Aren Latte").
 * Yang memakai kata pembuka atau sapaan paling akhir, supaya kalimat seperti "Saya mau tanya" tetap ditawarkan lebih dulu.
 */
export function suggest(entries, spelling, limit = 3) {
  const typed = normalize(spelling);
  if (!typed) return [];
  const startsWith = (words) => normalize(words.join("")).startsWith(typed);
  const exact = [], first = [], second = [];
  for (const entry of candidates(entries, typed)) {
    const words = entry.text.split(" ");
    if (normalize(entry.text) === typed && !entry.isOpening) exact.push(entry);
    else if (startsWith(words)) (entry.hasOpening ? second : first).push(entry);
    else if (!entry.isOpening && words.some((_, i) => startsWith(words.slice(i)))) second.push(entry);
  }
  return [...exact, ...first, ...second].slice(0, limit);
}

/** Entri yang namanya persis sama dengan ejaan (boleh diawali sapaan dan kata pembuka), atau undefined. */
export function findExact(entries, spelling) {
  const typed = normalize(spelling);
  return candidates(entries, typed).find((entry) => typed && !entry.isOpening && normalize(entry.text) === typed);
}

export function calculate(order, discountRate) {
  const subtotal = order.lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const discount = order.discountApproved ? Math.round(subtotal * discountRate) : 0;
  return { subtotal, discount, total: subtotal - discount };
}
