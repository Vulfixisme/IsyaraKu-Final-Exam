"""
Tahap 2: Preprocessing: crop tangan, resize, split.
Skrip webcam memakai square_crop dari sini. Untuk memproses foto, pakai Tahap 2 di notebook.
Jangan jalankan file ini langsung: main() menghapus isi data/processed/ lebih dulu.

Alur: buka foto -> deteksi tangan -> gabungkan kotak semua tangan -> crop persegi
-> resize 224x224 -> simpan ke data/processed/{train,val,test}/{huruf}/.

PENTING: square_crop di sini harus SAMA dengan web/js/detector.js.
"""
import csv
import random
import re
import shutil
import urllib.request
from collections import Counter, defaultdict
from functools import lru_cache

import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import BaseOptions, vision
from PIL import Image, ImageDraw, ImageOps

from check_dataset import list_images
from config import (CLASSES, CROP_MARGIN, DATA_PROCESSED, HAND_CONFIDENCE,
                    HAND_MODEL_PATH, HAND_MODEL_URL, IMG_SIZE, MAX_EVAL_SHARE,
                    MIN_HAND_SIZE, PAD_SCALES, REPORTS_DIR, SECOND_HAND_PAD, SEED,
                    SPLIT_RATIO)

SPLITS = ("train", "val", "test")
MAX_SIDE = 1280  # foto dikecilkan dulu supaya deteksi lebih cepat

# Nama HP yang muncul di nama file. Urutan penting: yang lebih spesifik di atas
# (misalnya "iphone13promax" sebelum "iphone13").
DEVICES = [
    "iphone13promax", "iphone14pro", "iphone11", "iphone12", "iphone13", "iphone15",
    "iph15", "iphone7", "iphonexs", "iphonexr", "infinixhot11s", "infinixnote30",
    "oppoa53", "oppoa95", "oppoaseries", "opporeno11f", "pocof4", "pocox3", "realme7i",
    "redmi9pro", "rogphone5", "samsunga21s", "samsunga22", "samsunga23", "samsunga32",
    "samsunga33", "samsunga51", "samsunga53", "samsunga55", "galaxya325g", "galaxym14",
    "samsungm51", "s22ultra", "sonya7c", "vivov20", "vivov21", "vivov23", "mit10",
    "note8pro", "note9", "note11", "note12p",
]
# File tanpa nama HP. Pasangannya diketahui dari data EXIF (model kamera) foto tersebut.
DEVICE_ALIASES = {"20240509": "galaxya35", "img2024": "note12p", "img79": "iph15", "img80": "iph15"}


def load_photo(path):
    """Buka foto sebagai RGB dengan arah yang benar, sisi terpanjang maks. MAX_SIDE."""
    with Image.open(path) as image:
        # HP menyimpan arah foto di EXIF. Tanpa exif_transpose, sebagian foto jadi miring.
        image = ImageOps.exif_transpose(image).convert("RGB")
    image.thumbnail((MAX_SIDE, MAX_SIDE))
    return image


@lru_cache(maxsize=1)
def get_landmarker():
    """Buat detektor tangan MediaPipe sekali saja (model diunduh jika belum ada)."""
    if not HAND_MODEL_PATH.exists():
        urllib.request.urlretrieve(HAND_MODEL_URL, HAND_MODEL_PATH)
    options = vision.HandLandmarkerOptions(
        base_options=BaseOptions(model_asset_buffer=HAND_MODEL_PATH.read_bytes()),
        running_mode=vision.RunningMode.IMAGE,
        num_hands=2,
        min_hand_detection_confidence=HAND_CONFIDENCE,
        min_hand_presence_confidence=HAND_CONFIDENCE,
    )
    return vision.HandLandmarker.create_from_options(options)


def find_hands(image_rgb, pad_scale):
    """
    Deteksi tangan pada foto yang diberi bingkai hitam.
    Kembalikan satu array titik (21 x 2, piksel foto asli) untuk setiap tangan.
    """
    width, height = image_rgb.size
    side = round(max(width, height) * pad_scale)
    offset_x, offset_y = (side - width) // 2, (side - height) // 2
    canvas = Image.new("RGB", (side, side))
    canvas.paste(image_rgb, (offset_x, offset_y))

    mp_image = mp.Image(image_format=mp.ImageFormat.SRGB,
                        data=np.ascontiguousarray(np.asarray(canvas)))
    result = get_landmarker().detect(mp_image)
    # Koordinat landmark bernilai 0-1 terhadap canvas, jadi dikali side lalu digeser balik.
    hands = [np.array([(p.x * side - offset_x, p.y * side - offset_y) for p in hand])
             for hand in result.hand_landmarks]
    # np.ptp = nilai maks - min, yaitu lebar dan tinggi kotak tangan.
    min_size = MIN_HAND_SIZE * max(width, height)
    return [hand for hand in hands if np.ptp(hand, axis=0).max() >= min_size]


def find_second_hand(image_rgb, first):
    """
    Cari tangan kedua setelah tangan pertama ditutup kotak hitam.
    MediaPipe sering melewatkan tangan yang menempel ke tangan lain. Kalau tangan pertama
    ditutup, tangan kedua jadi lebih mudah terlihat. Kembalikan titik tangan kedua, atau None.
    """
    x1, y1 = first.min(axis=0)
    x2, y2 = first.max(axis=0)
    pad = SECOND_HAND_PAD * max(x2 - x1, y2 - y1)
    masked = image_rgb.copy()
    ImageDraw.Draw(masked).rectangle((x1 - pad, y1 - pad, x2 + pad, y2 + pad), fill=0)
    for scale in PAD_SCALES:
        hands = find_hands(masked, scale)
        if hands:
            return hands[0]
    return None


def detect_hands_bbox(image_rgb):
    """
    Deteksi semua tangan dan gabungkan kotaknya.
    Kembalikan ((x1, y1, x2, y2), jumlah_tangan), atau (None, 0) jika tidak ada tangan.
    """
    best = []
    for scale in PAD_SCALES:
        hands = find_hands(image_rgb, scale)
        if len(hands) > len(best):
            best = hands
        if len(best) == 2:  # maksimal 2 tangan, jadi tidak perlu mencoba lagi
            break
    if not best:
        return None, 0
    if len(best) == 1:
        second = find_second_hand(image_rgb, best[0])
        if second is not None:
            best = [best[0], second]
    points = np.concatenate(best)
    x1, y1 = points.min(axis=0)
    x2, y2 = points.max(axis=0)
    return (x1, y1, x2, y2), len(best)


def square_crop(image_rgb, bbox, margin=CROP_MARGIN, size=IMG_SIZE):
    """
    Ubah bbox menjadi persegi (sisi = sisi terpanjang x (1 + 2*margin)), berpusat di tengah bbox.
    Area di luar gambar diisi hitam. Resize ke size x size dan kembalikan gambarnya.
    """
    x1, y1, x2, y2 = bbox
    center_x, center_y = (x1 + x2) / 2, (y1 + y2) / 2
    side = round(max(x2 - x1, y2 - y1) * (1 + 2 * margin))
    left, top = round(center_x - side / 2), round(center_y - side / 2)
    # Pillow otomatis mengisi hitam untuk area crop di luar gambar.
    crop = image_rgb.crop((left, top, left + side, top + side))
    return crop.resize((size, size), Image.BILINEAR)


def get_device(path):
    """Kembalikan nama HP pemotret dari nama file, misalnya 'iphone11'."""
    name = re.sub(r"[^a-z0-9]", "", path.stem.lower())
    for prefix, device in DEVICE_ALIASES.items():
        if name.startswith(prefix):
            return device
    for device in DEVICES:
        if device in name:
            return device
    raise ValueError(f"Nama HP tidak dikenali: {path}")


def split_files(files_per_class, ratio=SPLIT_RATIO, seed=SEED):
    """
    Bagi file menjadi train/val/test PER HP, bukan per foto.
    Satu HP = satu orang dengan latar yang sama. Kalau fotonya tersebar di train dan test,
    model diuji dengan tangan yang sudah pernah dilihat (data leakage).
    Setiap HP memotret semua huruf, jadi pembagian per huruf tetap seimbang (stratified).
    Kembalikan dict {split: {huruf: [file]}}.
    """
    counts = Counter(get_device(f) for files in files_per_class.values() for f in files)
    total = sum(counts.values())
    devices = sorted(counts)
    random.Random(seed).shuffle(devices)

    # Isi test dan val sampai kuotanya penuh, sisanya masuk train.
    # HP dengan foto sangat banyak langsung masuk train, supaya test tidak didominasi satu HP.
    quota = {"test": ratio[2] * total, "val": ratio[1] * total}
    split_of, filled = {}, Counter()
    for device in devices:
        split_of[device] = "train"
        if counts[device] > MAX_EVAL_SHARE * total:
            continue
        for split in ("test", "val"):
            if filled[split] + counts[device] <= quota[split]:
                split_of[device] = split
                filled[split] += counts[device]
                break

    result = {split: defaultdict(list) for split in SPLITS}
    for letter, files in files_per_class.items():
        for file in files:
            result[split_of[get_device(file)]][letter].append(file)
    return result


def main():
    splits = split_files({letter: list_images(letter) for letter in CLASSES})
    no_hand, hand_counts, saved = [], defaultdict(Counter), defaultdict(Counter)

    for split in SPLITS:
        shutil.rmtree(DATA_PROCESSED / split, ignore_errors=True)  # buang hasil lama
        for letter in CLASSES:
            out_dir = DATA_PROCESSED / split / letter
            out_dir.mkdir(parents=True)
            for i, path in enumerate(splits[split][letter]):
                image = load_photo(path)
                bbox, n_hands = detect_hands_bbox(image)
                hand_counts[letter][n_hands] += 1
                if bbox is None:
                    no_hand.append((split, letter, path.name))
                    continue
                square_crop(image, bbox).save(out_dir / f"{get_device(path)}_{i:03d}.jpg", quality=95)
                saved[split][letter] += 1
            print(f"{split} {letter}: {saved[split][letter]} gambar", flush=True)

    with open(REPORTS_DIR / "no_hand.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["split", "huruf", "file"])
        writer.writerows(no_hand)

    print("\nHuruf  train  val  test | 0 tangan  1 tangan  2 tangan")
    for letter in CLASSES:
        n, h = [saved[s][letter] for s in SPLITS], hand_counts[letter]
        print(f"{letter:5}  {n[0]:5}  {n[1]:3}  {n[2]:4} | {h[0]:8}  {h[1]:8}  {h[2]:8}")
    total = sum(sum(saved[s].values()) for s in SPLITS)
    for split in SPLITS:
        n = sum(saved[split].values())
        devices = sorted({get_device(f) for files in splits[split].values() for f in files})
        print(f"\n{split}: {n} gambar ({n / total:.1%}) dari {len(devices)} HP: {', '.join(devices)}")
    print(f"\nTanpa tangan: {len(no_hand)} dari {total + len(no_hand)} foto, "
          "daftarnya di reports/no_hand.csv")


if __name__ == "__main__":
    main()
