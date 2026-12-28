/** Beranda: papan menu dari data/menu.json. Klik satu menu untuk melihat ejaan tangannya. */
import { slideIn } from "./gerak.js";
import { rupiah } from "./menu.js";

const LONG_WORD = 7; // kata yang lebih panjang boleh dibagi dua baris di HP, supaya fotonya tidak terlalu kecil
const LETTER_DELAY_MS = 80; // jeda antar foto saat ejaan muncul
const $ = (id) => document.getElementById(id);
const board = $("menu-board");

/** Buat elemen dengan kelas dan isi (teks atau elemen lain). */
function create(tag, className, ...children) {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...children);
  return element;
}

/** Satu foto tangan dengan hurufnya di bawah. */
function createLetter(letter) {
  const photo = create("img", "");
  photo.src = `assets/huruf/${letter}.jpg`;
  photo.alt = ""; // namanya sudah dibacakan lewat #spell-name
  return create("figure", "", photo, create("figcaption", "", letter));
}

/** Satu kata = satu baris foto. Kata panjang terdiri dari dua bagian yang boleh turun baris. */
function createWord(word) {
  const half = word.length > LONG_WORD ? Math.ceil(word.length / 2) : word.length;
  const parts = [word.slice(0, half), word.slice(half)].filter(Boolean);
  return create("div", "word", ...parts.map((part) => create("div", "part", ...[...part].map(createLetter))));
}

/** Tampilkan ejaan tangan satu menu di bidang cokelat dan di bilah atas. Ukuran fotonya dihitung CSS dari jumlah huruf. */
function showSpelling(name) {
  const words = name.toUpperCase().split(" ");
  $("spell-name").textContent = `Isyarat untuk ${name}`;
  $("spell-name").className = "sr-only"; // digantikan foto, tetapi tetap dibacakan pembaca layar
  for (const box of [$("spell-photos"), $("spell-bar")]) {
    box.style.setProperty("--rows", words.length);
    box.style.setProperty("--longest", Math.max(...words.map((word) => word.length)));
    box.style.setProperty("--letters", words.join("").length);
    box.replaceChildren(...words.map(createWord));
  }
  board.querySelectorAll("button").forEach((button) => button.setAttribute("aria-pressed", button.name === name));
}

/** Foto muncul satu per satu mengikuti urutan ejaan, di bidang cokelat dan di bilah atas. */
function playSpelling() {
  for (const box of [$("spell-photos"), $("spell-bar")]) {
    box.querySelectorAll("figure").forEach((photo, i) => slideIn(photo, { y: 12, delay: i * LETTER_DELAY_MS }));
  }
}

function createItem({ nama, harga }) {
  const button = create("button", "menu-item", create("span", "", nama), create("span", "price", rupiah(harga)));
  button.type = "button";
  button.name = nama;
  button.addEventListener("click", () => {
    showSpelling(nama);
    playSpelling();
  });
  return create("li", "", button);
}

// Begitu foto besarnya tergulir ke balik bilah atas, foto kecilnya muncul di bilah itu.
new IntersectionObserver(([spell]) => {
  $("spell-bar").classList.toggle("shown", !spell.isIntersecting);
}, { rootMargin: "-60px 0px 0px", threshold: 0.4 }).observe($("spell"));

try {
  const menu = await (await fetch("data/menu.json")).json();
  board.replaceChildren(...menu.kategori.map(({ nama, item }) =>
    create("section", "", create("h2", "", nama), create("ul", "", ...item.map(createItem)))));
} catch {
  board.classList.add("error");
  board.textContent = "Daftar menu gagal dimuat, muat ulang halaman ini.";
}
for (const letter of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") new Image().src = `assets/huruf/${letter}.jpg`; // dimuat lebih dulu, supaya foto tidak terlambat muncul
