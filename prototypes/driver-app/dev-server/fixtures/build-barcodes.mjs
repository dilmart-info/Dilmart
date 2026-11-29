import { mkdirSync, writeFileSync } from "node:fs";

import { fileURLToPath } from "node:url";

export const PATTERNS = ["212222","222122","222221","121223","121322","131222","122213","122312","132212","221213","221312","231212","112232","122132","122231","113222","123122","123221","223211","221132","221231","213212","223112","312131","311222","321122","321221","312212","322112","322211","212123","212321","232121","111323","131123","131321","112313","132113","132311","211313","231113","231311","112133","112331","132131","113123","113321","133121","313121","211331","231131","213113","213311","213131","311123","311321","331121","312113","312311","332111","314111","221411","431111","111224","111422","121124","121421","141122","141221","112214","112412","122114","122411","142112","142211","241211","221114","413111","241112","134111","111242","121142","121241","114212","124112","124211","411212","421112","421211","212141","214121","412121","111143","111341","131141","114113","114311","411113","411311","113141","114131","311141","411131","211412","211214","211232","2331112"];

function svg(text) {
  const values = [104, ...[...text].map((char) => char.charCodeAt(0) - 32)];
  const sum = values.reduce((total, value, index) => total + value * (index === 0 ? 1 : index), 0);
  values.push(sum % 103, 106);
  const modules = values.map((value) => PATTERNS[value]).join("");
  const quiet = 10;
  // Symbol width is the sum of element widths (11 modules per symbol, 13 for stop),
  // not the element count. Using the count clipped the right third of every symbol.
  const span = [...modules].reduce((total, width) => total + Number(width), 0);
  let x = quiet;
  let bars = "";
  for (let index = 0; index < modules.length; index += 1) {
    const width = Number(modules[index]);
    if (index % 2 === 0) bars += `<rect x="${x}" y="0" width="${width}" height="90"/>`;
    x += width;
  }
  const total = span + quiet * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} 118" width="${total * 3}" height="180" role="img"><rect width="100%" height="100%" fill="#fff"/>${bars}<text x="${total / 2}" y="110" text-anchor="middle" font-family="monospace" font-size="12">${text}</text></svg>`;
}

const codes = ["DM-P-2048", "DM-P-2049", "DM-P-2050"];
const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <title>رموز طرود تطوير DilMart</title>
  <style>body{font-family:sans-serif;background:#fff;color:#111;margin:24px}section{margin:24px 0;padding:16px;border:1px solid #ccc}svg{background:#fff}</style>
</head>
<body>
  <h1>رموز تجريبية لكاميرا التطوير</h1>
  <p>هذه الرموز اصطناعية. ليست طروداً حقيقية ولا تفتح أي خدمة إنتاج.</p>
  ${codes.map((code) => `<section><h2>${code}</h2>${svg(code)}</section>`).join("\n  ")}
</body>
</html>
`;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  mkdirSync(new URL(".", import.meta.url), { recursive: true });
  writeFileSync(new URL("./synthetic-barcodes.html", import.meta.url), html);
  console.log("synthetic-barcodes.html");
}
