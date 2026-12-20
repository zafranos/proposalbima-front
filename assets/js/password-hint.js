// Petunjuk kata sandi yang mengikuti ketikan: batas 8 sampai 72 karakter (sama dengan pemeriksaan
// saat kirim dan di backend). Teks petunjuk berubah, jadi pembaca layar membacanya lewat aria-describedby.
import { icon } from "./ui.js";

const MIN = 8, MAX = 72;

export function livePasswordHint(input, hint) {
  if (!input || !hint) return;
  const base = hint.textContent;
  const paint = () => {
    const n = input.value.length;
    let tone = "", text = base, ok = false;
    if (n > 0 && n < MIN) { tone = "text-marker-ink"; text = `Kurang ${MIN - n} karakter lagi (minimal ${MIN}).`; }
    else if (n > MAX) { tone = "text-red-700 dark:text-red-300"; text = `Kelebihan ${n - MAX} karakter (maksimal ${MAX}).`; }
    else if (n >= MIN) { tone = "text-emerald-700 dark:text-emerald-300"; text = `${n} karakter, sudah memenuhi syarat.`; ok = true; }
    hint.className = `hint flex items-center gap-1.5 ${tone}`;
    hint.replaceChildren(...(ok ? [icon("check", "size-3.5")] : []), document.createTextNode(text));
  };
  input.addEventListener("input", paint);
}
