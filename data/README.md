# Folder Data

Isi folder ini **tidak di-commit** ke GitHub (lihat `.gitignore`).

## data/raw/
Ekstrak dataset huruf BISINDO ke sini, satu folder per huruf:
```
data/raw/
├── A/  gambar1.jpg, gambar2.jpg, ...
├── B/
└── ... sampai Z/
```
Kalau struktur dataset aslinya berbeda (misalnya dipisah train/test atau format Roboflow),
susun ulang dulu ke format di atas.

## data/processed/
Dibuat oleh Tahap 2 dan 3 di `notebooks/isyaraku.ipynb`:
```
data/processed/
├── train/A ... Z
├── val/A ... Z
└── test/A ... Z
```
