import "../common.js";
import * as api from "../api.js";
import * as auth from "../auth.js";
import { setBusy, showFormError } from "../ui.js";
import { chosenTrack, loadTracks, trackChoices } from "../tracks.js";
import { enrollmentItem } from "../enrollment-item.js";

// Halaman untuk mendaftar ke track pertama (akun Google atau akun dari tools/seed-admin) atau ke track
// berikutnya dengan akun yang sama. ?track= memilihkan track, mis. dari tautan materi track lain.
if (auth.requireLogin()) {
  const form = document.getElementById("form");
  const errBox = document.getElementById("form-error");
  const btn = document.getElementById("submit");
  const mine = document.getElementById("mine");

  // Listener dipasang sebelum await apa pun (lihat catatan di login.js).
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showFormError(errBox, "");
    const track = chosenTrack(form);
    if (!track) return showFormError(errBox, "Pilih track pelatihan lebih dulu.");
    setBusy(btn, true, "Memproses...");
    try {
      const res = await api.post("/api/enroll", { track, invite_code: form.invite_code.value.trim() });
      api.go(api.safePath(res.redirect) || "/modul/?slug=beranda");
    } catch (err) {
      showFormError(errBox, err.message);
      setBusy(btn, false);
    }
  });

  try {
    const [tracks, enr] = await Promise.all([loadTracks(), api.get("/api/enrollments")]);
    const punya = new Set(enr.enrollments.map((e) => e.track));
    const sisa = tracks.filter((t) => !punya.has(t.slug));
    mine.replaceChildren(...enr.enrollments.map(enrollmentItem));
    mine.hidden = !enr.enrollments.length;
    if (sisa.length) {
      const minta = new URLSearchParams(location.search).get("track") || "";
      document.getElementById("track-options").replaceChildren(...trackChoices(sisa, sisa.length === 1 ? sisa[0].slug : minta));
    } else {
      form.classList.add("hidden");
      document.getElementById("intro").textContent = "Anda sudah terdaftar di semua track.";
    }
  } catch (err) {
    showFormError(errBox, err.message);
  }
}
