/** Layar kedua untuk kasir. Menerima pesanan dari kasir.html dan mengirim balasan. */
import { createReplyControls } from "./balasan.js";
import { calculate, rupiah } from "./menu.js";

const $ = (id) => document.getElementById(id);
const channel = new BroadcastChannel("isyaraku");

const controls = createReplyControls($("reply-controls"), (text) => {
  $("sent-reply").textContent = text;
  channel.postMessage({ type: "balasan", text });
});

function render(order, discountRate) {
  const canDiscount = Boolean(order?.viaSign && order.lines.length && !order.discountApproved);
  document.body.dataset.main = canDiscount ? "discount" : "reply"; // tombol utama: beri potongan dulu, lalu balas
  $("waiting").hidden = Boolean(order);
  $("order").hidden = !order;
  if (!order) return;
  const { subtotal, discount, total } = calculate(order, discountRate);
  $("order-lines").replaceChildren(...order.lines.map((line) => {
    const li = document.createElement("li");
    const name = document.createElement("div");
    name.textContent = `${line.quantity} × ${line.name} ${line.variant}`;
    if (line.detail) {
      const detail = document.createElement("small");
      detail.textContent = line.detail;
      name.append(detail);
    }
    const price = document.createElement("span");
    price.className = "price";
    price.textContent = rupiah(line.price * line.quantity);
    li.append(name, price);
    return li;
  }));
  $("order-note").hidden = !order.note;
  $("order-note-text").textContent = order.note;
  $("subtotal").textContent = rupiah(subtotal);
  $("discount-row").hidden = !discount;
  $("discount").textContent = `−${rupiah(discount)}`;
  $("total").textContent = rupiah(total);
  $("btn-discount").hidden = !canDiscount;
}

channel.onmessage = ({ data }) => {
  if (data.type === "halo") channel.postMessage({ type: "hadir" });
  else if (data.type === "pesanan") render(data.order, data.discountRate);
  else if (data.type === "bicara") controls.pause(data.speaking);
};
$("btn-discount").addEventListener("click", () => channel.postMessage({ type: "potongan" }));
window.addEventListener("pagehide", () => channel.postMessage({ type: "pergi" }));
channel.postMessage({ type: "hadir" });
