// Membuat semua turunan logo ZafranOS (pena data saffron) dari SVG merek di scripts/brand/, salinan apa adanya dari
// zafranos-theme/branding/logo-pena-data-saffron (logo-transparan.svg -> logo.svg, favicon.svg -> lambang.svg,
// logo-gelap.svg, logo-lockup.svg). Bila merek berubah, salin ulang berkas itu lalu jalankan skrip ini.
//
//   assets/img/lambang.svg        lambang ubin petrol (favicon sederhana merek), tanda merek di bilah atas dan ikon SVG
//   assets/img/favicon.png         96x96  ikon tab peramban yang tidak mendukung SVG (kelipatan 48 px)
//   assets/img/apple-touch-icon.png 180x180 ikon layar utama iOS: ubin penuh tanpa sudut bulat (iOS membulatkan sendiri)
//   assets/js/ascii-logo.js        baris GRID: kisi 150x75 lambang beserta tulisan "ZafranOS" untuk animasi ASCII
//
// Kisi ASCII: tiap sel (10x20 px pada gambar 1500x1500, karena huruf kira-kira dua kali lebih tinggi daripada lebarnya)
// diberi kerapatan 1-10 dari cakupan pikselnya; huruf kecil a-j = keluarga petrol, huruf besar A-J = keluarga saffron,
// "." = kosong. Lubang simpul dan belahan mata pena tembus pandang di logo.svg, jadi ikut kosong.
//
//   npm run make:logo                    # CHROME_PATH=... bila Chrome tidak di lokasi bawaan macOS
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const LAMBANG = readFileSync("scripts/brand/lambang.svg", "utf8");
const LOGO = readFileSync("scripts/brand/logo.svg", "utf8");
const LOCKUP = readFileSync("scripts/brand/logo-lockup.svg", "utf8");
const COLS = 150, ROWS = 75, SIDE = 1500;

// Ubin tanpa sudut bulat untuk iOS.
const lambangPenuh = LAMBANG.replace(/ rx="\d+"/, "");
if (lambangPenuh === LAMBANG) throw new Error("lambang.svg tidak memuat ubin bersudut bulat (rx): struktur merek berubah, periksa skrip");

// Komposisi kisi ASCII: logo di atas, tulisan ZafranOS (path dari lockup, tanpa lambangnya) di bawah.
const tulisan = LOCKUP.slice(LOCKUP.lastIndexOf("</g>") + 4).replace(/<\/svg>\s*$/, "");
if (!tulisan.includes("<path")) throw new Error("tulisan ZafranOS tidak ditemukan di logo-lockup.svg");
const LOGO_H = 1020, LOGO_W = Math.round(LOGO_H * 1448 / 1518);
// Batas tulisan di lockup (viewBox 988x220) diukur di peramban, lalu diskalakan ke lebar 1240 px.
const TEKS_W = 1240;

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
try {
  const page = await browser.newPage();
  const out = await page.evaluate(async ({ lambang, lambangPenuh, logo, tulisan, COLS, ROWS, SIDE, LOGO_W, LOGO_H, TEKS_W }) => {
    const load = async (uri) => { const img = new Image(); img.src = uri; await img.decode(); return img; };
    const png = async (uri, size) => {
      const img = await load(uri);
      const c = document.createElement("canvas");
      c.width = c.height = size;
      c.getContext("2d").drawImage(img, 0, 0, size, size);
      return c.toDataURL("image/png");
    };
    const b64 = (s) => "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(s)));

    // Ukur batas tulisan di dalam lockup.
    const ns = "http://www.w3.org/2000/svg";
    const probe = document.createElementNS(ns, "svg");
    probe.setAttribute("viewBox", "0 0 988 220");
    probe.innerHTML = tulisan;
    document.body.append(probe);
    const bb = probe.getBBox();
    probe.remove();
    const k = TEKS_W / bb.width, teksH = bb.height * k;
    const gap = 70, total = LOGO_H + gap + teksH, top = (SIDE - total) / 2;
    const komposisi = `<svg xmlns="${ns}" viewBox="0 0 ${SIDE} ${SIDE}" width="${SIDE}" height="${SIDE}">` +
      `<g transform="translate(${(SIDE - LOGO_W) / 2} ${top}) scale(${LOGO_H / 1518})">${logo.replace(/^<svg[^>]*>|<\/svg>\s*$/g, "")}</g>` +
      `<g transform="translate(${(SIDE - TEKS_W) / 2} ${top + LOGO_H + gap}) scale(${k}) translate(${-bb.x} ${-bb.y})">${tulisan}</g></svg>`;

    const img = await load(b64(komposisi));
    const c = document.createElement("canvas");
    c.width = c.height = SIDE;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, SIDE, SIDE).data;
    const cw = SIDE / COLS, ch = SIDE / ROWS;
    const rows = [];
    for (let y = 0; y < ROWS; y++) {
      let row = "";
      for (let x = 0; x < COLS; x++) {
        let a = 0, r = 0, b = 0, n = 0;
        for (let yy = Math.floor(y * ch); yy < Math.floor((y + 1) * ch); yy++) {
          for (let xx = Math.floor(x * cw); xx < Math.floor((x + 1) * cw); xx++) {
            const i = (yy * SIDE + xx) * 4, al = px[i + 3] / 255;
            a += al; r += px[i] * al; b += px[i + 2] * al; n++;
          }
        }
        const cov = a / n;
        if (cov < 0.06) { row += "."; continue; }
        const lvl = Math.max(1, Math.min(10, Math.ceil(cov * 10)));
        const hangat = r > b; // saffron: merah >> biru; petrol: biru > merah
        row += String.fromCharCode((hangat ? 65 : 97) + lvl - 1);
      }
      rows.push(row);
    }
    return {
      favicon: await png(b64(lambang), 96),
      apple: await png(b64(lambangPenuh), 180),
      grid: rows,
    };
  }, { lambang: LAMBANG, lambangPenuh, logo: LOGO, tulisan, COLS, ROWS, SIDE, LOGO_W, LOGO_H, TEKS_W });

  copyFileSync("scripts/brand/lambang.svg", "assets/img/lambang.svg");
  writeFileSync("assets/img/favicon.png", Buffer.from(out.favicon.split(",")[1], "base64"));
  writeFileSync("assets/img/apple-touch-icon.png", Buffer.from(out.apple.split(",")[1], "base64"));

  const js = readFileSync("assets/js/ascii-logo.js", "utf8");
  const baru = js.replace(/^const GRID = \[.*\];$/m, () => "const GRID = " + JSON.stringify(out.grid) + ";");
  if (baru === js && !js.includes(JSON.stringify(out.grid))) throw new Error("baris GRID di assets/js/ascii-logo.js tidak ditemukan");
  writeFileSync("assets/js/ascii-logo.js", baru);
  const terisi = out.grid.join("").replace(/\./g, "").length;
  console.log(`assets/img/lambang.svg, favicon.png (96), apple-touch-icon.png (180); kisi ASCII ${COLS}x${ROWS}, ${terisi} sel terisi`);
} finally {
  await browser.close();
}
