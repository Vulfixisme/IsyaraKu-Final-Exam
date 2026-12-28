/**
 * Modul bersama: kamera, deteksi tangan, dan tebakan huruf.
 * Dipakai oleh belajar.js dan kasir.js.
 *
 * squareCrop harus sama dengan src/preprocess.py. Kalau crop di web berbeda dari saat training,
 * akurasi model turun. Cara mencari tangannya berbeda: training mencari di seluruh foto,
 * web mengikuti tangan dari frame ke frame supaya cepat, dan mengingat tangan kedua sebentar.
 * Wajah di crop ditutup abu-abu (lihat coverFaces), karena foto training tidak berisi wajah.
 */
const MEDIAPIPE_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const HAND_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const FACE_MODEL_PATH = "model/wajah/blaze_face_short_range.tflite"; // disimpan di proyek

// Sama dengan src/config.py
const HAND_CONFIDENCE = 0.1;
const SECOND_HAND_PAD = 0.15;

// Khusus kamera. MediaPipe sering gagal di satu ukuran area, jadi ukurannya bergantian tiap frame.
const MIN_HAND_SIZE = 0.04; // training memakai 0.15, tetapi tangan di webcam lebih jauh
const HAND_PRESENCE = 0.5; // training memakai 0.1, tetapi di kamera wajah dan baju ikut terbaca sebagai tangan
const FULL_SEARCH = [[1, false], [1, true], [1.5, false]]; // seluruh gambar: [skala bingkai, dihaluskan]
const AREA_SCALES = [2.5, 2, 3]; // sekitar tangan: kelipatan ukuran tangan terakhir
const SECOND_SCALES = [2.5, 3, 4]; // untuk mencari tangan kedua
const MAX_AREA_PIXELS = 512; // area dikecilkan sampai ukuran ini supaya deteksi ringan
const SMOOTH_PIXELS = 2; // penghalusan bintik kamera pada area 512 piksel
const MIN_TRUST = 3; // tangan kedua dipakai setelah ketemu 2 kali (lihat trackHands)
const MAX_TRUST = 6;
const MAX_MISSED = 2; // tangan yang hilang paling lama 2 frame dianggap masih di tempatnya
const WIDE_CROP = 1.8; // crop lebar = 1,8 kali crop satu tangan
const SURE_CONFIDENCE = 0.8; // crop pertama yang seyakin ini langsung dipakai
const FACE_COLOR = "rgb(186, 186, 183)"; // penutup wajah: abu-abu terang seperti tembok polos di foto training
const FACE_CONFIDENCE = 0.7; // batas lebih rendah sering mengira tangan sebagai wajah
const FACE_EVERY = 5; // wajah jarang berpindah, jadi cukup dicari tiap 5 frame
const MAX_FACE_MISSED = 3; // wajah yang tertutup tangan dianggap masih di tempatnya sampai 3 kali gagal dicari
const FAR_HAND = 0.25; // tangan lebih kecil dari 25% tinggi gambar dianggap jauh

export const TWO_HAND_LETTERS = "ABDFGHKMNPQSTWXY"; // huruf BISINDO yang memakai dua tangan

export const MIN_CONFIDENCE = 0.5; // 0.7 menolak banyak huruf benar saat gambar webcam buram
const SMOOTH_FRAMES = 3; // rata-ratakan 3 frame supaya huruf tidak berkedip
const TOLERANCE_MS = 500; // abaikan tebakan meleset atau tangan hilang yang lebih singkat dari ini

export const MODEL_NAMES = {
  efficientnet: "EfficientNetB0 (paling akurat)",
  mobilenet: "MobileNetV2 (lebih ringan)",
  cnn: "CNN custom (dilatih dari nol)",
};

let landmarker, pairLandmarker, faceDetector, labels, meta;
const models = {};
const padCanvas = document.createElement("canvas");
const maskCanvas = document.createElement("canvas");
const faceCanvas = document.createElement("canvas");
const cropCanvases = [document.createElement("canvas"), document.createElement("canvas")];

async function loadJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} tidak bisa dimuat`);
  return response.json();
}

/**
 * Muat MediaPipe, label, dan satu model huruf. Yang sudah dimuat tidak dimuat ulang.
 * MediaPipe memakai CPU karena titiknya sama dengan saat training. Di GPU lebih cepat, tetapi
 * pada 130 foto validation tebakan EfficientNetB0 yang benar turun dari 126 menjadi 118.
 */
export async function loadModel(name, delegate = "CPU") {
  if (!pairLandmarker) {
    [labels, meta] = await Promise.all([loadJson("model/labels.json"), loadJson("model/meta.json")]);
    const { FaceDetector, FilesetResolver, HandLandmarker } = await import(`${MEDIAPIPE_URL}/vision_bundle.mjs`);
    const files = await FilesetResolver.forVisionTasks(`${MEDIAPIPE_URL}/wasm`);
    const createLandmarker = (minHandPresenceConfidence) => HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate },
      runningMode: "IMAGE",
      numHands: 2,
      minHandDetectionConfidence: HAND_CONFIDENCE,
      minHandPresenceConfidence,
    });
    faceDetector = await FaceDetector.createFromOptions(files, {
      baseOptions: { modelAssetPath: FACE_MODEL_PATH, delegate },
      runningMode: "IMAGE",
      minDetectionConfidence: FACE_CONFIDENCE,
    });
    landmarker = await createLandmarker(HAND_PRESENCE);
    // Tangan kedua boleh memakai ambang longgar, karena sudah disaring oleh isPair dan trust.
    pairLandmarker = await createLandmarker(HAND_CONFIDENCE);
    for (const canvas of cropCanvases) canvas.width = canvas.height = meta.img_size;
  }
  if (!models[name]) {
    const model = await tf.loadGraphModel(`model/${name}/model.json`);
    // Tebakan pertama lambat karena WebGL menyiapkan shader, jadi dijalankan sekali di sini.
    tf.tidy(() => model.predict(tf.zeros([1, meta.img_size, meta.img_size, 3])).dataSync());
    models[name] = model;
  }
}

/** Kotak yang memuat semua titik. */
function boundingBox(points) {
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
}

const boxSize = (box) => Math.max(box.x2 - box.x1, box.y2 - box.y1);

/** Area persegi yang berpusat di tengah kotak. Sisinya = sisi terpanjang kotak x scale. */
function squareArea(box, scale) {
  const side = Math.round(boxSize(box) * scale);
  return {
    left: Math.round((box.x1 + box.x2) / 2 - side / 2),
    top: Math.round((box.y1 + box.y2) / 2 - side / 2),
    side,
  };
}

/**
 * Deteksi tangan di satu area persegi. Setiap tangan berisi 21 titik (piksel gambar asli).
 * Wajah yang terbaca sebagai tangan dibuang.
 * smooth menghaluskan bintik kamera. Tangan kecil di seluruh gambar malah hilang kalau dihaluskan.
 */
function findHands(source, width, height, area, smooth, finder = landmarker) {
  const zoom = Math.min(1, MAX_AREA_PIXELS / area.side);
  padCanvas.width = padCanvas.height = Math.round(area.side * zoom);
  const context = padCanvas.getContext("2d", { willReadFrequently: true });
  context.fillStyle = "black"; // area di luar gambar hitam
  context.fillRect(0, 0, padCanvas.width, padCanvas.height);
  if (smooth) context.filter = `blur(${SMOOTH_PIXELS * padCanvas.width / MAX_AREA_PIXELS}px)`;
  context.drawImage(source, -area.left * zoom, -area.top * zoom, width * zoom, height * zoom);
  context.filter = "none";

  return finder.detect(padCanvas).landmarks
    .map((hand) => hand.map((p) => ({ x: p.x * area.side + area.left, y: p.y * area.side + area.top })))
    .filter((hand) => boxSize(boundingBox(hand)) >= MIN_HAND_SIZE * Math.max(width, height) && !isFace(hand));
}

/** Tutup tangan pertama dengan kotak hitam, lalu cari tangan kedua di area yang sama. */
function findSecondHand(source, width, height, first, area) {
  const box = boundingBox(first);
  const pad = SECOND_HAND_PAD * boxSize(box);
  maskCanvas.width = width;
  maskCanvas.height = height;
  const context = maskCanvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(source, 0, 0, width, height);
  context.fillStyle = "black";
  context.fillRect(box.x1 - pad, box.y1 - pad, box.x2 - box.x1 + 2 * pad, box.y2 - box.y1 + 2 * pad);
  return findHands(maskCanvas, width, height, area, true, pairLandmarker)
    .find((hand) => isPair(first, hand));
}

/**
 * Isyarat dua tangan BISINDO selalu berdekatan. Benda yang jauh dari tangan pertama atau
 * ukurannya sangat berbeda (misalnya wajah) bukan pasangannya.
 */
function isPair(first, second) {
  const a = boundingBox(first), b = boundingBox(second);
  const gapX = Math.max(a.x1, b.x1) - Math.min(a.x2, b.x2);
  const gapY = Math.max(a.y1, b.y1) - Math.min(a.y2, b.y2);
  const ratio = boxSize(b) / boxSize(a);
  return Math.max(gapX, gapY) < 0.5 * Math.max(boxSize(a), boxSize(b)) && ratio > 0.4 && ratio < 2.5;
}

let tracked = []; // tangan di frame sebelumnya, paling banyak dua
let trust = 0; // kepercayaan bahwa tangan kedua memang ada, 0 sampai MAX_TRUST
let alone = true; // pencarian biasa yang terakhir hanya menemukan satu tangan
let missed = 0; // berapa frame berturut-turut tidak ada tangan yang ketemu
let turn = 0; // nomor frame

/**
 * Cari tangan di satu frame, paling banyak maxHands. Satu frame biasanya satu kali pencarian:
 * - Frame ganjil: cari semua tangan di sekitar posisi terakhir. Kalau tidak ada, cari di seluruh gambar.
 * - Frame genap: kalau baru satu tangan yang terlihat, tutup tangan itu lalu cari pasangannya.
 * Tangan kedua: setiap ketemu trust naik 2, setiap gagal turun 1. Jadi yang ketemu sekali belum dipakai,
 * dan yang sudah dipercaya tidak langsung hilang saat MediaPipe meleset beberapa frame.
 */
export function trackHands(source, width, height, maxHands = 2) {
  turn += 1;
  const pick = (list) => list[turn % list.length];

  if (maxHands === 2 && tracked.length && alone && turn % 2 === 0) {
    const [first, last] = tracked;
    const second = findSecondHand(source, width, height, first,
      squareArea(boundingBox(first), pick(SECOND_SCALES)));
    trust = Math.min(Math.max(trust + (second ? 2 : -1), 0), MAX_TRUST);
    tracked = makePair(first, second ?? last);
    return tracked;
  }

  let hands = [];
  if (tracked.length) {
    hands = findHands(source, width, height, squareArea(boundingBox(tracked.flat()), pick(AREA_SCALES)), true);
  }
  if (!hands.length) {
    const [scale, smooth] = pick(FULL_SEARCH);
    hands = findHands(source, width, height, squareArea({ x1: 0, y1: 0, x2: width, y2: height }, scale), smooth);
  }
  if (!hands.length) {
    missed += 1;
    if (missed > MAX_MISSED) resetTracking();
    return tracked;
  }
  missed = 0;
  const [first, second] = hands;
  alone = maxHands === 1 || !second || !isPair(first, second);
  if (!alone) trust = MAX_TRUST;
  tracked = makePair(first, alone ? partnerOf(first) : second);
  return tracked;
}

/** Tangan kedua dipakai kalau sudah dipercaya dan masih berdekatan dengan tangan pertama. */
function makePair(first, second) {
  return second && trust >= MIN_TRUST && isPair(first, second) && !isFace(second) ? [first, second] : [first];
}

/** Dari dua tangan di frame sebelumnya, ambil yang bukan tangan ini (yang paling jauh darinya). */
function partnerOf(hand) {
  if (tracked.length < 2) return null;
  const distance = (other) => Math.hypot(other[9].x - hand[9].x, other[9].y - hand[9].y); // titik 9 = tengah tangan
  const [a, b] = tracked;
  return distance(a) > distance(b) ? a : b;
}

/** Lupakan posisi tangan terakhir. */
export function resetTracking() {
  tracked = [];
  trust = missed = 0;
  alone = true;
}

let faces = []; // kotak wajah terakhir: { x, y, width, height } dalam piksel gambar asli
let faceTurn = 0; // nomor frame sejak pencarian wajah dimulai
let faceMissed = 0; // berapa kali berturut-turut wajah tidak ketemu
let faceCover = true; // tombol nyala/mati di Mode Belajar

/** Cari wajah tiap FACE_EVERY frame. Di antaranya, dan saat wajah tertutup tangan, posisi terakhir dipakai. */
export function trackFaces(source) {
  if (!faceCover || faceTurn++ % FACE_EVERY) return;
  const found = faceDetector.detect(source).detections
    .map(({ boundingBox: box }) => ({ x: box.originX, y: box.originY, width: box.width, height: box.height }));
  faceMissed = found.length ? 0 : faceMissed + 1;
  if (found.length || faceMissed > MAX_FACE_MISSED) faces = found;
}

/** Nyalakan atau matikan penutup wajah. Mati = cara baca lama, untuk perbandingan. */
export function setFaceCover(on) {
  faceCover = on;
  faces = [];
  faceTurn = faceMissed = 0;
  resetTracking();
}

/**
 * Benar kalau "tangan" ini sebenarnya wajah. MediaPipe kadang menaruh 21 titik tangan di wajah, dan
 * titik pergelangannya (titik 0) jatuh di wajah juga. Pada tangan asli di depan wajah, pergelangan hampir
 * selalu di luar wajah. Pengecualiannya kepalan yang menutupi wajah, misalnya G, jadi pengguna diminta menurunkan tangan.
 */
function isFace(hand) {
  return faces.some(({ x, y, width, height }) =>
    Math.hypot(hand[0].x - (x + width / 2), hand[0].y - (y + height / 2)) < 0.7 * width);
}

/**
 * Gambar penutup untuk semua wajah: kepala dan leher diberi warna polos, lalu bentuk tangan dilubangi
 * supaya tangan di depan wajah tetap terlihat. Kembalikan null kalau tidak ada wajah.
 */
function coverFaces(hands, width, height) {
  if (!faces.length) return null;
  faceCanvas.width = width; // mengatur lebar sekaligus mengosongkan kanvas
  faceCanvas.height = height;
  const context = faceCanvas.getContext("2d");
  context.fillStyle = FACE_COLOR;
  for (const { x, y, width: w, height: h } of faces) {
    // Kotak wajah hanya dari dahi sampai dagu, jadi penutupnya dilebarkan untuk rambut, telinga, dan leher.
    const middle = x + w / 2;
    context.beginPath();
    context.ellipse(middle, y + 0.38 * h, 0.78 * w, 1.02 * h, 0, 0, 2 * Math.PI);
    context.rect(middle - 0.5 * w, y + 0.38 * h, w, 1.07 * h);
    context.fill();
  }
  context.globalCompositeOperation = "destination-out"; // gambar berikutnya menghapus penutup
  for (const hand of hands) drawHandShape(context, hand);
  return faceCanvas;
}

/** Bentuk tangan dari 21 titik: telapak, lima jari, dan lengan bawah, dengan garis setebal jari. */
function drawHandShape(context, hand) {
  const distance = (a, b) => Math.hypot(hand[a].x - hand[b].x, hand[a].y - hand[b].y);
  const palm = Math.max(distance(9, 0), 0.8 * distance(5, 17)); // panjang telapak
  const line = (points, thickness) => {
    context.lineWidth = thickness;
    context.beginPath();
    for (const p of points) context.lineTo(p.x, p.y);
    context.stroke();
  };
  context.lineCap = context.lineJoin = "round";
  line([0, 1, 2, 5, 9, 13, 17, 0].map((i) => hand[i]), 0.34 * palm);
  context.fill();
  for (const start of [1, 5, 9, 13, 17]) line(hand.slice(start, start + 4), 0.34 * palm);
  const [wrist, middle] = [hand[0], hand[9]];
  const reach = 2.2 * palm / (distance(9, 0) || 1); // lengan diteruskan lurus dari telapak
  line([wrist, { x: wrist.x + (wrist.x - middle.x) * reach, y: wrist.y + (wrist.y - middle.y) * reach }], 0.62 * palm);
}

/** Area crop di sekitar tangan, sama dengan training: kotak semua tangan + margin 25% di tiap sisi. */
function cropArea(hands, scale = 1) {
  return squareArea(boundingBox(hands.flat()), scale * (1 + 2 * meta.crop_margin));
}

/** Potong area persegi, lalu ubah ukurannya menjadi 224 x 224. cover = penutup wajah, atau null. */
function squareCrop(source, width, height, { left, top, side }, canvas, cover) {
  const scale = meta.img_size / side;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.fillStyle = "black"; // area di luar gambar hitam, sama dengan Pillow
  context.fillRect(0, 0, meta.img_size, meta.img_size);
  context.imageSmoothingQuality = "high";
  context.drawImage(source, -left * scale, -top * scale, width * scale, height * scale);
  if (cover) context.drawImage(cover, -left * scale, -top * scale, width * scale, height * scale);
  return canvas;
}

/**
 * Peluang 26 huruf untuk satu frame. Kalau crop pertama kurang yakin, crop kedua ikut dibaca
 * dan yang lebih yakin dipakai:
 * - Dua tangan terbaca: crop keduanya, lalu crop tangan pertama saja (tangan kedua bisa salah baca).
 * - Satu tangan terbaca: crop tangan itu, lalu crop lebar (tangan kedua bisa ada tetapi tidak terbaca).
 * Normalisasi piksel sudah ada di dalam model.
 */
export async function predictLetters(source, width, height, hands, modelName) {
  const first = [hands[0]];
  const choices = hands.length === 2 ? [[hands, 1], [first, 1]] : [[first, 1], [first, WIDE_CROP]];
  const cover = coverFaces(hands, width, height); // semua tangan yang terbaca tetap terlihat, di kedua crop
  let best = { confidence: 0 };
  for (const [i, [used, scale]] of choices.entries()) {
    const area = cropArea(used, scale);
    const crop = squareCrop(source, width, height, area, cropCanvases[i], cover);
    const output = tf.tidy(() =>
      models[modelName].predict(tf.browser.fromPixels(crop).toFloat().expandDims(0)));
    const probs = await output.data();
    output.dispose();
    const confidence = Math.max(...probs);
    if (confidence > best.confidence) best = { probs, area, crop, confidence };
    if (confidence >= SURE_CONFIDENCE) break;
  }
  return best;
}

/** Tiga huruf dengan peluang terbesar. */
export function topLetters(probs) {
  return labels.map((label, i) => ({ label, confidence: probs[i] }))
    .sort((a, b) => b.confidence - a.confidence).slice(0, 3);
}

/** Tiga tebakan teratas satu model untuk crop yang sudah jadi (dipakai uji webcam). */
export async function readCrop(crop, modelName) {
  const output = tf.tidy(() => models[modelName].predict(tf.browser.fromPixels(crop).toFloat().expandDims(0)));
  const probs = await output.data();
  output.dispose();
  return topLetters(probs);
}

/**
 * Hitung jari yang terangkat dari 21 titik satu tangan (Mode Angka).
 * Jari terangkat kalau ujungnya lebih jauh dari pergelangan (titik 0) daripada sendi tengahnya.
 * Jempol dibandingkan dengan pangkal kelingking (titik 17), karena jempol membuka ke samping.
 */
export function countFingers(hand) {
  const distance = (a, b) => Math.hypot(hand[a].x - hand[b].x, hand[a].y - hand[b].y);
  let count = 0;
  for (const [tip, middle] of [[8, 6], [12, 10], [16, 14], [20, 18]]) {
    if (distance(tip, 0) > distance(middle, 0) * 1.1) count += 1;
  }
  if (distance(4, 17) > distance(3, 17) * 1.15) count += 1;
  return count;
}

const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

/** Gambar titik tangan dan kotak crop. Kalau belum ada tangan, gambar kotak panduan di tengah. */
function drawHands(overlay, hands, crop) {
  const context = overlay.getContext("2d");
  context.clearRect(0, 0, overlay.width, overlay.height);
  const area = crop ?? squareArea({ x1: 0, y1: 0, x2: overlay.width, y2: overlay.height }, 0.55);
  context.setLineDash(crop ? [] : [14, 10]);
  context.lineWidth = 2;
  context.strokeStyle = "#E8743B";
  context.strokeRect(area.left, area.top, area.side, area.side);
  context.setLineDash([]);
  context.lineWidth = 3;
  context.strokeStyle = "#F1E2CF";
  context.fillStyle = "#E8743B";
  for (const hand of hands) {
    context.beginPath();
    for (const [a, b] of BONES) {
      context.moveTo(hand[a].x, hand[a].y);
      context.lineTo(hand[b].x, hand[b].y);
    }
    context.stroke();
    for (const p of hand) {
      context.beginPath();
      context.arc(p.x, p.y, 4, 0, 2 * Math.PI);
      context.fill();
    }
  }
}

/** Benar kalau minimal seperempat titik tangan berada di dalam kotak wajah. */
function coversFace(hands) {
  const points = hands.flat();
  const inside = points.filter((p) => faces.some(({ x, y, width, height }) =>
    p.x > x && p.x < x + width && p.y > y && p.y < y + height));
  return inside.length >= points.length / 4;
}

/** Petunjuk posisi tangan untuk pengguna. */
function handHint(hands, height, { label, confidence }) {
  if (!hands.length || coversFace(hands)) return "Taruh tangan di depan dada, jangan di depan wajah.";
  if (boxSize(boundingBox(hands.flat())) < FAR_HAND * height) return "Tangan terlalu jauh, dekatkan ke kamera.";
  if (hands.length === 1 && confidence >= MIN_CONFIDENCE && TWO_HAND_LETTERS.includes(label)) {
    return `Huruf ${label} memakai 2 tangan, baru 1 yang terbaca.`;
  }
  return `${hands.length} tangan terbaca.`;
}

/**
 * Buka kamera dan baca tangan terus-menerus. cropView = kanvas kecil untuk gambar yang masuk ke model.
 * onFrame menerima { hasHand, hands, label, confidence, top3, crop, probs, faceCover, fps, hint }. label = tebakan teratas atau null.
 * Kalau kamera atau model gagal, mode demo aktif: tahan tombol huruf di keyboard.
 */
export async function startDetector({ video, overlay, cropView, modelName, onFrame, onStatus }) {
  const state = { modelName, mode: "huruf", isDemo: false };
  let history = [];

  state.setModel = async (name) => {
    onStatus("Memuat model…");
    await loadModel(name);
    history = [];
    state.modelName = name;
    onStatus("Kamera aktif");
  };
  state.setMode = (mode) => {
    history = [];
    setFaceCover(faceCover); // lupakan posisi wajah dan tangan
    state.mode = mode;
  };

  onStatus("Memuat model dan kamera…");
  try {
    const camera = navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    [video.srcObject] = await Promise.all([camera, loadModel(modelName)]);
    await video.play();
  } catch (error) {
    console.error(error);
    onStatus(`${error.name === "NotAllowedError" ? "Izinkan kamera lewat ikon di bilah alamat" : "Kamera atau model gagal dimuat, cek kamera dan internet"}, `
      + "lalu coba lagi.");
    state.isDemo = true;
    startDemo(state, onFrame);
    return state;
  }
  overlay.width = video.videoWidth;
  overlay.height = video.videoHeight;
  video.parentElement.style.aspectRatio = `${overlay.width} / ${overlay.height}`;
  onStatus("Kamera aktif");

  let last = performance.now(), frameMs = 200;
  async function readFrame() {
    const width = overlay.width, height = overlay.height;
    const result = { hasHand: false, label: null, confidence: 0, top3: [] };
    const mode = state.mode;
    trackFaces(video); // di mode huruf dan angka, supaya wajah tidak terbaca sebagai tangan
    if (mode === "angka") {
      const hands = trackHands(video, width, height, 1);
      drawHands(overlay, hands, hands.length ? cropArea(hands) : null);
      cropView.hidden = true;
      result.hint = handHint(hands, height, result);
      if (hands.length) {
        const fingers = countFingers(hands[0]);
        Object.assign(result, { hasHand: true, label: String(fingers), confidence: 1 });
      }
    } else {
      const hands = trackHands(video, width, height);
      cropView.hidden = !hands.length;
      if (hands.length) {
        const { probs, area, crop } = await predictLetters(video, width, height, hands, state.modelName);
        drawHands(overlay, hands, area);
        cropView.getContext("2d").drawImage(crop, 0, 0, cropView.width, cropView.height);
        history = [...history, probs].slice(-SMOOTH_FRAMES);
        const top3 = labels
          .map((label, i) => ({ label, confidence: history.reduce((sum, p) => sum + p[i], 0) / history.length }))
          .sort((a, b) => b.confidence - a.confidence).slice(0, 3);
        Object.assign(result, { hasHand: true, ...top3[0], top3, crop, probs }); // crop dan probs untuk uji webcam
      } else {
        drawHands(overlay, hands);
        history = [];
      }
      result.hands = hands.length;
      result.faceCover = faceCover;
      result.hint = handHint(hands, height, result);
    }
    const now = performance.now();
    frameMs = 0.9 * frameMs + 0.1 * (now - last);
    last = now;
    // Mode bisa berganti saat model masih menghitung. Hasil lama dibuang.
    if (mode === state.mode) onFrame({ ...result, fps: 1000 / frameMs });
    requestAnimationFrame(loop);
  }
  function loop() {
    readFrame().catch((error) => {
      console.error(error);
      onStatus("Pembacaan kamera berhenti. Muat ulang halaman.");
    });
  }
  loop();
  return state;
}

/** Tahan tombol keyboard = menahan isyarat dengan keyakinan 90%. */
function startDemo(state, onFrame) {
  let key = null;
  document.addEventListener("keydown", (event) => {
    if (event.target.matches("input, select")) return;
    const pattern = state.mode === "angka" ? /^[1-4]$/ : /^[a-z]$/i;
    if (pattern.test(event.key)) key = event.key.toUpperCase();
  });
  document.addEventListener("keyup", () => { key = null; });
  setInterval(() => onFrame({
    hasHand: key !== null,
    hands: 2,
    label: key,
    confidence: key ? 0.9 : 0,
    top3: key ? [{ label: key, confidence: 0.9 }] : [],
    hint: "",
    fps: 10,
  }), 100);
}

/**
 * Pelacak "tahan isyarat", logikanya sama dengan class Speller di src/uji_webcam.py.
 * locked berisi huruf hanya pada saat huruf itu selesai ditahan selama holdMs.
 * Huruf yang sama terkunci lagi setelah tangan diturunkan atau huruf lain masuk.
 * needBothHands: huruf dua tangan baru terkunci setelah kedua tangan sempat terbaca. Selama yang kedua
 * belum terbaca, oneHandOnly bernilai true.
 */
export function createHoldTracker({ holdMs = 1000, needBothHands = false } = {}) {
  let label, since, lastMatch, blocked, lastSeen, sawBoth;

  function reset() {
    label = blocked = null;
    since = lastMatch = lastSeen = 0;
    sawBoth = false;
  }

  function update({ hasHand, hands, label: guess, confidence }, now) {
    const current = confidence >= MIN_CONFIDENCE ? guess : null;
    if (hasHand) lastSeen = now;
    else if (now - lastSeen > TOLERANCE_MS) blocked = null;

    if (current === label) {
      lastMatch = now;
    } else if (label === null || label === blocked || now - lastMatch > TOLERANCE_MS) {
      label = current;
      since = lastMatch = now;
      sawBoth = false;
    }
    if (hands === 2) sawBoth = true;
    if (label === null || label === blocked) {
      since = now;
      return { progress: 0, locked: null, oneHandOnly: false };
    }
    const progress = Math.min((now - since) / holdMs, 1);
    if (progress < 1 || current !== label) return { progress, locked: null, oneHandOnly: false };
    if (needBothHands && !sawBoth && TWO_HAND_LETTERS.includes(label)) {
      return { progress, locked: null, oneHandOnly: true };
    }
    blocked = label;
    return { progress, locked: label, oneHandOnly: false };
  }

  reset();
  return { update, reset };
}

/** Isi pilihan model dan ingat pilihan terakhir. */
export function setupModelSelect(select, onChange) {
  for (const [name, text] of Object.entries(MODEL_NAMES)) select.add(new Option(text, name));
  try {
    const saved = localStorage.getItem("model");
    if (saved in MODEL_NAMES) select.value = saved;
  } catch { /* localStorage diblokir, pakai pilihan awal */ }
  select.addEventListener("change", () => {
    try {
      localStorage.setItem("model", select.value);
    } catch { /* pilihan tidak tersimpan, aplikasi tetap jalan */ }
    onChange(select.value);
  });
}
