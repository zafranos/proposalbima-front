// Satu baris pendaftaran peserta: nama track, status, dan jalan ke materinya.
// Dipakai halaman profil, daftar track, dan menunggu persetujuan.
import { withBase } from "./api.js";
import { materiPath } from "./tracks.js";
import { enrollmentBadge, h } from "./ui.js";

export function enrollmentItem(e) {
  return h("li", { class: "card flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4", "data-track": e.track },
    h("div", { class: "min-w-0" },
      h("p", { class: "font-display text-xl font-medium leading-tight", text: e.track_nama }),
      h("p", { class: "mt-1.5" }, enrollmentBadge(e))),
    h("a", { href: withBase(materiPath("beranda", e.track)), class: "btn btn-outline btn-sm", "aria-label": `${e.akses === "penuh" ? "Buka materi" : "Buka pratinjau"} ${e.track_nama}`,
      text: e.akses === "penuh" ? "Buka materi" : "Buka pratinjau" }));
}
