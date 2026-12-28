/** Data menu, saran kata, dan perhitungan harga. */
import { CUSTOMER_SENTENCES, ORDER_OPENINGS } from "./kalimat.js";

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
    ...CUSTOMER_SENTENCES.map((text) => ({ text, isSentence: true })), // diucapkan saja, tidak masuk pesanan
    ...vocab.words.map((word) => ({ text: word })),
  ];
  return { items, entries, packages: menu.paket, discountRate: menu.potongan_isyarat };
}

/**
 * Kalau ejaan diawali kata pembuka, kembalikan semua menu dengan pembuka itu di depannya:
 * "Saya mau Black", "Saya mau Levi", "Saya mau Combo", dan seterusnya. Selain itu, kembalikan daftar kosong.
 */
function withOpening(entries, typed) {
  const opening = ORDER_OPENINGS.find((text) => typed.startsWith(normalize(text)) && typed !== normalize(text));
  if (!opening) return [];
  return entries.filter((entry) => !entry.isSentence)
    .map((entry) => ({ ...entry, text: `${opening} ${entry.text}`, hasOpening: true }));
}

/**
 * Saran untuk ejaan. Yang persis sama didahulukan, lalu yang awalannya cocok,
 * lalu yang salah satu katanya cocok (ejaan "LATTE" menyarankan "Aren Latte").
 * Menu dengan kata pembuka paling akhir, supaya kalimat seperti "Saya mau tanya" tetap ditawarkan lebih dulu.
 */
export function suggest(entries, spelling, limit = 3) {
  const typed = normalize(spelling);
  if (!typed) return [];
  const startsWith = (words) => normalize(words.join("")).startsWith(typed);
  const exact = [], first = [], second = [];
  for (const entry of [...entries, ...withOpening(entries, typed)]) {
    const words = entry.text.split(" ");
    if (normalize(entry.text) === typed) exact.push(entry);
    else if (startsWith(words) && !entry.hasOpening) first.push(entry);
    else if (words.some((_, i) => startsWith(words.slice(i)))) second.push(entry);
  }
  return [...exact, ...first, ...second].slice(0, limit);
}

/** Entri yang namanya persis sama dengan ejaan (boleh diawali kata pembuka), atau undefined. */
export function findExact(entries, spelling) {
  const typed = normalize(spelling);
  return [...entries, ...withOpening(entries, typed)].find((entry) => typed && normalize(entry.text) === typed);
}

export function calculate(order, discountRate) {
  const subtotal = order.lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const discount = order.discountApproved ? Math.round(subtotal * discountRate) : 0;
  return { subtotal, discount, total: subtotal - discount };
}
