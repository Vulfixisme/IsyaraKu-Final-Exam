/**
 * Halaman Tentang: grafik pelatihan tiga model.
 * Datanya catatan training asli, data/pelatihan/*.csv (salinan reports/log_p2_*.csv). Satu baris = satu epoch.
 */
const MODELS = [
  { name: "CNN custom", files: ["cnn"] },
  { name: "MobileNetV2", files: ["mobilenet_tahap1", "mobilenet"] }, // tahap 1: bagian klasifikasi, tahap 2: fine-tuning
  { name: "EfficientNetB0", files: ["efficientnet_tahap1", "efficientnet"] },
];
const percent = (value) => `${(value * 100).toFixed(1).replace(".", ",")}%`;
const METRICS = {
  accuracy: { max: 1, ticks: [0, 0.5, 1], tickText: (value) => `${value * 100}%`, text: percent },
  loss: { max: 3.5, ticks: [0, 1, 2, 3], tickText: String, text: (value) => value.toFixed(2).replace(".", ",") },
};
const WIDTH = 360, HEIGHT = 230;                      // ukuran gambar, diperbesar CSS sesuai lebar kolom
const LEFT = 46, RIGHT = 350, TOP = 10, BOTTOM = 200; // batas bidang grafik di dalamnya

/** Baca satu CSV menjadi daftar { accuracy, val_accuracy, loss, val_loss }. */
async function loadLog(file) {
  const response = await fetch(`data/pelatihan/${file}.csv`);
  if (!response.ok) throw new Error(`${file}.csv tidak ditemukan`);
  const [header, ...rows] = (await response.text()).trim().split(/\r?\n/).map((line) => line.split(","));
  return rows.map((row) => Object.fromEntries(header.map((name, i) => [name, Number(row[i])])));
}

/** Satu grafik. draw(metric) dipanggil lagi saat Accuracy atau Loss dipilih. */
function createChart({ name, stages }) {
  const epochs = stages.flat();
  const tuneAt = stages.length > 1 ? stages[0].length : null; // epoch terakhir sebelum fine-tuning
  const best = epochs.reduce((top, epoch, i) => (epoch.val_accuracy > epochs[top].val_accuracy ? i : top), 0);
  const x = (i) => LEFT + (i / (epochs.length - 1)) * (RIGHT - LEFT);
  const figure = document.createElement("figure");
  figure.innerHTML = `<h3>${name}</h3><p></p><svg viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img"></svg>`;
  const [, note, svg] = figure.children;
  let metric;

  /** Garis tegak, dua titik, dan angkanya di epoch ke-i. */
  function point(i) {
    const { text, max } = METRICS[metric];
    const y = (value) => BOTTOM - (value / max) * (BOTTOM - TOP);
    const train = epochs[i][metric], val = epochs[i][`val_${metric}`];
    svg.querySelector(".cursor").setAttribute("transform", `translate(${x(i)} 0)`);
    svg.querySelector("circle.train").setAttribute("cy", y(train));
    svg.querySelector("circle.val").setAttribute("cy", y(val));
    note.textContent = `Epoch ${i + 1}${i === best ? " (terbaik)" : ""}\ntrain ${text(train)}, validation ${text(val)}`;
  }

  function draw(newMetric) {
    metric = newMetric;
    const { max, ticks, tickText, text } = METRICS[metric];
    const y = (value) => BOTTOM - (value / max) * (BOTTOM - TOP);
    const line = (key) => epochs.map((epoch, i) => `${x(i).toFixed(1)},${y(epoch[key]).toFixed(1)}`).join(" ");
    svg.innerHTML = `
      ${ticks.map((tick) => `<line x1="${LEFT}" x2="${RIGHT}" y1="${y(tick)}" y2="${y(tick)}"/>
        <text x="${LEFT - 8}" y="${y(tick) + 5}" text-anchor="end">${tickText(tick)}</text>`).join("")}
      <text x="${LEFT}" y="${HEIGHT - 8}">epoch 1</text>
      <text x="${RIGHT}" y="${HEIGHT - 8}" text-anchor="end">${epochs.length}</text>
      ${tuneAt ? `<line class="tune" x1="${x(tuneAt - 0.5)}" x2="${x(tuneAt - 0.5)}" y1="${TOP}" y2="${BOTTOM}"/>` : ""}
      <polyline class="train" points="${line(metric)}"/>
      <polyline class="val" points="${line(`val_${metric}`)}"/>
      <g class="cursor"><line class="cursor-line" y1="${TOP}" y2="${BOTTOM}"/><circle class="train" r="5"/><circle class="val" r="5"/></g>`;
    const last = epochs.at(-1);
    svg.setAttribute("aria-label", `Grafik ${metric} ${name}, ${epochs.length} epoch. `
      + `Terakhir: train ${text(last[metric])}, validation ${text(last[`val_${metric}`])}.`);
    point(best);
  }

  svg.addEventListener("pointermove", (event) => {
    const box = svg.getBoundingClientRect();
    const position = ((event.clientX - box.left) / box.width) * WIDTH;
    const i = Math.round(((position - LEFT) / (RIGHT - LEFT)) * (epochs.length - 1));
    point(Math.min(Math.max(i, 0), epochs.length - 1));
  });
  svg.addEventListener("pointerleave", () => point(best));
  return { figure, draw };
}

const box = document.getElementById("charts");
try {
  const models = await Promise.all(MODELS.map(async ({ name, files }) => ({ name, stages: await Promise.all(files.map(loadLog)) })));
  const charts = models.map(createChart);
  const buttons = document.querySelectorAll("[data-metric]");
  const show = (metric) => {
    charts.forEach((chart) => chart.draw(metric));
    buttons.forEach((button) => button.setAttribute("aria-pressed", button.dataset.metric === metric));
  };
  buttons.forEach((button) => button.addEventListener("click", () => show(button.dataset.metric)));
  box.replaceChildren(...charts.map((chart) => chart.figure));
  show("accuracy");
} catch {
  box.textContent = "Grafik gagal dimuat. Muat ulang halaman ini.";
}
