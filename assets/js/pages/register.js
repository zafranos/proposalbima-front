import "../common.js";
import * as api from "../api.js";
import * as auth from "../auth.js";
import { setBusy, showFormError } from "../ui.js";
import { initAsciiLogo } from "../ascii-logo.js";
import { livePasswordHint } from "../password-hint.js";
import { chosenTrack, loadTracks, trackChoices } from "../tracks.js";

// Dipasang sebelum await tingkat modul apa pun, supaya animasi tidak menunggu jawaban API.
initAsciiLogo();

const form = document.getElementById("form");
const errBox = document.getElementById("form-error");
const btn = document.getElementById("submit");
livePasswordHint(document.getElementById("password"), document.getElementById("password-hint"));

// Listener dipasang sebelum await apa pun (lihat catatan di login.js).
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  showFormError(errBox, "");
  const body = {
    name: form.name.value.trim(),
    email: form.email.value.trim(),
    password: form.password.value,
    affiliation: form.affiliation.value.trim(),
    track: chosenTrack(form),
    invite_code: form.invite_code.value.trim(),
  };
  if (body.name.length < 2) return showFormError(errBox, "Nama minimal 2 karakter.");
  if (body.password.length < 8 || body.password.length > 72) return showFormError(errBox, "Kata sandi harus 8 sampai 72 karakter.");
  if (body.affiliation.length < 2) return showFormError(errBox, "Afiliasi atau institusi wajib diisi.");
  if (!body.track) return showFormError(errBox, "Pilih track pelatihan lebih dulu.");
  setBusy(btn, true, "Memproses...");
  try {
    auth.startSession(await api.post("/register", body));
  } catch (err) {
    showFormError(errBox, err.message);
    setBusy(btn, false);
  }
});

// Track dapat dipilihkan lewat tautan, mis. /register/?track=dhk dari halaman depan.
async function paintTracks() {
  try {
    document.getElementById("track-options").replaceChildren(...trackChoices(await loadTracks(), new URLSearchParams(location.search).get("track") || ""));
  } catch (err) {
    showFormError(errBox, "Daftar track tidak dapat dimuat. " + err.message);
  }
}

await Promise.all([paintTracks(), auth.redirectIfLoggedIn()]);
