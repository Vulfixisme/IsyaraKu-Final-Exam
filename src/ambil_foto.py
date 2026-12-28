"""
Ambil foto isyarat lewat webcam. Jalankan: pdm run foto

Pilih huruf, tekan Spasi, lalu siapkan tangan selama 3 detik. Kamera mengambil 5 foto
berurutan. Geser atau miringkan tangan sedikit di antara foto supaya hasilnya bervariasi.

Spasi = mulai (tekan lagi untuk batal), A-Z = pilih huruf, Backspace = hapus foto terakhir,
Esc = keluar

Foto asli tersimpan di data/webcam/{huruf}/ di laptop ini dan tidak ikut ke Git.
Nama file: {nama}_{waktu seri}_{nomor}.jpg. Nama dan waktu dipakai untuk memisahkan
data latih dan data uji, karena foto dalam satu seri hampir sama.
"""
import re
import time

import cv2

from config import CLASSES, ROOT

OUTPUT_DIR = ROOT / "data" / "webcam"
EXAMPLE_DIR = ROOT / "web" / "assets" / "huruf"
PHOTOS_PER_SERIES = 5   # jumlah foto sekali tekan Spasi
COUNTDOWN_SECONDS = 3   # waktu menyiapkan tangan, karena sebagian huruf memakai dua tangan
INTERVAL_SECONDS = 0.8  # jeda antar foto dalam satu seri
WINDOW = "IsyaraKu - ambil foto"
GREEN, YELLOW, WHITE = (80, 220, 80), (0, 200, 255), (255, 255, 255)  # format BGR


def count_photos(letter):
    """Jumlah foto yang sudah ada untuk satu huruf, dari semua orang."""
    return len(list((OUTPUT_DIR / letter).glob("*.jpg")))


def save_photo(frame, letter, name, series, number):
    """Simpan frame asli, tanpa tulisan dan tanpa dicermin. Kembalikan lokasi filenya."""
    folder = OUTPUT_DIR / letter
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{name}_{series}_{number}.jpg"
    if not cv2.imwrite(str(path), frame, [cv2.IMWRITE_JPEG_QUALITY, 95]):
        raise SystemExit(f"Foto tidak bisa disimpan di {path}")
    return path


def write(view, text, position, scale=0.7, color=WHITE):
    """Tulis teks dengan tepi hitam supaya terbaca di latar terang."""
    cv2.putText(view, text, position, cv2.FONT_HERSHEY_SIMPLEX, scale, (0, 0, 0), 5, cv2.LINE_AA)
    cv2.putText(view, text, position, cv2.FONT_HERSHEY_SIMPLEX, scale, color, 2, cv2.LINE_AA)


def draw(frame, letter, total, example, message):
    """Gambar tampilan di atas salinan frame, jadi foto yang disimpan tetap bersih."""
    view = cv2.flip(frame, 1)  # cermin untuk pengguna
    height, width = view.shape[:2]
    write(view, letter, (15, 65), 2.2, GREEN)
    write(view, f"{total} foto", (15, 100))
    if example is not None:
        view[10:160, width - 160:width - 10] = cv2.resize(example, (150, 150))  # contoh isyarat
    write(view, message, (15, height - 50), 0.8, YELLOW)
    write(view, "Spasi mulai/batal   A-Z huruf   Backspace hapus   Esc keluar", (15, height - 15), 0.5)
    return view


def main():
    name = input("Nama orang yang difoto (contoh: budi): ").strip().lower()
    name = re.sub(r"[^a-z0-9]", "", name) or "tanpanama"
    camera = cv2.VideoCapture(0)
    if not camera.isOpened():
        raise SystemExit("Kamera tidak bisa dibuka. Tutup aplikasi lain yang memakai kamera.")

    letter = CLASSES[0]
    saved = []      # foto yang diambil sejak program dibuka
    series = None   # waktu mulai seri, None kalau tidak sedang memotret
    taken = 0       # jumlah foto di seri ini
    next_shot = 0   # waktu foto berikutnya
    print("Kamera siap. Klik jendela kamera, lalu tekan Spasi untuk mulai.")
    while True:
        ok, frame = camera.read()
        if not ok:
            print("Gambar dari kamera terputus.")
            break
        now = time.monotonic()
        if series and now >= next_shot:
            taken += 1
            saved.append(save_photo(frame, letter, name, series, taken))
            next_shot = now + INTERVAL_SECONDS
            if taken == PHOTOS_PER_SERIES:
                series = None

        if series is None:
            message = f"Tekan Spasi untuk {PHOTOS_PER_SERIES} foto"
        elif taken == 0:
            message = f"Siapkan tangan: {next_shot - now:.0f}"
        else:
            message = f"Foto {taken} dari {PHOTOS_PER_SERIES}, geser tangan sedikit"
        example = cv2.imread(str(EXAMPLE_DIR / f"{letter}.jpg"))
        cv2.imshow(WINDOW, draw(frame, letter, count_photos(letter), example, message))

        key = cv2.waitKey(1) & 0xFF
        # 27 = Esc. Pengecekan kedua menangani tombol X di jendela.
        if key == 27 or cv2.getWindowProperty(WINDOW, cv2.WND_PROP_VISIBLE) < 1:
            break
        if key == ord(" "):
            series = None if series else time.strftime("%Y%m%d-%H%M%S")
            taken = 0
            next_shot = now + COUNTDOWN_SECONDS
        elif series is None and key == 8 and saved:  # Backspace
            saved.pop().unlink(missing_ok=True)
        elif series is None and chr(key).upper() in CLASSES:
            letter = chr(key).upper()
    camera.release()
    cv2.destroyAllWindows()
    print(f"{len(saved)} foto baru tersimpan di {OUTPUT_DIR}")
    print("Jumlah per huruf:", ", ".join(f"{c} {count_photos(c)}" for c in CLASSES))


if __name__ == "__main__":
    main()
