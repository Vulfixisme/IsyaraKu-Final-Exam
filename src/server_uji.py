"""
Server lokal untuk uji webcam. Jalankan: pdm run uji, lalu buka http://localhost:8001/uji.html

Isinya sama dengan pdm run web, ditambah satu kemampuan: menyimpan gambar dan hasil.csv dari
halaman uji ke data/uji_webcam_2/. Server hanya bisa dibuka dari laptop ini (127.0.0.1).
"""
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from config import ROOT

PORT = 8001
OUTPUT_DIR = ROOT / "data" / "uji_webcam_2"  # uji pertama, sebelum wajah ditutup, ada di data/uji_webcam
CSV_PATH = OUTPUT_DIR / "hasil.csv"
IMAGE_NAME = re.compile(r"\d{8}_\d{6}_[A-Z]_(awal|tengah|akhir|kamera)\.png")
MAX_BYTES = 10_000_000
LOCKED = "hasil.csv sedang dibuka di Excel. Tutup Excel, lalu muat ulang halaman ini."
ORIGINS = {f"http://localhost:{PORT}", f"http://127.0.0.1:{PORT}"}


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")  # browser selalu memuat kode terbaru
        super().end_headers()

    def reply(self, status, text):
        body = text.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/uji/hasil.csv":  # dibaca web untuk menghitung percobaan yang sudah ada
            try:
                with open(CSV_PATH, "a+", encoding="utf-8") as file:  # a+ juga mengetes apakah file bisa ditulisi
                    file.seek(0)
                    self.reply(200, file.read())
            except OSError:
                self.reply(500, LOCKED)
        else:
            super().do_GET()

    def do_POST(self):
        """Simpan satu gambar, atau tambahkan baris ke hasil.csv. Nama file lain dan situs lain ditolak."""
        name = self.path.removeprefix("/uji/")
        size = int(self.headers.get("Content-Length", 0))
        if self.headers.get("Origin") not in ORIGINS or not 0 < size <= MAX_BYTES:
            return self.reply(403, "Ditolak")
        body = self.rfile.read(size)
        try:
            if name == "hasil.csv":
                with open(CSV_PATH, "ab") as file:
                    file.write(body)
            elif IMAGE_NAME.fullmatch(name):
                (OUTPUT_DIR / name).write_bytes(body)
            else:
                return self.reply(400, "Nama file tidak dikenal")
        except PermissionError:
            return self.reply(500, LOCKED)
        except OSError as error:  # misalnya disk penuh
            return self.reply(500, f"{name} tidak bisa ditulis: {error.strerror}")
        self.reply(200, "Tersimpan")


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    handler = partial(Handler, directory=str(ROOT / "web"))
    print(f"Buka http://localhost:{PORT}/uji.html (Ctrl+C untuk berhenti)")
    print(f"Hasil uji disimpan di {OUTPUT_DIR}")
    ThreadingHTTPServer(("127.0.0.1", PORT), handler).serve_forever()


if __name__ == "__main__":
    main()
