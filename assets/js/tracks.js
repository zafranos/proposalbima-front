// Track pelatihan. Daftarnya selalu dari backend (GET /api/tracks), tidak ditulis tangan di halaman mana pun.
import * as api from "./api.js";
import { h } from "./ui.js";

let memo = null;

export function loadTracks() {
  if (!memo) memo = api.get("/api/tracks", { noFollow: true }).then((r) => r.tracks).catch((e) => { memo = null; throw e; });
  return memo;
}

// Alamat halaman materi. Track selalu disebut, sehingga dua tab dengan track berbeda tidak saling tertukar.
export function materiPath(slug, track) {
  return "/modul/?slug=" + encodeURIComponent(slug) + (track ? "&track=" + encodeURIComponent(track) : "");
}

// Pilihan track berupa kartu radio. Radio aslinya menutupi seluruh kartu dengan opacity 0 (bukan sr-only),
// jadi seluruh kartu dapat diklik dan tetap terjangkau keyboard serta pembaca layar.
export function trackChoices(tracks, selected = "") {
  return tracks.map((t) =>
    h("label", { class: "choice" },
      h("input", { type: "radio", name: "track", value: t.slug, required: true, checked: t.slug === selected, class: "choice-input" }),
      h("span", { class: "choice-dot", "aria-hidden": "true" }),
      h("span", { class: "min-w-0" },
        h("span", { class: "block font-semibold", text: t.nama }),
        h("span", { class: "mt-0.5 block text-sm leading-6 text-muted-foreground-1", text: `Diajukan lewat ${t.platform}: ${t.cakupan}.` }))));
}

export function chosenTrack(form) {
  const el = form.querySelector('input[name="track"]:checked');
  return el ? el.value : "";
}
