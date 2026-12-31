import "../common.js";
import * as api from "../api.js";
import * as auth from "../auth.js";
import * as session from "../session.js";
import { h, icon, setBusy, showFormError, toast } from "../ui.js";
import { initials } from "../menu.js";
import { materiPath } from "../tracks.js";
import { enrollmentItem } from "../enrollment-item.js";

if (auth.requireLogin()) {
  const form = document.getElementById("form");
  const errBox = document.getElementById("form-error");
  const btn = document.getElementById("submit");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showFormError(errBox, "");
    const body = { name: form.name.value.trim(), affiliation: form.affiliation.value.trim() };
    if (body.name.length < 2) return showFormError(errBox, "Nama minimal 2 karakter.");
    if (body.affiliation.length < 2) return showFormError(errBox, "Afiliasi atau institusi wajib diisi.");
    setBusy(btn, true, "Menyimpan...");
    try {
      const res = await api.post("/me/profile", body);
      session.setUser(res.user);
      paintIdentity(res.user);
      toast("Profil disimpan.");
    } catch (err) {
      showFormError(errBox, err.message);
    }
    setBusy(btn, false);
  });

  // Listener di atas dipasang sebelum await apa pun (lihat catatan di login.js); data dimuat setelahnya.
  try {
    const me = await auth.loadMe();
    paintIdentity(me.user);
    form.name.value = me.user.name || "";
    form.affiliation.value = me.user.affiliation || "";
    document.getElementById("enrollments").replaceChildren(
      ...(me.enrollments.length
        ? me.enrollments.map(enrollmentItem)
        : [h("li", { class: "card px-5 py-4 text-[15px] text-muted-foreground-1" },
            h("span", { text: "Akun Anda belum terdaftar. " }),
            h("a", { href: api.withBase("/enroll/"), class: "link", text: "Daftar sekarang" }))]),
    );
    paintProgress(me.enrollments[0]);
  } catch (err) {
    showFormError(errBox, err.message);
  }
}

function paintIdentity(user) {
  document.getElementById("avatar").textContent = initials(user.name);
  document.getElementById("identity-name").textContent = user.name || "";
  document.getElementById("email").textContent = user.email || "";
  document.getElementById("identity-affiliation").textContent = user.affiliation || "";
}

// Ringkasan progres track yang terakhir dibuka dan tombol lanjut. Tanpa pendaftaran, kartunya tetap tersembunyi.
async function paintProgress(enrollment) {
  if (!enrollment) return;
  try {
    const home = await api.get("/home", { noFollow: true });
    const p = home.progres, track = home.track.slug;
    document.getElementById("progress-title").textContent = `Progres ${home.track.nama}`;
    document.getElementById("track-lain").hidden = !home.ada_track_lain;
    document.getElementById("progress-text").textContent = `${p.selesai} dari ${p.total} selesai`;
    const bar = document.getElementById("progress-bar");
    bar.max = Math.max(p.total, 1);
    bar.value = p.selesai;
    const next = home.moduls.filter((m) => m.grup === "alur").sort((a, b) => a.urutan - b.urutan).find((m) => !m.selesai);
    const target = next && !next.terkunci ? next : null;
    document.getElementById("progress-next").replaceChildren(target
      ? h("a", { href: api.withBase(materiPath(target.slug, track)), class: "btn btn-primary" }, h("span", { text: `${p.selesai ? "Lanjutkan ke" : "Mulai dari"} ${target.judul}` }), icon("arrow-right", "size-4"))
      : h("a", { href: api.withBase(materiPath("beranda", track)), class: "btn btn-outline", text: "Ke materi" }));
    document.getElementById("progress-card").hidden = false;
  } catch {
    /* tanpa akses materi, kartu progres tidak ditampilkan */
  }
}
