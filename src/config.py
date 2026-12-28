"""
Konfigurasi bersama untuk seluruh skrip IsyaraKu.
Ubah nilai di sini saja; jangan menulis path atau angka langsung di skrip lain.
"""
import string
from pathlib import Path

# --- Path ---
ROOT = Path(__file__).resolve().parent.parent
DATA_RAW = ROOT / "data" / "raw"
DATA_PROCESSED = ROOT / "data" / "processed"
MODELS_DIR = ROOT / "models"
REPORTS_DIR = ROOT / "reports"
WEB_MODEL_DIR = ROOT / "web" / "model"

# --- Kelas ---
# Urutan ini WAJIB sama dengan web/model/labels.json.
# Sesuaikan jika dataset tidak memuat 26 huruf lengkap.
CLASSES = list(string.ascii_uppercase)  # ['A', 'B', ..., 'Z']
NUM_CLASSES = len(CLASSES)

# --- Dataset ---
MIN_IMAGES = 5000                    # syarat minimal modul
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".heic"}
# Dua foto ini salinan persis dari foto huruf lain, jadi labelnya salah.
EXCLUDED_FILES = {
    "E/E_polos gelap_Iphone_13promax.jpg",   # isinya huruf B
    "P/P_Polos Gelap_iPhone_XR.jpeg",        # isinya huruf D
}

# --- Gambar dan preprocessing ---
IMG_SIZE = 224                       # ukuran input model (piksel)
CROP_MARGIN = 0.25                   # margin crop tangan (25% dari sisi kotak)
HAND_MODEL_PATH = MODELS_DIR / "hand_landmarker.task"
HAND_MODEL_URL = ("https://storage.googleapis.com/mediapipe-models/hand_landmarker/"
                  "hand_landmarker/float16/1/hand_landmarker.task")  # sama dengan web
HAND_CONFIDENCE = 0.1                # rendah, karena foto dataset pasti berisi tangan
MIN_HAND_SIZE = 0.15                 # kotak < 15% sisi foto dianggap deteksi palsu
PAD_SCALES = (1.0, 1.5, 2.5)         # ukuran bingkai hitam yang dicoba saat deteksi
SECOND_HAND_PAD = 0.15               # kotak penutup tangan pertama dilebarkan 15% (cari tangan kedua)
SPLIT_RATIO = (0.70, 0.15, 0.15)     # train, val, test
MAX_EVAL_SHARE = 0.03                # HP dengan > 3% foto selalu masuk train
SEED = 42                            # pengacak split, sama dengan notebook

# --- Web ---
CONFIDENCE_THRESHOLD = 0.50          # batas huruf diterima di web, sama dengan web/js/detector.js
