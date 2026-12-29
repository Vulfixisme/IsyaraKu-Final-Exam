/**
 * Kalimat yang biasa dipakai di kedai kopi. Tambah atau ubah kalimat cukup di file ini.
 * Yang ditulis lebih dulu ditawarkan lebih dulu.
 */

/** Kalimat pelanggan. Eja awalnya di halaman Pesan (misalnya SAYA), pilih kalimatnya, lalu web mengucapkannya. */
export const CUSTOMER_SENTENCES = [
  // Memesan
  "Saya mau pesan",
  "Saya mau tanya",
  "Saya mau bayar",
  "Saya mau tambah pesanan",
  "Saya mau ganti pesanan",
  "Saya mau batalkan pesanan",
  "Saya Tuli, tolong jawab lewat tulisan",
  "Itu saja",
  // Bertanya
  "Berapa",
  "Berapa totalnya?",
  "Berapa harganya?",
  "Berapa lama?",
  "Ada menu yang tidak manis?",
  "Ada menu yang tidak pedas?",
  "Ada promo?",
  "Apa yang paling laris?",
  "Bisa bayar pakai QRIS?",
  "Bisa dibungkus?",
  "Di mana toiletnya?",
  "Di mana saya bisa duduk?",
  "Kata sandi WiFi apa?",
  // Setelah memesan
  "Pesanan saya sudah jadi?",
  "Pesanan saya salah",
  "Pesanan saya belum datang",
  "Minta tisu",
  "Minta sendok",
  "Minta struk",
  // Menjawab kasir
  "Dengan", // lalu eja nama, misalnya DENGAN BUDI
  "Ya",
  "Ya, benar",
  "Tidak",
  "Tidak jadi",
  "Tolong",
  "Tolong ulangi",
  "Tolong ditulis",
  "Maaf",
  "Terima kasih",
];

/** Sapaan ke kasir. Boleh dieja sendiri, atau di depan kalimat dan nama menu, misalnya MAS SAYA MAU LEVI. */
export const GREETINGS = ["Mas", "Mbak", "Kak", "Halo"];

const SUBJECTS = ["Saya", "Aku", "Kami"];
const WISHES = ["Mau", "Pengen", "Ingin"];
const ACTIONS = ["Pesan", "Pesen", "Beli", "Tambah", "Nambah", "Minta"];

/** Kata pembuka menurut urutannya di kalimat: HALO MAS SAYA MAU PESAN. Dipakai untuk memisahkan ejaan yang tidak ada di daftar. */
export const OPENING_WORDS = [GREETINGS, GREETINGS, SUBJECTS, [...WISHES, "Boleh"], ACTIONS];

/** "Mau pesan" ditulis sebelum "Mau", karena yang pertama cocok yang dipakai. */
const REQUESTS = [
  ...WISHES.flatMap((wish) => [...ACTIONS.map((action) => `${wish} ${action.toLowerCase()}`), wish]),
  ...ACTIONS,
];

/** Kata pembuka yang boleh dieja sebelum nama menu atau COMBO: "Saya mau", "Kami pengen pesan", "Nambah", dan seterusnya. */
export const ORDER_OPENINGS = [
  ...SUBJECTS.flatMap((subject) => REQUESTS.map((request) => `${subject} ${request.toLowerCase()}`)),
  ...REQUESTS,
  "Boleh minta",
];

/** Jawaban cepat kasir, menjadi tombol di halaman Pesan dan di layar kasir. */
export const CASHIER_REPLIES = [
  "Mohon ditunggu",
  "Mau pesan apa?",
  "Berapa jumlahnya?",
  "Mau panas atau es?",
  "Mau rasa apa?",
  "Minum di sini atau dibungkus?",
  "Bayar tunai atau QRIS?",
  "Maaf, menunya habis",
  "Terima kasih",
];
