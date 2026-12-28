/** Teks menjadi suara (speechSynthesis) dan suara menjadi teks (SpeechRecognition). */

let onSpeaking = () => {};

/** Panggil callback(true) saat laptop mulai bicara dan callback(false) saat selesai. */
export function listenSpeaking(callback) {
  onSpeaking = callback;
}

function indonesianVoice() {
  return speechSynthesis.getVoices().find((voice) => voice.lang.replace("_", "-").startsWith("id"));
}

/** Tunggu daftar suara dari browser, lalu cek apakah ada suara bahasa Indonesia. */
export function hasIndonesianVoice() {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) resolve(false);
    else if (speechSynthesis.getVoices().length) resolve(Boolean(indonesianVoice()));
    else {
      speechSynthesis.addEventListener("voiceschanged", () => resolve(Boolean(indonesianVoice())), { once: true });
      setTimeout(() => resolve(Boolean(indonesianVoice())), 3000);
    }
  });
}

export function speak(text) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "id-ID";
  utterance.voice = indonesianVoice() ?? null;
  utterance.onstart = () => onSpeaking(true);
  utterance.onend = utterance.onerror = () => onSpeaking(false);
  speechSynthesis.speak(utterance);
}

/**
 * Mikrofon kasir. Mendengar terus sampai dimatikan.
 * pause(true) dipakai saat laptop mengucapkan pesanan, supaya suaranya tidak terbaca sebagai balasan.
 * Kembalikan null kalau browser tidak mendukung.
 */
export function createMicrophone({ onText, onState }) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) return null;
  const recognition = new Recognition();
  recognition.lang = "id-ID";
  recognition.interimResults = true;
  let wanted = false, paused = false, running = false;

  function sync() {
    if (wanted && !paused && !running) {
      running = true;
      recognition.start();
    } else if ((!wanted || paused) && running) {
      recognition.abort();
    }
  }
  recognition.onresult = (event) => {
    if (paused) return;
    const result = event.results[event.results.length - 1];
    onText(result[0].transcript, result.isFinal);
  };
  recognition.onerror = (event) => {
    if (event.error === "no-speech" || event.error === "aborted") return;
    wanted = false;
    onState(false, event.error === "not-allowed" ? "Izin mikrofon ditolak. Ketik balasannya."
      : "Suara tidak bisa dibaca. Cek internet, atau ketik balasannya.");
  };
  // Chrome berhenti mendengar setelah satu kalimat, jadi dinyalakan lagi.
  recognition.onend = () => {
    running = false;
    setTimeout(sync, 200);
  };
  return {
    toggle() {
      wanted = !wanted;
      onState(wanted, "");
      sync();
    },
    pause(value) {
      paused = value;
      sync();
    },
  };
}
