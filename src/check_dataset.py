"""
Tahap 1: Cek dataset di data/raw/ (satu folder per huruf).
Jalankan: pdm run check

Memeriksa jumlah gambar per kelas, ukuran gambar, file rusak, dan duplikat,
lalu menyimpan grafik distribusi ke reports/dataset_distribution.png.
"""
import hashlib
from collections import Counter, defaultdict

import matplotlib
matplotlib.use("Agg")  # simpan grafik ke file tanpa membuka jendela
import matplotlib.pyplot as plt
from PIL import Image
from pillow_heif import register_heif_opener

from config import (CLASSES, DATA_RAW, EXCLUDED_FILES, IMAGE_EXTENSIONS,
                    MIN_IMAGES, REPORTS_DIR)

# Sebagian foto iPhone berformat HEIC walaupun ekstensinya .jpg.
# Baris ini membuat Pillow bisa membukanya.
register_heif_opener()


def list_images(letter, raw_dir=DATA_RAW):
    """Kembalikan daftar path gambar yang dipakai untuk satu huruf."""
    images = []
    for path in sorted((raw_dir / letter).iterdir()):
        if path.name.startswith("._"):  # file metadata macOS, bukan gambar
            continue
        if path.suffix.lower() not in IMAGE_EXTENSIONS:
            continue
        if f"{letter}/{path.name}" in EXCLUDED_FILES:
            continue
        images.append(path)
    return images


def count_images_per_class(raw_dir=DATA_RAW):
    """Kembalikan dict {huruf: jumlah_gambar}."""
    return {letter: len(list_images(letter, raw_dir)) for letter in CLASSES}


def find_broken_and_duplicates(raw_dir=DATA_RAW):
    """Kembalikan (daftar_file_rusak, daftar_grup_duplikat)."""
    broken = []
    files_by_hash = defaultdict(list)
    for letter in CLASSES:
        for path in list_images(letter, raw_dir):
            # File yang isinya sama persis menghasilkan hash yang sama.
            files_by_hash[hashlib.md5(path.read_bytes()).hexdigest()].append(path)
            try:
                with Image.open(path) as image:
                    image.load()  # baca semua piksel, supaya file terpotong ketahuan
            except Exception:
                broken.append(path)
    duplicates = [paths for paths in files_by_hash.values() if len(paths) > 1]
    return broken, duplicates


def count_image_sizes(raw_dir=DATA_RAW):
    """Kembalikan Counter {(lebar, tinggi): jumlah_gambar}."""
    sizes = Counter()
    for letter in CLASSES:
        for path in list_images(letter, raw_dir):
            try:
                with Image.open(path) as image:
                    sizes[image.size] += 1
            except Exception:
                continue  # file rusak dilaporkan oleh find_broken_and_duplicates
    return sizes


def plot_distribution(counts, out_path=REPORTS_DIR / "dataset_distribution.png"):
    """Simpan grafik batang distribusi kelas."""
    fig, ax = plt.subplots(figsize=(11, 4.5))
    bars = ax.bar(list(counts), list(counts.values()), color="#2a78d6", width=0.7)
    ax.bar_label(bars, fontsize=8, color="#52514e", padding=2)
    ax.set_title(f"Jumlah gambar per huruf (total {sum(counts.values())})", loc="left")
    ax.set_xlabel("Huruf")
    ax.set_ylabel("Jumlah gambar")
    ax.spines[["top", "right"]].set_visible(False)
    ax.grid(axis="y", color="#e1e0d9", linewidth=0.8)
    ax.set_axisbelow(True)  # garis bantu di belakang batang
    fig.tight_layout()
    fig.savefig(out_path, dpi=150)
    plt.close(fig)


def main():
    counts = count_images_per_class()
    total = sum(counts.values())
    print("Jumlah gambar per huruf:")
    for letter, count in counts.items():
        print(f"  {letter}: {count}")
    print(f"Total: {total}")
    print(f"Paling sedikit {min(counts.values())}, paling banyak {max(counts.values())}")

    sizes = count_image_sizes()
    print("\nUkuran gambar (lebar x tinggi):")
    print("  terkecil   :", min(sizes, key=lambda s: s[0] * s[1]))
    print("  terbesar   :", max(sizes, key=lambda s: s[0] * s[1]))
    print("  paling umum:", sizes.most_common(1)[0])

    print("\nMemeriksa file rusak dan duplikat (beberapa menit)...")
    broken, duplicates = find_broken_and_duplicates()
    print(f"File rusak: {len(broken)}")
    for path in broken:
        print("  ", path.relative_to(DATA_RAW))
    print(f"Grup duplikat: {len(duplicates)}")
    for paths in duplicates:
        print("  ", [str(path.relative_to(DATA_RAW)) for path in paths])

    plot_distribution(counts)
    print("\nGrafik disimpan ke reports/dataset_distribution.png")

    if total >= MIN_IMAGES:
        print(f"Syarat minimal {MIN_IMAGES} gambar: TERPENUHI")
    else:
        print(f"Syarat minimal {MIN_IMAGES} gambar: BELUM, kurang {MIN_IMAGES - total}")


if __name__ == "__main__":
    main()
