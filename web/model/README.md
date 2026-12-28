# web/model/

Diisi oleh `pdm run export` (Tahap 9). Folder ini di-commit karena dibutuhkan saat deploy.

| File | Isi |
|---|---|
| `efficientnet/`, `mobilenet/`, `cnn/` | `model.json` (struktur graph model) dan `group1-shard*.bin` (bobot) |
| `labels.json` | urutan kelas A–Z, sama dengan `src/config.py` |
| `meta.json` | ukuran gambar, margin crop, dan daftar model |
| `wajah/blaze_face_short_range.tflite` | detektor wajah MediaPipe (BlazeFace), bukan hasil export. Dipakai `detector.js` untuk menutup wajah |

## Memasang konverter

Konverter butuh versi TensorFlow yang berbeda dari `.venv`, jadi dipasang terpisah di WSL (Ubuntu):

```bash
python3 -m venv ~/tfjs-konversi
~/tfjs-konversi/bin/pip install "tensorflow-cpu==2.19.*" flax jax jaxlib pandas packaging six importlib_resources "setuptools<81"
~/tfjs-konversi/bin/pip install --no-deps tensorflowjs==4.22.0 "tf-keras==2.19.*" tensorflow-hub
touch ~/tfjs-konversi/lib/python3.12/site-packages/tensorflow_decision_forests.py
```

Baris terakhir membuat modul kosong. Konverter mengimpor `tensorflow_decision_forests`, tetapi
paket itu hanya dipakai untuk model decision forest dan gagal dimuat bersama TensorFlow 2.19.
