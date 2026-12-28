/**
 * Kontrol balasan kasir: mikrofon, jawaban cepat, dan kolom ketik.
 * Dipakai di kasir.html (satu layar) dan layar-kasir.html (layar kedua).
 */
import { CASHIER_REPLIES } from "./kalimat.js";
import { createMicrophone } from "./suara.js";

export function createReplyControls(root, onReply) {
  root.innerHTML = `
    <div class="mic-row">
      <button type="button" class="btn" data-mic aria-pressed="false">Balas dengan suara</button>
      <form data-form>
        <input type="text" placeholder="Ketik balasan" aria-label="Balasan kasir" autocomplete="off">
        <button class="btn">Kirim balasan</button>
      </form>
    </div>
    <div class="quick-replies" data-quick></div>
    <p data-info role="status"></p>`;
  const micButton = root.querySelector("[data-mic]");
  const info = root.querySelector("[data-info]");
  const input = root.querySelector("input");

  const microphone = createMicrophone({
    onText: onReply,
    onState(active, message) {
      micButton.textContent = active ? "Berhenti mendengar" : "Balas dengan suara";
      micButton.setAttribute("aria-pressed", active);
      info.textContent = active ? "Mendengarkan. Suara kasir diproses oleh Google." : message;
    },
  });
  if (microphone) {
    micButton.addEventListener("click", microphone.toggle);
  } else {
    micButton.hidden = true;
    info.textContent = "Browser ini tidak bisa mengubah suara menjadi teks. Pakai Chrome, atau ketik balasannya.";
  }

  root.querySelector("[data-form]").addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (text) onReply(text, true);
    input.value = "";
  });
  for (const text of CASHIER_REPLIES) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn";
    button.textContent = text;
    button.addEventListener("click", () => onReply(text, true));
    root.querySelector("[data-quick]").append(button);
  }
  return { pause: (value) => microphone?.pause(value) };
}
