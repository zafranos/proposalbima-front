// Pembaca materi satu track: pilihan track, sidebar modul dengan progres, isi, daftar isi, unduhan, tandai selesai, dan navigasi sebelumnya/berikutnya.
import "../common.js";
import * as api from "../api.js";
import * as auth from "../auth.js";
import * as session from "../session.js";
import { setupDrawer } from "../drawer.js";
import { badge, formatBytes, formatDate, h, icon, mount, toast } from "../ui.js";
import { enhanceContent } from "../reader/enhance.js";
import { buildToc } from "../reader/toc.js";
import { initials, setupMenus } from "../menu.js";
import { materiPath } from "../tracks.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const slug = params.get("slug") || "beranda";
// Track dari alamat; bila kosong, backend memakai track yang terakhir dibuka. Setelah /home dimuat, semua
// permintaan dan tautan menyebut track itu, sehingga tab lain yang membuka track berbeda tidak memengaruhinya.
const trackQuery = (t) => (t ? "?track=" + encodeURIComponent(t) : "");
const modulHref = (s) => api.withBase(materiPath(s, home.track.slug));

const GROUPS = [["beranda", null], ["alur", "Alur penyusunan"], ["referensi", "Referensi"], ["lampiran", "Lampiran"]];
const PROSE = "article"; // tipografi isi materi: lihat .article di input.css
// Penanda di kiri butir hanya menyatakan STATUS (selesai, terkunci, aktif); jenisnya (ikon) hanya untuk non-alur.
const GRUP_IKON = { beranda: "home", referensi: "book-open", lampiran: "file-text" };

let home = null;
let readBound = false;

setupMenus();

// Laci daftar modul di layar sempit (di layar lebar sidebar selalu tampil).
setupDrawer({
  panel: $("sidebar"), toggles: [$("sidebar-toggle")], closers: [$("sidebar-close"), $("sidebar-backdrop")], label: "Daftar modul",
  inertTargets: () => [$("topbar"), $("page-main"), $("skip-link"), $("mobile-bar")],
});

if (auth.requireLogin()) await main();

async function main() {
  paintUser(session.getUser());
  try {
    home = await api.get("/home" + trackQuery(params.get("track")));
  } catch (err) {
    return showMessage("Tidak dapat memuat materi", err.message);
  }
  paintTopbar();
  paintTracks();
  paintSidebar();
  auth.loadMe({ noFollow: true }).then((me) => paintUser(me.user)).catch(() => {});

  let modul = null;
  try {
    modul = await api.get("/modul/" + encodeURIComponent(slug) + trackQuery(home.track.slug), { noFollow: true });
  } catch (err) {
    const target = api.safePath(err.data && err.data.redirect);
    if ((err.status === 403 || err.status === 409) && target && !target.startsWith("/pending-approval")) {
      api.go(target);
      return;
    }
    if (err.status === 403) return showMessage("Modul ini terkunci", err.message, [["Lihat status akses", "/pending-approval/"]]);
    if (err.status === 404) return showMessage("Modul tidak ditemukan", "Modul yang Anda buka tidak ada.", [["Ke Beranda", materiPath("beranda", home.track.slug)]]);
    return showMessage("Tidak dapat memuat modul", err.message);
  }
  paintModul(modul);
}

function showMessage(title, text, links = []) {
  const box = $("content");
  mount(box,
    h("h1", { class: "font-display text-4xl font-medium tracking-tight", text: title }),
    h("p", { class: "mt-3 text-muted-foreground-1", text }),
    links.length ? h("p", { class: "mt-6 flex gap-3" }, ...links.map(([t, href]) => h("a", { href: api.withBase(href), class: "btn btn-primary", text: t }))) : null,
  );
  document.title = title + " | Proposal DIKTI";
  box.focus({ preventScroll: true });
}

// ── Bilah atas ──
function paintUser(user) {
  if (!user) return;
  $("user-link").textContent = user.name || "Profil";
  $("avatar").textContent = initials(user.name);
  $("account-email").textContent = user.email || "";
  $("admin-link").classList.toggle("hidden", user.role !== "admin");
}

// Modul kelompok alur menurut urutannya; dipakai untuk penunjuk langkah, dasbor, dan peta modul.
function alurList() { return home.moduls.filter((m) => m.grup === "alur").sort((a, b) => a.urutan - b.urutan); }
// Modul alur berikutnya untuk dikerjakan: yang pertama belum selesai (bisa terkunci saat pratinjau).
function nextAlur() { return alurList().find((m) => !m.selesai) || null; }

function paintTopbar() {
  const box = $("akses-badge");
  if (home.akses === "preview") {
    mount(box, badge(home.trial && home.trial.habis ? "Trial berakhir: mode pratinjau" : "Mode pratinjau", "pending"));
  } else if (home.trial && !home.trial.habis) {
    mount(box, badge(`Trial, sisa ${home.trial.sisa_hari} hari`, "trial"));
  } else {
    mount(box, badge("Akses penuh", "ok"));
  }
}

// Track peserta di atas daftar modul: yang sedang dibuka ditandai, yang lain satu klik.
function paintTracks() {
  $("materi-name").textContent = home.track.judul;
  const box = $("track-nav");
  mount(box,
    h("p", { class: "px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground-1", text: "Track" }),
    h("ul", { class: "space-y-0.5" }, ...home.track_saya.map((t) => h("li", {},
      h("a", { href: api.withBase(materiPath("beranda", t.slug)), class: "nav-item items-center", "aria-current": t.aktif ? "page" : null, "data-track": t.slug },
        icon(t.aktif ? "check-circle" : "layers", "size-4 opacity-70"),
        h("span", { class: "min-w-0 flex-1 truncate font-medium", text: t.nama }),
        t.akses === "penuh" ? null : h("span", { class: "text-xs text-muted-foreground-1", text: "Pratinjau" }))))),
    home.ada_track_lain ? h("a", { href: api.withBase("/enroll/"), class: "link mt-1 inline-block px-3 text-xs", text: "Daftar track lain" }) : null);
  box.hidden = false;
}

// ── Sidebar ──
function paintSidebar() {
  const p = home.progres;
  $("progress-text").textContent = `${p.selesai} dari ${p.total} selesai`;
  const bar = $("progress-bar");
  bar.max = Math.max(p.total, 1);
  bar.value = p.selesai;

  const current = home.moduls.find((m) => m.slug === slug);
  mount($("nav"), GROUPS.map(([grup, label]) => {
    const items = home.moduls.filter((m) => m.grup === grup);
    if (!items.length) return null;
    const list = h("ul", { class: "space-y-0.5" }, ...items.map((m) => h("li", {}, navItem(m))));
    if (!label) return list;
    return h("details", { open: grup === "alur" || (current && current.grup === grup), class: "group" },
      h("summary", { class: "flex cursor-pointer list-none items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground-1 hover:bg-muted-hover" },
        h("span", { text: label }), icon("chevron-down", "size-4 transition-transform group-open:rotate-180")),
      h("div", { class: "mt-1" }, list));
  }));
}

// Judul modul berbentuk "Modul 3: Menyusun pustaka" atau "A. Aturan ...": kode di depan dijadikan
// label kecil dan sisanya judul, agar daftar mudah dipindai.
function splitTitle(judul) {
  const m = /^([^:]{1,14}):\s+(.+)$/.exec(judul) || /^([A-D])\.\s+(.+)$/.exec(judul);
  return m ? { code: m[1], title: m[2] } : { code: "", title: judul };
}

// Modul alur: nomornya ada di dalam lingkaran status (angka, centang bila selesai, gembok bila terkunci),
// dan label "Modul n" tetap terbaca pembaca layar. Kelompok lain memakai ikon jenis dan label kodenya.
function navItem(m) {
  const { code, title } = splitTitle(m.judul);
  const alur = m.grup === "alur";
  const num = alur ? code.replace(/\D+/g, "") : "";
  const text = h("span", { class: "min-w-0" },
    code ? h("span", { class: alur ? "sr-only" : "block text-[11px] font-semibold uppercase tracking-wider opacity-70", text: alur ? code + ": " : code }) : null,
    h("span", { class: "nav-title", text: title }));
  const dotCls = `nav-dot${alur ? " nav-dot-num" : ""}`;
  if (m.terkunci) {
    return h("span", { class: "nav-item", "aria-disabled": "true", title: "Terbuka setelah akses track ini disetujui admin" },
      h("span", { class: dotCls, "aria-hidden": "true" }, icon("lock", "size-3")), text, h("span", { class: "sr-only", text: "(terkunci)" }));
  }
  const on = m.slug === slug;
  const dot = m.selesai
    ? h("span", { class: `${dotCls} nav-dot-done`, "aria-hidden": "true" }, icon("check", "size-3"))
    : h("span", { class: dotCls, "aria-hidden": "true" }, GRUP_IKON[m.grup] ? icon(GRUP_IKON[m.grup], "size-3") : num);
  return h("a", { href: modulHref(m.slug), "aria-current": on ? "page" : null, class: "nav-item items-center" },
    dot, text, m.selesai ? h("span", { class: "sr-only", text: "(selesai)" }) : null);
}

// ── Isi modul ──
function paintModul(modul) {
  document.title = `${modul.judul} | Proposal DIKTI`;
  const groupLabel = (GROUPS.find(([g]) => g === modul.grup) || [])[1];
  const panel = h("div", { id: "panel-isi", class: PROSE });
  panel.innerHTML = modul.html; // HTML dari backend: dirender goldmark tanpa HTML mentah dan dilint saat sinkron
  enhanceContent(panel, { salinTeks: modul.salin_teks, track: home.track.slug, download: (id, nama) => downloadFile(id, nama) });

  markKeluaran(panel);
  if (modul.slug === "beranda") petaModul(panel);

  mount($("content"),
    modul.slug === "beranda" ? dashboardBlock() : stepHeader(modul, groupLabel),
    panel,
    downloadsBlock(modul),
    completeBlock(modul),
    pagerBlock(modul),
    h("p", { class: "mt-12 border-t border-line-2 pt-5 text-xs text-muted-foreground-1", text: `Materi per ${formatDate(modul.content_version.tanggal)}. Sumber aturan: ${modul.content_version.sumber}.` }),
  );
  $("topbar-title").textContent = splitTitle(modul.judul).code || modul.judul;
  buildToc(panel, $("toc-nav"), $("toc-nav-mobile"));
  mobileBar(modul);
  readProgress();
  if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
}

// ── Penunjuk posisi ──
// Modul alur: "Alur penyusunan · Langkah 3 dari 9" beserta jalur langkah; kelompok lain hanya label kelompok.
function stepHeader(modul, groupLabel) {
  if (modul.grup !== "alur") return groupLabel ? h("p", { class: "eyebrow mb-3 flex", text: groupLabel }) : null;
  const list = alurList();
  const i = list.findIndex((m) => m.slug === modul.slug);
  return h("div", { class: "mb-5", "data-langkah": "" },
    h("p", { class: "eyebrow flex flex-wrap gap-x-2" }, h("span", { text: groupLabel }), h("span", { class: "text-muted-foreground-1", text: `· Langkah ${i + 1} dari ${list.length}` })),
    h("div", { class: "step-track", "aria-hidden": "true" }, ...list.map((m, j) =>
      h("span", { class: m.selesai ? "step-done" : j === i ? "step-now" : "", title: m.judul }))));
}

// Paragraf "Keluaran: ..." di kepala modul ditampilkan sebagai baris berbingkai.
function markKeluaran(panel) {
  const p = [...panel.querySelectorAll(":scope > p")].slice(0, 4).find((x) => x.firstElementChild?.tagName === "STRONG" && /^Keluaran/.test(x.firstElementChild.textContent));
  if (p) p.classList.add("keluaran");
}

// Bilah tipis di bawah bilah atas yang menunjukkan seberapa jauh halaman sudah dibaca.
function readProgress() {
  const bar = $("read-progress");
  const paint = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
  };
  if (!readBound) {
    let queued = false;
    addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; paint(); }); } }, { passive: true });
    addEventListener("resize", paint);
    readBound = true;
  }
  paint();
}

// ── Beranda: dasbor ──
function dashboardBlock() {
  const p = home.progres;
  const user = session.getUser();
  const next = nextAlur();
  const preview = home.akses === "preview";
  let lanjut;
  if (!next) {
    lanjut = h("p", { class: "text-[15px] text-muted-foreground-1", text: "Semua modul alur sudah ditandai selesai. Periksa ulang daftar periksa submit di Modul 8 sebelum mengunggah." });
  } else if (next.terkunci) {
    lanjut = h("p", { class: "text-[15px] text-muted-foreground-1", text: `Modul berikutnya, ${next.judul}, terbuka setelah akses Anda ke track ini disetujui admin.` });
  } else {
    lanjut = h("a", { href: modulHref(next.slug), class: "btn btn-primary btn-lg w-full justify-between sm:w-auto", "data-lanjut": "" },
      h("span", { class: "min-w-0 text-start" }, h("span", { class: "block text-xs font-medium opacity-80", text: p.selesai ? "Lanjutkan" : "Mulai dari" }), h("span", { class: "block truncate", text: next.judul })),
      icon("arrow-right", "size-5 shrink-0"));
  }
  let status = null;
  if (preview) {
    status = h("p", { class: "alert alert-info mt-5", text: "Mode pratinjau: Beranda, Modul 0, Modul 1, dan halaman rujukan sudah dapat dibuka. Modul 2 sampai 8 dan unduhan folder aturan terbuka setelah akses Anda ke track ini disetujui admin." });
  } else if (home.trial && !home.trial.habis) {
    status = h("p", { class: "alert alert-info mt-5", text: `Akses trial Anda berlaku ${home.trial.sisa_hari} hari lagi.` });
  }
  return h("section", { class: "card mb-10 p-5 sm:p-6", "aria-label": "Ringkasan progres", "data-dasbor": "" },
    h("div", { class: "flex flex-col gap-5 sm:flex-row sm:items-center" },
      ring(p.selesai, p.total),
      h("div", { class: "min-w-0 flex-1" },
        h("p", { class: "text-sm text-muted-foreground-1", text: user && user.name ? `Halo, ${user.name}` : "Halo" }),
        h("p", { class: "mt-1 font-display text-2xl font-medium leading-tight tracking-tight", text: `${p.selesai} dari ${p.total} modul selesai` }),
        h("p", { class: "mt-1 text-sm text-muted-foreground-1", text: `Track ${home.track.nama}` }),
        h("div", { class: "mt-4" }, lanjut))),
    status);
}

// Cincin progres (SVG): busur sebanding dengan modul alur yang selesai.
function ring(done, total) {
  const NS = "http://www.w3.org/2000/svg", R = 26, C = 2 * Math.PI * R;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 64 64");
  svg.setAttribute("class", "size-20 shrink-0 -rotate-90");
  svg.setAttribute("aria-hidden", "true");
  const circle = (cls, dash) => {
    const c = document.createElementNS(NS, "circle");
    for (const [k, v] of Object.entries({ cx: 32, cy: 32, r: R, fill: "none", "stroke-width": 7, class: cls })) c.setAttribute(k, v);
    if (dash != null) { c.setAttribute("stroke-dasharray", `${dash} ${C}`); c.setAttribute("stroke-linecap", "round"); }
    return c;
  };
  svg.append(circle("stroke-line-2"));
  if (done > 0 && total) svg.append(circle("stroke-primary", (C * done) / total));
  return h("div", { class: "relative grid size-20 shrink-0 place-items-center" }, svg,
    h("span", { class: "absolute text-sm font-semibold", text: `${done}/${total}` }));
}

// Tabel "Peta modul" di Beranda diganti kartu yang dapat diklik, lengkap dengan status tiap modul.
function petaModul(panel) {
  const h2 = [...panel.querySelectorAll("h2")].find((x) => x.textContent.trim() === "Peta modul");
  const wrap = h2 && h2.nextElementSibling;
  const table = wrap && (wrap.tagName === "TABLE" ? wrap : wrap.querySelector("table"));
  if (!table) return;
  const bySlug = new Map(alurList().map((m) => [m.slug, m]));
  const cards = [...table.querySelectorAll("tbody tr")].map((tr) => {
    const [a, b] = tr.children;
    const n = (/Modul\s+(\d+)/.exec(a.textContent) || [])[1];
    const m = n != null ? bySlug.get("modul-" + n) : null;
    if (!m) return null;
    const { title } = splitTitle(m.judul);
    const state = m.terkunci ? "terkunci" : m.selesai ? "selesai" : "";
    const body = [
      h("span", { class: "flex items-center gap-2.5" },
        h("span", { class: `nav-dot nav-dot-num${m.selesai ? " nav-dot-done" : ""}`, "aria-hidden": "true" }, m.terkunci ? icon("lock", "size-3") : m.selesai ? icon("check", "size-3") : n),
        h("span", { class: "text-xs font-semibold uppercase tracking-wider text-muted-foreground-1", text: `Modul ${n}` }),
        state ? h("span", { class: "ms-auto text-xs text-muted-foreground-1", text: state === "selesai" ? "Selesai" : "Terkunci" }) : null),
      h("span", { class: "mt-2 block font-medium leading-snug", text: title }),
      h("span", { class: "mt-2 block text-sm text-muted-foreground-1" }, "Menghasilkan ", ...[...b.childNodes].map((c) => c.cloneNode(true))),
    ];
    return h("li", {}, m.terkunci
      ? h("span", { class: "card flex h-full flex-col p-4 opacity-75", "aria-disabled": "true" }, ...body)
      : h("a", { href: modulHref(m.slug), class: "card flex h-full flex-col p-4 font-normal text-foreground no-underline transition-colors hover:border-primary-300 hover:bg-muted-hover dark:text-foreground" }, ...body));
  }).filter(Boolean);
  if (!cards.length) return;
  wrap.replaceWith(h("ol", { class: "mt-5 grid list-none gap-3 ps-0 sm:grid-cols-2", "data-peta": "" }, ...cards));
}

// ── Bilah aksi di layar sempit ──
function mobileBar(modul) {
  const bar = $("mobile-bar");
  const step = (m, dir) => {
    const ico = icon(dir === "prev" ? "chevron-left" : "chevron-right", "size-5");
    const label = dir === "prev" ? "Modul sebelumnya" : "Modul berikutnya";
    if (!m || m.terkunci) return h("span", { class: "icon-btn size-11 opacity-40", "aria-hidden": "true" }, ico);
    return h("a", { href: modulHref(m.slug), class: "icon-btn size-11", "aria-label": `${label}: ${m.judul}` }, ico);
  };
  const card = document.querySelector("[data-card]");
  const copy = card
    ? h("button", { type: "button", class: "btn btn-primary h-11 flex-1", on: { click: () => card.querySelector("button")?.click() } }, icon("copy", "size-4"), h("span", { text: "Salin prompt" }))
    : h("span", { class: "flex-1 truncate text-center text-sm text-muted-foreground-1", text: splitTitle(modul.judul).title });
  mount(bar, step(modul.prev, "prev"), copy, step(modul.next, "next"));
  bar.hidden = false;
}

async function downloadFile(id, nama) {
  try {
    await api.download("/berkas/" + encodeURIComponent(id) + trackQuery(home.track.slug), nama);
  } catch (err) {
    toast(err.message, "error");
  }
}

function downloadsBlock(modul) {
  if (!modul.unduhan || !modul.unduhan.length) return null;
  // Akses pratinjau boleh membaca modul, tetapi berkas baru dapat diunduh pada akses penuh
  // (backend menolak dengan 403). Nama berkas tetap tampil supaya peserta tahu apa yang menanti.
  if (modul.unduhan_terkunci) {
    return h("section", { class: "mt-12", "aria-labelledby": "unduhan-judul" },
      h("h2", { id: "unduhan-judul", class: "font-display text-2xl font-medium tracking-tight", text: "Berkas unduhan" }),
      h("ul", { class: "mt-4 space-y-2" }, ...modul.unduhan.map((f) =>
        h("li", { class: "flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-line-3 px-4 py-2.5 text-sm text-muted-foreground-1 sm:inline-flex sm:w-auto sm:min-w-80", "data-unduhan-terkunci": "" },
          h("span", { class: "inline-flex items-center gap-2" }, icon("lock", "size-4"), h("span", { text: f.nama })),
          h("span", { class: "text-xs", text: formatBytes(f.ukuran) })))),
      h("p", { class: "alert alert-info mt-3", text: "Berkas ini dapat diunduh setelah akses Anda ke track ini disetujui admin." }));
  }
  return h("section", { class: "mt-12", "aria-labelledby": "unduhan-judul" },
    h("h2", { id: "unduhan-judul", class: "font-display text-2xl font-medium tracking-tight", text: "Berkas unduhan" }),
    h("ul", { class: "mt-4 space-y-2" }, ...modul.unduhan.map((f) =>
      h("li", {}, h("button", {
        type: "button", class: "btn btn-outline w-full justify-between sm:w-auto sm:min-w-80",
        on: { click: () => downloadFile(f.id, f.nama) },
      }, h("span", { class: "inline-flex items-center gap-2" }, icon("download", "size-4"), h("span", { text: f.nama })),
        h("span", { class: "text-xs text-muted-foreground-1", text: formatBytes(f.ukuran) }))))));
}

function completeBlock(modul) {
  if (modul.grup !== "alur") return null;
  if (!modul.dapat_selesai) {
    return h("p", { class: "alert alert-info mt-12", text: "Progres hanya tersimpan setelah akses Anda ke track ini disetujui admin." });
  }
  let done = modul.selesai;
  const btn = h("button", { type: "button", class: "btn" });
  const title = h("h2", { id: "selesai-judul", class: "text-lg font-semibold" });
  const note = h("p", { class: "mt-1 text-[15px] leading-7 text-muted-foreground-1" });
  // Setelah selesai, tombol utama berpindah ke modul berikutnya (bila terbuka).
  const next = modul.next && !modul.next.terkunci
    ? h("a", { href: modulHref(modul.next.slug), class: "btn btn-primary btn-lg" },
      h("span", { text: `Lanjut ke ${splitTitle(modul.next.judul).code || modul.next.judul}` }), icon("arrow-right", "size-5"))
    : null;
  const paint = () => {
    // Keadaan ada di teks tombol; aria-pressed bersama teks yang berubah akan terbaca ganda.
    btn.replaceChildren(icon(done ? "check-circle" : "check", "size-4"), h("span", { text: done ? "Selesai (klik untuk membatalkan)" : "Tandai selesai" }));
    btn.className = `btn btn-lg ${done ? "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-100" : "btn-primary"}`;
    title.textContent = done ? "Modul ini sudah selesai" : "Sudah lolos gerbang?";
    note.textContent = done
      ? "Progres Anda tersimpan. Bila nanti ada yang berubah di modul ini, tanda selesai dapat dibatalkan."
      : "Tandai selesai setelah semua butir Gerbang lulus terpenuhi. Progres Anda tersimpan dan dapat dilanjutkan kapan saja.";
    if (next) next.hidden = !done;
  };
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    try {
      const path = `/modul/${encodeURIComponent(modul.slug)}/complete${trackQuery(home.track.slug)}`;
      const res = done ? await api.del(path) : await api.post(path);
      done = res.selesai;
      home.progres = res.progres;
      const item = home.moduls.find((m) => m.slug === modul.slug);
      if (item) item.selesai = done;
      paint();
      paintSidebar();
      const track = document.querySelector("[data-langkah]");
      if (track) track.replaceWith(stepHeader(modul, "Alur penyusunan"));
      toast(done ? "Modul ditandai selesai." : "Tanda selesai dibatalkan.");
    } catch (err) {
      toast(err.message, "error");
    }
    btn.disabled = false;
  });
  paint();
  return h("section", { class: "complete-card", "aria-labelledby": "selesai-judul", "data-selesai": "" },
    h("div", { class: "flex items-start gap-4" },
      h("span", { class: "grid size-11 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300", "aria-hidden": "true" }, icon("list-checks", "size-5")),
      h("div", { class: "min-w-0" }, title, note)),
    h("div", { class: "mt-5 flex flex-wrap gap-3" }, btn, next));
}

function pagerBlock(modul) {
  const link = (m, dir) => {
    if (!m) return h("span", {});
    const body = [dir === "prev" ? icon("chevron-left", "size-4") : null, h("span", { class: "min-w-0" }, h("span", { class: "block text-xs text-muted-foreground-1", text: dir === "prev" ? "Sebelumnya" : "Berikutnya" }), h("span", { class: "block truncate text-sm font-medium", text: m.judul })), dir === "next" ? icon("chevron-right", "size-4") : null];
    const cls = "card flex min-w-0 items-center gap-3 p-4 transition-colors";
    return m.terkunci
      ? h("span", { class: `${cls} cursor-not-allowed text-muted-foreground-1`, "aria-disabled": "true" }, ...body, icon("lock", "size-3.5"))
      : h("a", { href: modulHref(m.slug), class: `${cls} hover:bg-muted-hover ${dir === "next" ? "justify-end text-end" : ""}` }, ...body);
  };
  return h("nav", { class: "mt-8 grid gap-3 sm:grid-cols-2", "aria-label": "Navigasi modul" }, link(modul.prev, "prev"), link(modul.next, "next"));
}
