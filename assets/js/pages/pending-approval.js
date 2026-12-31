import "../common.js";
import * as api from "../api.js";
import * as auth from "../auth.js";
import { h } from "../ui.js";
import { loadTracks, materiPath } from "../tracks.js";
import { enrollmentItem } from "../enrollment-item.js";

if (auth.requireLogin()) {
  const title = document.getElementById("title");
  const message = document.getElementById("message");
  const actions = document.getElementById("actions");
  try {
    const me = await auth.loadMe();
    const semua = me.enrollments;
    const tunggu = semua.filter((e) => e.akses !== "penuh");
    if (!semua.length) {
      api.goReplace("/enroll/");
    } else if (!tunggu.length) {
      api.goReplace("/modul/?slug=beranda");
    } else {
      // Track yang belum terbuka ditampilkan satu; daftar di bawahnya memuat status semua track.
      const e = tunggu.find((x) => x.status === "pending") || tunggu[0];
      const expired = e.status === "trial";
      title.textContent = expired ? "Masa trial berakhir" : "Menunggu persetujuan";
      message.textContent = expired
        ? `Masa trial Anda di track ${e.track_nama} sudah berakhir. Materi pratinjau tetap dapat dibuka; modul lainnya terbuka kembali setelah admin menyetujui akses Anda.`
        : `Akses Anda ke track ${e.track_nama} menunggu persetujuan admin. Sementara itu Anda dapat membuka materi pratinjaunya.`;
      actions.replaceChildren(
        h("a", { href: api.withBase(materiPath("beranda", e.track)), class: "btn btn-primary", text: "Buka materi pratinjau" }),
      );
      document.getElementById("track-list").replaceChildren(...semua.map(enrollmentItem));
      document.getElementById("track-saya").hidden = semua.length < 2;
      document.getElementById("sambil").hidden = false;
      const tracks = await loadTracks();
      if (tracks.length > semua.length) {
        document.getElementById("track-list").hidden = semua.length < 2;
        document.getElementById("track-saya").hidden = false;
        document.getElementById("track-saya-judul").textContent = semua.length < 2 ? "Ingin mengikuti track lain?" : "Track Anda";
        document.getElementById("track-lain").hidden = false;
      }
    }
  } catch (err) {
    message.textContent = err.message;
  }
}
