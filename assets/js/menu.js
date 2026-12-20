// Menu tarik-turun (pola menu button): wadah [data-menu] berisi satu tombol aria-haspopup="menu"
// dan satu panel role="menu". Dibuka dengan klik atau panah bawah, ditutup dengan Esc, klik di luar,
// atau Tab keluar; panah atas dan bawah memindah fokus antar butir.
export function setupMenus(root = document) {
  root.querySelectorAll("[data-menu]").forEach((box) => {
    const btn = box.querySelector('[aria-haspopup="menu"]');
    const panel = box.querySelector('[role="menu"]');
    if (!btn || !panel) return;
    const items = () => [...panel.querySelectorAll('[role="menuitem"]')];
    const open = (focusFirst) => {
      panel.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      if (focusFirst) items()[0]?.focus();
    };
    const close = (returnFocus) => {
      if (panel.hidden) return;
      panel.hidden = true;
      btn.setAttribute("aria-expanded", "false");
      if (returnFocus) btn.focus();
    };
    btn.addEventListener("click", () => (panel.hidden ? open(false) : close(false)));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); open(true); }
    });
    // Esc menutup dari mana pun di dalam wadah, termasuk saat fokus masih di tombolnya.
    box.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !panel.hidden) { e.preventDefault(); close(true); }
    });
    panel.addEventListener("keydown", (e) => {
      const list = items();
      const i = list.indexOf(document.activeElement);
      if (e.key === "ArrowDown") { e.preventDefault(); list[(i + 1) % list.length]?.focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); }
      else if (e.key === "Tab") close(false);
    });
    document.addEventListener("click", (e) => { if (!box.contains(e.target)) close(false); });
  });
}

// Inisial nama untuk avatar: dua huruf dari kata pertama dan terakhir, tanpa gelar di depan dan
// tanpa gelar di belakang koma (mis. "Dr. Rina Lestari, M.Kes." menjadi "RL").
export function initials(name) {
  const words = (name || "").split(",")[0].replace(/^((dr|drs|dra|prof|ir|hj?)\.?\s+)+/i, "").split(/\s+/).filter((w) => /\p{L}/u.test(w));
  if (!words.length) return "?";
  const first = words[0][0], last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}
