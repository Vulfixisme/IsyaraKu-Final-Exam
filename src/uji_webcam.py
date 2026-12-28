"""
Tes model lewat webcam laptop. Jalankan: pdm run webcam

Tahan isyarat 3 detik sampai garis hijau penuh untuk memasukkan huruf ke transkrip.
Untuk huruf kembar, turunkan tangan dulu di antaranya.

1 = MobileNetV2, 2 = EfficientNetB0, 3 = CNN custom, Esc = keluar
A-Z = ketik huruf, Spasi = jarak antar kata, Backspace = hapus satu huruf, Enter = kosongkan

Program memproses gambar kamera di laptop tanpa menyimpannya.
"""
import time
from collections import deque

import cv2
import numpy as np
import tensorflow as tf
from PIL import Image

from config import CLASSES, MODELS_DIR
from preprocess import detect_hands_bbox, get_landmarker, square_crop

MODEL_KEYS = {ord("1"): "mobilenet", ord("2"): "efficientnet", ord("3"): "cnn"}
SMOOTH_FRAMES = 3      # rata-ratakan 3 frame supaya huruf di layar tidak berkedip
MIN_CONFIDENCE = 0.5   # di validation, batas 0,7 menolak 62 tebakan benar MobileNetV2, 0,5 hanya 20
HOLD_SECONDS = 3       # lama menahan isyarat sebelum huruf masuk
TOLERANCE_SECONDS = 0.5  # abaikan tebakan meleset atau tangan hilang yang lebih singkat dari ini
WINDOW = "IsyaraKu - uji webcam"
GREEN, YELLOW, WHITE = (80, 220, 80), (0, 200, 255), (255, 255, 255)  # format BGR


class Speller:
    """Kumpulkan huruf menjadi transkrip."""

    def __init__(self):
        self.text = ""
        self.letter = None    # huruf yang sedang ditahan
        self.since = 0        # waktu huruf itu mulai ditahan
        self.last_match = 0   # waktu terakhir tebakan sama dengan huruf itu
        self.blocked = None   # huruf terakhir, dikunci sampai tangan turun atau huruf lain masuk
        self.last_seen = 0    # waktu kamera terakhir melihat tangan

    def update(self, letter, has_hand, now):
        """Catat tebakan terbaru (None jika model ragu). Kembalikan progres tahan, 0 sampai 1."""
        if has_hand:
            self.last_seen = now
        elif now - self.last_seen > TOLERANCE_SECONDS:
            self.blocked = None

        if letter == self.letter:
            self.last_match = now
        elif self.letter in (None, self.blocked) or now - self.last_match > TOLERANCE_SECONDS:
            self.letter, self.since, self.last_match = letter, now, now

        if self.letter in (None, self.blocked):
            self.since = now
            return 0
        progress = min((now - self.since) / HOLD_SECONDS, 1)
        if progress == 1 and letter == self.letter:
            self.text += letter
            self.blocked = letter
        return progress

    def status(self, letter, progress):
        """Jelaskan kenapa huruf belum tertulis."""
        if letter is None:
            return f"Model ragu, butuh minimal {MIN_CONFIDENCE:.0%}"
        if letter == self.blocked:
            return f"{letter} sudah tertulis"
        return f"Tahan {HOLD_SECONDS * (1 - progress):.1f} detik lagi"


def predict(model, crop):
    """Kembalikan peluang 26 huruf untuk satu gambar crop."""
    batch = tf.constant(np.asarray(crop)[None], tf.float32)  # model menormalisasi sendiri
    return model(batch).numpy()[0]


def write(view, text, position, scale=0.8, color=WHITE):
    """Tulis teks dengan tepi hitam supaya terbaca di latar terang."""
    cv2.putText(view, text, position, cv2.FONT_HERSHEY_SIMPLEX, scale, (0, 0, 0), 5, cv2.LINE_AA)
    cv2.putText(view, text, position, cv2.FONT_HERSHEY_SIMPLEX, scale, color, 2, cv2.LINE_AA)


def draw(frame, bbox, n_hands, crop, probs, name, text, progress, status):
    """Gambar kotak tangan, tebakan, dan transkrip di atas frame kamera."""
    view = frame.copy()
    if bbox is not None:
        x1, y1, x2, y2 = map(int, bbox)
        cv2.rectangle(view, (x1, y1), (x2, y2), GREEN, 2)
    view = cv2.flip(view, 1)  # cermin untuk pengguna, model menerima frame asli
    height, width = view.shape[:2]

    write(view, f"Model: {name}", (15, 30), 0.7)
    if bbox is None:
        write(view, "Tangan tidak terdeteksi", (15, 75), 0.9, YELLOW)
    else:
        for row, i in enumerate(probs.argsort()[::-1][:3]):
            sure = row == 0 and probs[i] >= MIN_CONFIDENCE
            write(view, f"{CLASSES[i]}  {probs[i]:.0%}", (15, 95 + row * 45),
                  1.6 if row == 0 else 0.8, GREEN if sure else WHITE)
        write(view, f"Tangan terdeteksi: {n_hands}", (15, 220), 0.6)
        write(view, status, (15, 250), 0.7, YELLOW)
        cv2.rectangle(view, (15, 110), (15 + int(150 * progress), 116), GREEN, -1)  # progres tahan
        # Kanan atas: crop yang masuk ke model.
        preview = cv2.resize(cv2.cvtColor(np.asarray(crop), cv2.COLOR_RGB2BGR), (150, 150))
        view[10:160, width - 160:width - 10] = preview
    write(view, "Transkrip:", (15, height - 140), 0.6)
    text += "_"
    lines = [text[i:i + 25] for i in range(0, len(text), 25)][-2:]  # dua baris terakhir
    for row, line in enumerate(lines):
        write(view, line, (15, height - 105 + row * 35), 1.0, GREEN)
    write(view, "A-Z = ketik   Spasi = jarak   Backspace = hapus   Enter = kosongkan", (15, height - 40), 0.55)
    write(view, "1 MobileNetV2   2 EfficientNetB0   3 CNN   Esc keluar", (15, height - 15), 0.55)
    return view


def main():
    print("Memuat model, tunggu sebentar...")
    # Untuk satu gambar, tf.function lebih cepat daripada model.predict.
    models = {name: tf.function(tf.keras.models.load_model(MODELS_DIR / f"{name}.keras"))
              for name in MODEL_KEYS.values()}
    camera = cv2.VideoCapture(0)
    if not camera.isOpened():
        raise SystemExit("Kamera tidak bisa dibuka. Tutup aplikasi lain yang memakai kamera.")

    name = "mobilenet"
    history = deque(maxlen=SMOOTH_FRAMES)
    speller = Speller()
    start = time.monotonic()
    print("Kamera siap. Tekan Esc di jendela kamera untuk keluar.")
    while True:
        ok, frame = camera.read()
        if not ok:
            print("Gambar dari kamera terputus.")
            break
        image = Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
        now = time.monotonic() - start
        bbox, n_hands = detect_hands_bbox(image)  # deteksi dan crop sama dengan saat training
        crop = probs = letter = None
        if bbox is None:
            history.clear()
        else:
            crop = square_crop(image, bbox)
            history.append(predict(models[name], crop))
            probs = np.mean(history, axis=0)
            if probs.max() >= MIN_CONFIDENCE:
                letter = CLASSES[probs.argmax()]
        progress = speller.update(letter, bbox is not None, now)
        status = speller.status(letter, progress)
        cv2.imshow(WINDOW, draw(frame, bbox, n_hands, crop, probs, name,
                                speller.text, progress, status))

        key = cv2.waitKey(1) & 0xFF
        # 27 = Esc. Pengecekan kedua menangani tombol X di jendela.
        if key == 27 or cv2.getWindowProperty(WINDOW, cv2.WND_PROP_VISIBLE) < 1:
            break
        if key in MODEL_KEYS:
            name = MODEL_KEYS[key]
            history.clear()
        elif key == ord(" "):
            speller.text += " "
        elif key == 8:   # Backspace
            speller.text = speller.text[:-1]
        elif key == 13:  # Enter
            speller.text = ""
        elif chr(key).upper() in CLASSES:
            speller.text += chr(key).upper()
    camera.release()
    get_landmarker().close()
    cv2.destroyAllWindows()
    print(f"Transkrip: {speller.text}")


if __name__ == "__main__":
    main()
