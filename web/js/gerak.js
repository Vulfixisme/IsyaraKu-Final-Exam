/** Gerakan singkat saat sesuatu muncul. Hanya transform dan opacity, jadi browser tidak menghitung ulang susunan halaman. */
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

/** Geser elemen dari jarak x, y (piksel) ke tempatnya sambil muncul. Tidak bergerak kalau pengguna memilih reduced motion. */
export function slideIn(element, { x = 0, y = 0, delay = 0 }) {
  if (reduced.matches) return;
  element.animate(
    [{ opacity: 0, transform: `translate(${x}px, ${y}px)` }, { opacity: 1, transform: "none" }],
    { duration: 200, delay, easing: "ease-out", fill: "backwards" }, // backwards = tetap tersembunyi selama menunggu delay
  );
}
