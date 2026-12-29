# IsyaraKu: Klasifikasi Huruf Bahasa Isyarat Indonesia (BISINDO) untuk Komunikasi Inklusif Menggunakan CNN, MobileNetV2, dan EfficientNetB0

| | |
|---|---|
| **Nama** | Hafizh Al Bukhori (Vulfix) |
| **NIM** | 202310370311097 |
| **Tema** | Technology (data gambar) |
| **Dataset** | [BISINDO Indonesian Sign Language: Alphabet Image Data](https://doi.org/10.17632/ywnjpbcz8m.1), Samuel Ady Sanjaya, Mendeley Data V1, CC BY 4.0 |
| **Repo** | https://github.com/Vulfixisme/IsyaraKu-Final-Exam |
| **Demo** | https://isyaraku.cgk.apps.skalo.cloud |

Final Exam Praktikum Machine Learning, Laboratorium Informatika, Universitas Muhammadiyah Malang.

## 1. Project Description

### Latar belakang
Pelanggan Tuli yang memesan di kafe sering harus menulis atau menunjuk menu, karena kasirnya tidak paham BISINDO. IsyaraKu membaca huruf BISINDO dari kamera, menyusunnya menjadi nama menu, lalu mengucapkannya untuk kasir. Jawaban kasir kembali ke pelanggan sebagai teks.

### Tujuan
1. Mengenali 26 huruf BISINDO dari gambar tangan.
2. Membandingkan CNN yang dilatih dari nol dengan dua model transfer learning.
3. Memeriksa bagian gambar yang dipakai model lewat Grad-CAM.
4. Menjalankan model di browser, tanpa mengirim gambar kamera ke server.

### Isi web
- **Beranda:** daftar menu Kafe Rumah Ibu. Klik satu menu untuk melihat ejaan tangannya.
- **Pesan:** pelanggan memesan dengan isyarat. Hasilnya tampil di kamera seperti subtitle film dan diucapkan untuk kasir.
- **Belajar:** tirukan contoh huruf, lalu lihat apakah isyaratnya sudah tepat.
- **Tentang:** masalah dan dataset, syarat modul, cara pemakaian, kalimat yang bisa dieja, tahapan pembuatan, analisis model, grafik pelatihan, hasil, Grad-CAM, dan kesimpulan.

### Dataset

| Bagian | HP pemotret | Foto asli | Foto augmentasi | Jumlah |
|---|---|---|---|---|
| Train | 29 | 3.292 | 13.168 | 16.460 |
| Validation | 7 | 640 | Tidak ada | 640 |
| Test | 7 | 650 | Tidak ada | 650 |
| **Total** | **43** | **4.582** | **13.168** | **17.750** |

Dataset berisi 4.767 foto dalam **26 kelas**, satu kelas untuk setiap huruf A sampai Z. Setiap huruf punya 180 sampai 184 foto. Sebanyak 185 foto dilewati karena MediaPipe tidak menemukan tangan di dalamnya.

**Kenapa jumlahnya cukup?** Modul meminta 5.000 gambar, tetapi membolehkan minimal 3.000 kalau dataset yang lebih besar tidak ditemukan. Modul juga membolehkan augmentasi sampai 1:4. Karena itu setiap foto train dibuatkan 4 versi baru, dan jumlah gambar yang dipakai naik dari 4.582 menjadi 17.750.

- **Pembagian per HP.** Semua foto dari satu HP masuk ke satu bagian saja, supaya model diuji dengan tangan dan latar yang belum pernah dilihatnya.
- **Crop.** MediaPipe mencari sampai dua tangan. Gabungan areanya dibuat persegi, diberi margin 25%, lalu diperkecil ke 224 × 224.
- **Augmentasi 1:4, hanya untuk train.** Satu foto asli menghasilkan 4 foto baru dengan zoom, geser, rotasi sampai 15°, kecerahan, dan kontras yang acak. Validation dan test seluruhnya foto asli. Saat training, foto train juga diubah acak di setiap epoch tanpa menambah jumlah file. Flip horizontal tidak dipakai, karena menukar tangan kiri dan kanan bisa mengubah isyarat.

### Tahapan pembuatan

**1. Menyiapkan data**

```mermaid
flowchart LR
    A["<b>Dataset</b><br>4.767 foto"] --> B["<b>MediaPipe</b><br>memotong tangan<br>4.582 foto"]
    B --> C["<b>Bagi data</b><br>per HP pemotret"]
    C --> D["<b>Train</b><br>3.292 foto"] --> G["<b>Augmentasi 1:4</b><br>16.460 foto"]
    C --> E["<b>Validation</b><br>640 foto"] --> H["<b>Tetap foto asli</b><br>memilih epoch terbaik"]
    C --> F["<b>Test</b><br>650 foto"] --> I["<b>Tetap foto asli</b><br>untuk evaluasi"]
    style B fill:#7A6253,stroke:#7A6253,color:#fff
```

**2. Melatih model sampai online**

```mermaid
flowchart LR
    A["<b>Data train</b><br>16.460 foto"] --> B["<b>CNN custom</b><br>dari nol"] & C["<b>MobileNetV2</b><br>transfer learning"] & D["<b>EfficientNetB0</b><br>transfer learning"]
    B & C & D --> E["<b>Evaluasi</b><br>650 foto test"]
    E --> F["<b>Grad-CAM</b>"] --> G["<b>TensorFlow.js</b>"]
    G --> H["<b>Web</b><br>MediaPipe mencari<br>tangan di kamera"] --> I["<b>Deploy</b><br>Skalo.id"]
    style H fill:#7A6253,stroke:#7A6253,color:#fff
```

Kotak cokelat adalah langkah yang memakai MediaPipe: sekali saat menyiapkan foto, dan sekali lagi di web untuk mencari tangan di kamera.

Tahap 2 sampai 7 dikerjakan dua kali. Setelah versi pertama selesai, deteksi tangan diperbaiki sehingga foto dengan dua tangan terbaca naik dari 2.157 menjadi 2.757, lalu ketiga model dilatih ulang.

## 2. Installation Steps

Yang dibutuhkan: Python, Google Chrome, webcam, dan internet (untuk memuat TensorFlow.js dan MediaPipe).

### Menyalin proyek
1. **Ambil kodenya.** Pilih salah satu:
   - Dengan Git: `git clone https://github.com/Vulfixisme/IsyaraKu-Final-Exam.git`
   - Tanpa Git: di halaman repo, tekan **Code**, lalu **Download ZIP**, kemudian ekstrak. Nama foldernya menjadi `IsyaraKu-Final-Exam-main`.
   - Untuk punya salinan di akun GitHub sendiri: tekan **Fork**, lalu clone repo hasil fork.
2. **Jalankan webnya** seperti di bagian berikutnya. Ketiga model sudah ada di `web/model/`, jadi tidak perlu melatih ulang.
3. **Ganti isinya** kalau perlu:

   | Yang diganti | Berkas |
   |---|---|
   | Menu, harga, combo, dan potongan | `web/data/menu.json` |
   | Kalimat siap ucap, sapaan, kata pembuka, dan jawaban kasir | `web/js/kalimat.js` |
   | Warna | `web/css/style.css`, bagian `:root` |
   | Model | `web/model/`, petunjuknya di [web/model/README.md](web/model/README.md) |

4. **Pasang online.** Hubungkan repo ke layanan yang membaca `Dockerfile` (port 80), seperti Skalo.id, atau unggah isi folder `web/` ke hosting statis. Alamatnya harus HTTPS, karena browser hanya mengizinkan kamera di HTTPS atau `localhost`.
5. **Cantumkan sumbernya.** Sertakan berkas [LICENSE](LICENSE) dan sumber dataset (CC BY 4.0). Ganti nama, logo, dan menu Kafe Rumah Ibu, karena tidak termasuk lisensi MIT.

Dataset dan model Keras tidak ada di repo. Keduanya hanya dibutuhkan untuk melatih ulang.

### Menjalankan web
**Cara cepat**, tanpa memasang pustaka apa pun:
```bash
cd IsyaraKu-Final-Exam
python -m http.server 8000 --directory web
```

**Cara lengkap**, kalau juga mau memeriksa dataset atau melatih ulang model. Pakai Python 3.10 sampai 3.12. `pdm install` mengunduh TensorFlow, jadi butuh waktu:
```bash
cd IsyaraKu-Final-Exam
pip install pdm
pdm install
pdm run web
```

Buka `http://localhost:8000` di Chrome, pilih **Pesan** atau **Belajar**, tekan **Mulai kamera**, lalu izinkan kamera. Tombol **Balas dengan suara** juga meminta izin mikrofon.

### Cara pemakaian

**Cara memesan**

![Halaman Pesan setelah LEVI dieja. Hurufnya tampil di kamera, dan tombol Ya, tambah muncul di kanan](docs/screenshots/kasir.png)

Contoh: pelanggan baru selesai mengeja LEVI. Menu Levi muncul di kanan, tinggal tekan **Ya, tambah**.

1. **Nyalakan kamera.** Tekan **Mulai kamera**, lalu angkat tangan setinggi dada, di bawah dagu.
2. **Eja menu.** Tahan tiap huruf 1 detik, tanpa spasi. `LEVI` menjadi Levi, `ESKRIM` menjadi Es Krim. Untuk huruf dobel, turunkan tangan sebentar sebelum huruf kedua.
3. **Tambahkan ke pesanan.** Tekan **Ya, tambah** begitu nama menunya benar. Kalau menunya punya beberapa jenis, seperti Nasi Gila, pilih jenisnya di Pesanan.
4. **Pesan combo.** Eja `COMBO` atau `PAKET`, turunkan tangan, lalu angkat 1 sampai 4 jari sesuai nomor combonya.
5. **Pakai sapaan dan kata pembuka.** Menu dan combo boleh diawali `MAS`, `MBAK`, `KAK`, atau `HALO`, lalu `SAYA`, `AKU`, atau `KAMI`, lalu kata seperti `MAU`, `PENGEN`, `PESAN`, `BELI`, `NAMBAH`, atau `BOLEH MINTA`. `MASSAYAMAULEVI` menjadi "Mas, saya mau Levi". Kata-kata ini dicocokkan dari daftar di `web/js/kalimat.js`, bukan dipelajari model.
6. **Pakai kalimat siap ucap.** Eja awal kalimatnya, misalnya `SAYA`, sampai muncul "Saya mau pesan". Turunkan tangan 3 detik, lalu web mengucapkannya sendiri. Untuk kalimat lain, lanjut mengeja atau pilih dari daftar. Spasinya mengikuti kalimat itu, dan kalimat tidak masuk ke pesanan. Daftar kalimatnya ada di halaman **Tentang** dan di `web/js/kalimat.js`.
7. **Ucapkan kata lain.** Kata yang tidak ada di daftar juga diucapkan, misalnya nama orang. Eja `BUDI`, lalu turunkan tangan 1,5 detik. Tekan **Spasi** untuk menyambung kata berikutnya. Kata ini tidak masuk ke pesanan.
8. **Cek jumlah.** Setiap menu masuk dengan jumlah 1. Kasir menanyakan jumlahnya ke pelanggan, lalu mengubahnya dengan tombol **+** dan **−**.
9. **Kirim pesanan.** Tekan **Kirim pesanan**. Web mengucapkan isi pesanan dan menuliskannya di kamera.
10. **Baca balasan kasir.** Kasir membalas dengan suara, ketikan, atau jawaban cepat, juga dari layar kedua. Balasannya tampil di kamera dengan awalan "Kasir:".
11. **Beri potongan.** Pesanan yang memakai isyarat mendapat potongan 5% setelah kasir menyetujuinya.

**Berlatih di Belajar**

![Halaman Belajar setelah satu huruf ditirukan dengan tepat](docs/screenshots/belajar.png)

1. Pilih huruf di bawah kamera, lalu tekan **Mulai kamera**.
2. Tirukan foto contohnya dan tahan 1 detik.
3. Kalau muncul tulisan "Tepat", tekan **Huruf berikutnya**. Huruf yang sudah tepat diberi tanda centang.

**Mengganti model:** buka **Pengaturan kamera**, lalu pilih EfficientNetB0, MobileNetV2, atau CNN custom.

### Melatih ulang model
1. Unduh dataset dari tautan di atas. Ekstrak ke `data/raw/`, satu folder per huruf (`A` sampai `Z`).
2. Jalankan `pdm run kernel` sekali.
3. Buka `notebooks/isyaraku.ipynb`, pilih kernel **Python (isyaraku)**, lalu jalankan selnya dari atas.

### Perintah lain

| Perintah | Fungsi |
|---|---|
| `pdm run check` | Memeriksa isi dataset |
| `pdm run export` | Mengubah model Keras menjadi TensorFlow.js |
| `pdm run uji` | Membuka server uji webcam di `http://localhost:8001/uji.html` |

## 3. Model Description

Ketiga model menerima gambar 224 × 224 × 3 dan memilih satu dari 26 huruf. Normalisasi piksel ada di dalam model, jadi web cukup mengirim piksel 0 sampai 255.

| | CNN custom | MobileNetV2 | EfficientNetB0 |
|---|---|---|---|
| Cara belajar | Dari nol | Transfer learning ImageNet | Transfer learning ImageNet |
| Ekstraksi fitur | 5 blok Conv2D (32, 64, 128, 192, 256 filter) | MobileNetV2 tanpa lapisan atas | EfficientNetB0 tanpa lapisan atas |
| Klasifikasi | GAP, Dense 256, Dropout 0,5, softmax 26 | GAP, Dropout 0,3, softmax 26 | GAP, Dropout 0,3, softmax 26 |
| Parameter | 1.949.562 | 2.291.290 | 4.082.877 |
| Learning rate (Adam) | 1e-3 | 1e-3, lalu 1e-4 | 1e-3, lalu 1e-4 |
| Epoch maksimal | 120 | 15 + 30 | 15 + 30 |
| Peran | Pembanding, bisa dipilih di web | Pilihan ringan di web | Pilihan awal di web |

Setiap blok CNN berisi dua kali Conv2D, BatchNorm, dan ReLU, lalu MaxPool dan Dropout. MobileNetV2 dan EfficientNetB0 dilatih dua tahap: bagian klasifikasi lebih dulu, kemudian seluruh jaringan dengan learning rate kecil dan BatchNorm tetap beku. Semua model memakai batch 32, label smoothing 0,1, dan early stopping.

**Di web**, ketiga model bisa dipilih dan berjalan lewat TensorFlow.js. Web mencari tangan dengan MediaPipe, memotongnya seperti saat training, dan menutup wajah dengan warna abu-abu sebelum gambar dibaca model. Wajah juga tidak dibaca sebagai tangan.

## 4. Results and Analysis

### Grafik pelatihan
Garis biru adalah data train, garis oranye data validation. Awalan `p2` di judul grafik berarti percobaan kedua, yaitu model akhir.

**CNN custom**

![Accuracy dan loss CNN custom](reports/history_p2_cnn.png)

**MobileNetV2**

![Accuracy dan loss MobileNetV2](reports/history_p2_mobilenet.png)

**EfficientNetB0**

![Accuracy dan loss EfficientNetB0](reports/history_p2_efficientnet.png)

| | CNN custom | MobileNetV2 | EfficientNetB0 |
|---|---|---|---|
| Epoch yang dijalankan | 77 | 11 + 18 | 14 + 16 |
| Epoch terbaik | 62 | 7 + 12 | 10 + 10 |
| Waktu (GPU RTX 4050 Laptop) | 130 menit | 22 menit | 25 menit |
| Accuracy train di epoch terbaik | 98,9% | 99,9% | 99,9% |
| Accuracy validation di epoch terbaik | 88,3% | 95,3% | 95,6% |

Accuracy EfficientNetB0 menjadi 95,8% saat dihitung ulang setelah training, beda satu foto dari catatan training.

- **Fine-tuning paling berpengaruh.** Di garis putus-putus, seluruh jaringan mulai dilatih dan accuracy validation MobileNetV2 dan EfficientNetB0 langsung naik.
- **Ketiga model overfitting.** Garis train mendekati 100%, sedangkan garis validation berhenti lebih rendah. Jarak terbesar ada di CNN.
- **Loss validation mendatar di akhir,** tidak naik lagi, jadi early stopping menghentikan training sebelum model memburuk.

### Pengaruh augmentasi (640 foto validation)

| Model | Tanpa augmentasi | Augmentasi 1:4 | Kenaikan |
|---|---|---|---|
| CNN custom | 80,2% | 88,3% | 8,1 poin |
| MobileNetV2 | 92,0% | 95,3% | 3,3 poin |
| EfficientNetB0 | 92,0% | 95,8% | 3,8 poin |

CNN paling terbantu karena harus mempelajari semua fitur dari sekitar 127 foto per huruf. Dua model lain sudah membawa fitur dari ImageNet.

### Hasil akhir (650 foto test)

| | CNN custom | MobileNetV2 | EfficientNetB0 |
|---|---|---|---|
| Accuracy | 89,4% | 94,6% | **95,4%** |
| Precision (macro) | 90,0% | 94,8% | **95,5%** |
| Recall (macro) | 89,6% | 94,7% | **95,4%** |
| F1-score (macro) | 89,5% | 94,7% | **95,4%** |
| Loss | 0,473 | 0,323 | **0,285** |
| Foto yang salah | 69 | 35 | **30** |
| Inferensi per gambar (CPU) | **16 ms** | 18 ms | 37 ms |
| Ukuran model di web | **7,4 MB** | 8,7 MB | 15,6 MB |
| FPS di browser | **14 sampai 16** | 13 sampai 15 | 12 sampai 14 |

EfficientNetB0 paling akurat, jadi web memakainya sejak awal. MobileNetV2 hanya terpaut 5 foto dan ukuran unduhannya sekitar setengahnya. FPS diukur di satu laptop dengan kamera tiruan 640 × 480.

Ketiga model masih overfitting. Semuanya benar 100% di foto train asli, sedangkan di test turun 10,6 poin (CNN), 5,4 poin (MobileNetV2), dan 4,6 poin (EfficientNetB0).

### Analisis ketiga model

| | CNN custom | MobileNetV2 | EfficientNetB0 |
|---|---|---|---|
| Foto yang salah | 69 dari 650 | 35 dari 650 | **30 dari 650** |
| Huruf yang tidak pernah salah | 4 | **11** | 8 |
| F1 terendah | Y (0,75), N (0,78), L (0,81) | N (0,82), M (0,86), Y (0,86) | D (0,89), A (0,91), P (0,92) |
| Kesalahan terbanyak | M dan N tertukar 8 kali, R terbaca L 4 kali | N terbaca M 6 kali | Paling banyak 2 kali per pasangan huruf |
| Salah di huruf dua tangan, keduanya terdeteksi | 8,3% | 5,2% | **4,6%** |
| Salah di huruf dua tangan, hanya satu terdeteksi | 23,9% | 15,5% | **9,9%** |

Kalau tangan kedua tidak terdeteksi, sebagian isyarat terpotong dari gambar. Kesalahan ketiga model naik lebih dari dua kali lipat, jadi deteksi tangan ikut menentukan hasilnya.

**CNN custom**

![Confusion matrix CNN custom pada 650 foto test](reports/cm_cnn.png)

- Kesalahannya menyebar ke 22 huruf. Y paling sulit: 9 dari 27 foto salah, dan tebakannya terbagi ke enam huruf lain.
- CNN terlalu sering menebak L. Delapan foto R, Y, dan U terbaca L.

**MobileNetV2**

![Confusion matrix MobileNetV2 pada 650 foto test](reports/cm_mobilenet.png)

- Sebelas huruf tidak pernah salah, paling banyak di antara ketiga model.
- Titik lemahnya N. Enam dari 26 foto N terbaca M.

**EfficientNetB0**

![Confusion matrix EfficientNetB0 pada 650 foto test](reports/cm_efficientnet.png)

- Kesalahannya paling merata. Tidak ada pasangan huruf yang tertukar lebih dari dua kali.
- M dan N paling jarang tertukar: 4 kali, sedangkan di CNN dan MobileNetV2 masing-masing 8 kali.

### Akurasi per huruf (650 foto test)
Angkanya adalah jumlah foto yang ditebak benar, lalu persentasenya dari semua foto test huruf itu (sama dengan recall). Angka tebal berarti di bawah 80%. Kolom terakhir berisi tebakan yang salah dari ketiga model, dengan jumlahnya kalau lebih dari sekali.

| Huruf | Foto test | CNN custom | MobileNetV2 | EfficientNetB0 | Salah terbaca sebagai |
|---|---|---|---|---|---|
| A | 22 | 19 (86%) | 20 (91%) | 20 (91%) | D (4), C, L, Z |
| B | 26 | 23 (88%) | 24 (92%) | 25 (96%) | E (3), F, S, Z |
| C | 24 | 24 (100%) | 24 (100%) | 24 (100%) | Tidak ada |
| D | 22 | 21 (95%) | 19 (86%) | 20 (91%) | P (4), A (2) |
| E | 24 | 21 (88%) | 24 (100%) | 23 (96%) | C (2), B, Z |
| F | 23 | 21 (91%) | 23 (100%) | 22 (96%) | T (3) |
| G | 27 | 25 (93%) | 26 (96%) | 27 (100%) | J, S, Z |
| H | 23 | 22 (96%) | 21 (91%) | 21 (91%) | F (2), A, B, P |
| I | 26 | 22 (85%) | 26 (100%) | 26 (100%) | J (2), G, Z |
| J | 25 | 24 (96%) | 24 (96%) | 24 (96%) | G, I, R |
| K | 25 | 25 (100%) | 25 (100%) | 25 (100%) | Tidak ada |
| L | 26 | 23 (88%) | 24 (92%) | 25 (96%) | Y (4), U, Z |
| M | 26 | 21 (81%) | 24 (92%) | 24 (92%) | N (8), I |
| N | 26 | **20 (77%)** | **20 (77%)** | 24 (92%) | M (12), E, Z |
| O | 27 | 26 (96%) | 26 (96%) | 26 (96%) | E (2), N |
| P | 25 | 20 (80%) | 23 (92%) | 22 (88%) | D (5), T (2), C, F, Z |
| Q | 26 | 23 (88%) | 25 (96%) | 26 (100%) | B, O, P, S |
| R | 27 | **21 (78%)** | 24 (89%) | 25 (93%) | L (5), O (4), U, Z |
| S | 27 | 24 (89%) | 25 (93%) | 24 (89%) | C (5), K, Q, R |
| T | 24 | 24 (100%) | 24 (100%) | 24 (100%) | Tidak ada |
| U | 26 | 22 (85%) | 26 (100%) | 25 (96%) | I (2), K, L, V |
| V | 24 | 23 (96%) | 24 (100%) | 23 (96%) | U, Y |
| W | 22 | 21 (95%) | 22 (100%) | 22 (100%) | H |
| X | 24 | 24 (100%) | 24 (100%) | 23 (96%) | Y |
| Y | 27 | **18 (67%)** | 22 (81%) | 24 (89%) | L (4), K (3), V (3), dan 6 huruf lain |
| Z | 26 | 24 (92%) | 26 (100%) | 26 (100%) | B, J |

- **Cara membaca:** dari 26 foto N, CNN dan MobileNetV2 masing-masing benar 20, dan EfficientNetB0 benar 24. Tebakan yang salah paling sering M, 12 kali.
- **Selalu benar di ketiga model:** C, K, dan T.
- **Terendah di tiap model:** Y di CNN (67%), N di MobileNetV2 (77%), dan P di EfficientNetB0 (88%).
- **Bedanya dengan F1:** akurasi per huruf hanya melihat foto huruf itu sendiri. F1 juga turun kalau huruf lain terbaca sebagai huruf itu. Contohnya C, yang selalu benar, tetapi S kadang ikut terbaca C.

**R dan huruf yang mirip dengannya** (jumlah dari ketiga model)

| R | L | O |
|---|---|---|
| <img src="web/assets/huruf/R.jpg" alt="Isyarat huruf R: telunjuk melengkung di atas jempol" width="180"> | <img src="web/assets/huruf/L.jpg" alt="Isyarat huruf L: telunjuk tegak, jempol ke samping" width="180"> | <img src="web/assets/huruf/O.jpg" alt="Isyarat huruf O: telunjuk dan jempol membentuk lingkaran" width="180"> |
| Paling sulit dibaca di webcam | 5 foto R terbaca L | 4 foto R terbaca O |

### Huruf yang sering tertukar

| Huruf asli | Terbaca | CNN | MobileNetV2 | EfficientNetB0 | Dugaan penyebab |
|---|---|---|---|---|---|
| N | M | 4 | 6 | 2 | Bedanya hanya dua atau tiga jari yang menempel di telapak |
| M | N | 4 | 2 | 2 | Sama seperti baris di atas |
| R | L | 4 | 0 | 1 | Hampir hanya terjadi di CNN |
| S | C | 2 | 1 | 2 | Tangan kedua tidak terdeteksi, sisanya mirip C |
| P | D | 2 | 1 | 2 | Sama-sama satu jari tegak yang bertemu tangan melengkung |

| N | M |
|---|---|
| <img src="web/assets/huruf/N.jpg" alt="Isyarat huruf N: dua jari menempel di telapak tangan" width="180"> | <img src="web/assets/huruf/M.jpg" alt="Isyarat huruf M: tiga jari menempel di telapak tangan" width="180"> |
| Dua jari di telapak. 12 foto N terbaca M | Tiga jari di telapak. 8 foto M terbaca N |

- **Huruf termudah:** X dan W, dengan rata-rata F1 ketiga model 0,99.
- **Huruf tersulit:** N (0,84), Y (0,85), dan M (0,87).

### Grad-CAM
Grad-CAM mewarnai area yang paling memengaruhi tebakan. Merah berarti paling berpengaruh. Setiap gambar berisi dua tebakan benar dan dua tebakan salah.

**CNN custom**

![Grad-CAM CNN custom, dua tebakan benar dan dua tebakan salah](reports/gradcam_cnn.png)

- **N terbaca M (66%):** CNN melihat dua jari yang menempel di telapak, tetapi salah membaca jumlahnya.
- **Z terbaca J (20%):** area merah jatuh di ujung jari dan tanaman di belakangnya, jadi latar yang ramai kemungkinan ikut mengganggu.

**MobileNetV2**

![Grad-CAM MobileNetV2, dua tebakan benar dan dua tebakan salah](reports/gradcam_mobilenet.png)

- **M terbaca N (87%) dan N terbaca M (83%):** area merah sudah tepat di jari yang menempel. Jumlah jarinya salah dibaca ke dua arah.

**EfficientNetB0**

![Grad-CAM EfficientNetB0, dua tebakan benar dan dua tebakan salah](reports/gradcam_efficientnet.png)

- **M terbaca N (84%):** polanya sama dengan dua model lain.
- **Y terbaca L (57%):** jari tangan kedua yang menyilang hampir tidak diperhatikan. Tanpa jari itu, bentuknya memang mirip L.

**Yang sama di ketiga model**
- Pada tebakan yang benar, model melihat tangan, bukan latar. Pada C dan U, ruang di dalam lengkungan tangan ikut menyala.
- M dan N tertukar walaupun model melihat tempat yang benar.
- Yakin belum tentu benar. Tebakan M dan N yang salah tadi punya keyakinan 66% sampai 87%. Persentase di web adalah tingkat keyakinan model. Tebakan yang benar biasanya berhenti di sekitar 90%, karena training memakai label smoothing 0,1 yang menargetkan 90%, bukan 100%.

### Uji webcam: sebelum dan sesudah wajah ditutup
Foto training tidak berisi wajah. Di webcam, wajah pengguna sering masuk ke crop dan mengacaukan tebakan. Setelah penyebab ini ditemukan, web menutup wajah dengan warna abu-abu dan tidak membacanya sebagai tangan.

| Uji langsung | Sebelum (84 percobaan) | Sesudah (29 percobaan) |
|---|---|---|
| EfficientNetB0 benar | 44 (52%) | 29 (100%) |
| MobileNetV2 benar | 48 (57%) | 26 (90%) |
| CNN custom benar | 42 (50%) | 27 (93%) |
| Huruf benar tampil di layar | 28 (33%) | 27 (93%) |

Setiap percobaan mengambil tiga gambar dan dihitung benar kalau minimal dua terbaca benar. Ketiga model membaca gambar yang sama, dan huruf di layar berasal dari EfficientNetB0. CNN dipasang di web setelah uji ini, jadi angkanya dihitung dari gambar yang tersimpan. Huruf hanya tampil kalau keyakinannya minimal 50%.

Uji kedua lebih pendek dan posisi tangannya lebih teratur, jadi kenaikannya tidak semuanya berasal dari penutup wajah. Untuk memisahkannya, 84 foto uji pertama diputar ulang di web sebagai simulasi kamera:

| Foto yang sama, 84 huruf | Wajah terlihat | Wajah ditutup |
|---|---|---|
| EfficientNetB0 benar | 45 (54%) | 76 (90%) |
| MobileNetV2 benar | 54 (64%) | 75 (89%) |
| CNN custom benar | 40 (48%) | 73 (87%) |

Hasil per foto ada di [reports/simulasi_webcam.csv](reports/simulasi_webcam.csv).

Yang belum teratasi: EfficientNetB0 menebak R dan Y dengan benar, tetapi keyakinannya di bawah 50%, jadi hurufnya tidak tampil. MobileNetV2 masih salah membaca J, X, dan Y, sedangkan CNN salah membaca I dan R.

Uji ketiga memakai ketiga model sekaligus pada 25 percobaan. EfficientNetB0 benar 25, MobileNetV2 23, dan CNN 22. Kalau hanya dihitung yang keyakinannya minimal 50%, hasilnya 22, 21, dan 19. R masih paling sulit di ketiga model.

### Kesimpulan

**Dari setiap analisis**

| Analisis | Kesimpulan |
|---|---|
| Grafik pelatihan | Fine-tuning paling menaikkan accuracy. Ketiga model overfitting, paling besar di CNN |
| Augmentasi | Accuracy validation naik di ketiga model, 3,3 sampai 8,1 poin. CNN paling terbantu |
| Hasil test | Transfer learning mengalahkan CNN dari nol. EfficientNetB0 terbaik dengan accuracy 95,4% |
| Huruf yang tertukar | M dan N paling sering tertukar, karena bedanya hanya satu jari |
| Deteksi tangan | Kesalahan naik lebih dari dua kali lipat kalau tangan kedua tidak terdeteksi |
| Grad-CAM | Ketiga model melihat tangan. M dan N salah karena jumlah jarinya, bukan karena model melihat tempat yang salah |
| Uji webcam | Wajah mengacaukan tebakan. Setelah wajah ditutup, tebakan benar naik dari 48–64% menjadi 87–90% pada foto yang sama |

**Untuk setiap model**

| | CNN custom | MobileNetV2 | EfficientNetB0 |
|---|---|---|---|
| Kelebihan | Paling kecil dan paling cepat | Hanya 5 foto di bawah yang terbaik, dengan unduhan sekitar setengahnya | Paling akurat, dan overfitting-nya paling kecil |
| Kekurangan | Paling banyak salah, dan overfitting-nya paling besar | Paling sering membaca N sebagai M | Paling besar dan paling lambat |
| Kesimpulan | Cocok sebagai pembanding | Cocok untuk perangkat atau internet yang lambat | Dipakai sebagai pilihan awal di web |

**Kesimpulan akhir:** EfficientNetB0 menjadi model utama IsyaraKu. Model ini paling akurat pada foto test (95,4%) dan benar di semua 25 percobaan uji webcam terakhir. Yang masih perlu diperbaiki adalah M dan N yang tertukar, serta R yang keyakinannya rendah di webcam.

## 5. Live Demo Link

**https://isyaraku.cgk.apps.skalo.cloud**

**Coba webnya yuk!** Scan kode ini dengan kamera HP, dan halaman Pesan langsung terbuka.

<img src="docs/screenshots/qr-web.png" alt="Kode QR ke halaman Pesan IsyaraKu" width="220">

| Halaman | Link |
|---|---|
| Beranda | https://isyaraku.cgk.apps.skalo.cloud |
| Pesan | https://isyaraku.cgk.apps.skalo.cloud/kasir.html |
| Belajar | https://isyaraku.cgk.apps.skalo.cloud/belajar.html |
| Tentang | https://isyaraku.cgk.apps.skalo.cloud/tentang.html |

Pakai Google Chrome, izinkan kamera, dan pastikan tangan terlihat utuh di gambar. Saat **Mulai kamera** ditekan pertama kali, browser mengunduh model sekitar 16 MB, jadi tunggu 20 sampai 30 detik.

## Catatan

### Supaya isyarat mudah terbaca
- Nyalakan lampu di depan, bukan di belakang.
- Pegang tangan di depan dada. Jari yang berada di depan wajah bisa ikut tertutup penutup wajah.
- Untuk memilih combo, eja COMBO. Kata PAKET juga bisa, tetapi memuat huruf K yang lebih sulit terbaca.
- Tahan isyarat sampai lingkaran di sekitar huruf penuh.

### Tentang web
- Gambar kamera diproses di browser dan tidak dikirim ke server.
- Balasan suara kasir diproses layanan Google lewat Chrome, jadi butuh internet.
- Suara Indonesia bergantung pada suara yang tersedia di Chrome dan Windows.
- Harga menu hanya contoh.

### Keterbatasan web
- **Jumlah porsi belum bisa diisyaratkan.** Setiap menu masuk dengan jumlah 1, lalu kasir mengubahnya dengan tombol **+** dan **−**.
- **Web baru mengenal huruf, belum isyarat kata.** Percakapan BISINDO memakai isyarat kata, jadi mengeja lebih lambat.
- **Satu huruf yang salah membuat menu tidak ditemukan.** Pelanggan perlu menekan **Hapus**, lalu mengulang huruf itu. Kalau tangan diturunkan, web mengucapkan ejaan yang salah itu.
- **Huruf yang sama berurutan perlu jeda.** Contohnya S di MAS SAYA dan T di LATTE. Turunkan tangan sekitar 1 detik, lalu tunjukkan huruf itu lagi. Tanpa jeda, web hanya mencatat satu huruf. Kalau tangan turun lebih lama, web mengucapkan "Mas" dulu, tetapi ejaannya tetap bisa dilanjutkan.
- **Belum semua sapaan dan kata pembuka dikenali.** PAK dan BU sama dengan awal PAKET dan BUNGKUS, jadi mudah tertukar. PERMISI dan ORDER memuat huruf R, yang paling sulit dibaca. Sapaan di luar daftar membuat menu tidak ditemukan.
- **Kata yang sama dengan awal menu atau kalimat bisa tertukar.** `MASAK` ditebak sebagai "Mas, aku mau pesan", dan `APA` belum diucapkan.
- **Layar masih perlu disentuh** untuk menambah menu, memilih jenisnya, dan mengirim pesanan.
- **Angka hanya terbaca setelah `COMBO` atau `PAKET`, dari 1 sampai 4.** Huruf I juga mengangkat satu jari dan V dua jari. Karena itu web baru menghitung jari setelah salah satu kata itu dieja.
- **Layar kasir harus dibuka di browser yang sama.** Belum bisa di HP atau komputer lain.
- **Pesanan tidak disimpan.** Datanya hilang setelah **Pesanan baru** ditekan atau halaman ditutup. Web belum terhubung ke pembayaran.

### Keterbatasan penelitian
- **Beberapa huruf masih sulit dibaca lewat webcam.** Angka R, I, J, G, dan X berasal dari [84 foto webcam](reports/simulasi_webcam.csv) yang wajahnya ditutup, 3 foto per huruf.
  - **R paling sulit.** EfficientNetB0 dan MobileNetV2 salah di ketiga fotonya, CNN benar satu. Hasilnya terbaca G, Q, atau I. Di dataset, telunjuk R ada yang lurus dan ada yang melengkung.
  - **I dan J mirip.** Keduanya hanya mengangkat kelingking. Bedanya arah: I tegak, J mendatar atau miring ke bawah. Setiap model salah di satu foto J, yang terbaca I atau U. CNN juga membaca dua foto I sebagai U.
  - **G dan X belum stabil.** G kadang terbaca Q, I, atau J. X kadang terbaca K, G, atau C.
  - **M dan N paling sering tertukar** di foto test, karena bedanya hanya satu jari yang menempel di telapak.
- **Prediksi kurang yakin kalau wajah ikut masuk gambar.** Foto training tidak berisi wajah, jadi model tidak pernah mempelajarinya. Karena itu web menutup wajah dengan warna abu-abu sebelum gambar dibaca. Pada 84 foto webcam yang sama, keyakinan rata-rata EfficientNetB0 naik dari 45% menjadi 79%. Modelnya sendiri tetap belum mengenal wajah, dan jari yang berada di depan wajah bisa ikut tertutup. Cara memperbaikinya: melatih ulang model dengan foto yang memuat wajah.
- **Satu huruf butuh sekitar 2 sampai 3 detik.** Isyarat ditahan 1 detik supaya tidak salah baca, sisanya untuk mengganti bentuk tangan. Menu empat huruf seperti LEVI butuh sekitar 8 sampai 12 detik, dan MAS SAYA MAU LEVI (14 huruf) sekitar 30 sampai 40 detik.
- **Uji webcam baru melibatkan satu orang**, di satu tempat, dengan cahaya biasa. Web belum dicoba oleh pelanggan Tuli.
- **Bentuk isyarat BISINDO bisa berbeda antar daerah.** Model hanya belajar dari bentuk huruf di dataset ini.
- **Model lebih sering salah pada gambar yang buram atau berbintik**, misalnya di ruangan gelap.
- **Satu HP dianggap satu orang**, karena dataset tidak mencatat identitas pemotret. Samsung A21S (validation) dan A23 (test) kemungkinan milik orang yang sama.
- **Model hanya membaca isyarat diam.** J dan Z yang memakai gerakan dikenali dari satu posisi saja.

## Referensi
1. Sanjaya, S. A. (2024). *BISINDO Indonesian Sign Language: Alphabet Image Data* (V1) [Dataset]. Mendeley Data. https://doi.org/10.17632/ywnjpbcz8m.1
2. Sandler, M., Howard, A., Zhu, M., Zhmoginov, A., & Chen, L.-C. (2018). *MobileNetV2: Inverted Residuals and Linear Bottlenecks.* CVPR.
3. Tan, M., & Le, Q. V. (2019). *EfficientNet: Rethinking Model Scaling for Convolutional Neural Networks.* ICML.
4. Selvaraju, R. R., dkk. (2017). *Grad-CAM: Visual Explanations from Deep Networks via Gradient-based Localization.* ICCV.
5. Zhang, F., dkk. (2020). *MediaPipe Hands: On-device Real-time Hand Tracking.* arXiv:2006.10214.
6. Bazarevsky, V., dkk. (2019). *BlazeFace: Sub-millisecond Neural Face Detection on Mobile GPUs.* arXiv:1907.05047.
7. [TensorFlow.js](https://www.tensorflow.org/js) dan [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API).

## Lisensi

| Bagian | Lisensi |
|---|---|
| Kode | [MIT](LICENSE), © 2026 Hafizh Al Bukhori |
| Dataset dan foto tangan | Samuel Ady Sanjaya, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Foto dipotong di sekitar tangan dan diubah ukurannya |
| Font Atkinson Hyperlegible dan Quicksand | [SIL Open Font License 1.1](web/assets/font/OFL.txt) |
| TensorFlow.js dan MediaPipe (termasuk detektor wajah) | Apache License 2.0 |

Nama, logo, dan menu Kafe Rumah Ibu dipakai sebagai contoh kasus dan tidak termasuk lisensi MIT.
