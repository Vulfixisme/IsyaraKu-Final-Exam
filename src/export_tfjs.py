"""
Tahap 9: Export model ke TensorFlow.js untuk web.
Jalankan: pdm run export   (semua model)   atau: python src/export_tfjs.py --model mobilenet

Alur: models/p2_{nama}.keras -> SavedModel -> web/model/{nama}/model.json + bobot .bin

Konverter tensorflowjs bentrok dengan TensorFlow di .venv dan tidak lengkap di Windows,
jadi dipasang di virtual env terpisah di WSL. Cara memasangnya ada di web/model/README.md.
"""
import argparse
import json
import subprocess

import tensorflow as tf

from config import CLASSES, CROP_MARGIN, IMG_SIZE, MODELS_DIR, ROOT, WEB_MODEL_DIR

WEB_MODELS = ["efficientnet", "mobilenet", "cnn"]  # yang pertama menjadi pilihan awal di web
WSL_DISTRO = "Ubuntu-24.04"  # nama dari perintah wsl -l
CONVERTER = "~/tfjs-konversi/bin/tensorflowjs_converter"


def export_model(name):
    """Ubah satu model Keras menjadi model TensorFlow.js. Kembalikan ukurannya (MB)."""
    saved_model = MODELS_DIR / f"p2_{name}_savedmodel"
    model = tf.keras.models.load_model(MODELS_DIR / f"p2_{name}.keras", compile=False)
    model.export(saved_model)

    out_dir = WEB_MODEL_DIR / name
    out_dir.mkdir(parents=True, exist_ok=True)
    # Path relatif dari folder proyek, karena WSL menulis F:\ sebagai /mnt/f.
    command = (f"{CONVERTER} --input_format=tf_saved_model "
               f"{saved_model.relative_to(ROOT).as_posix()} {out_dir.relative_to(ROOT).as_posix()}")
    subprocess.run(["wsl", "-d", WSL_DISTRO, "-e", "bash", "-c", command], cwd=ROOT, check=True)
    return sum(file.stat().st_size for file in out_dir.iterdir()) / 1024 ** 2


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", choices=WEB_MODELS, help="kosongkan untuk semua model")
    args = parser.parse_args()

    for name in [args.model] if args.model else WEB_MODELS:
        print(f"{name}: {export_model(name):.1f} MB")

    (WEB_MODEL_DIR / "labels.json").write_text(json.dumps(CLASSES), encoding="utf-8")
    meta = {"img_size": IMG_SIZE, "crop_margin": CROP_MARGIN, "models": WEB_MODELS}
    (WEB_MODEL_DIR / "meta.json").write_text(json.dumps(meta), encoding="utf-8")


if __name__ == "__main__":
    main()
