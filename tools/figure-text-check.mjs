// Figure text check: is the writing inside every reading-page drawing big
// enough to read on a phone?
//
// Why this exists: the reading pages draw their figures as inline SVG with a
// fixed viewBox, and the browser shrinks the whole drawing to fit the column.
// A label set at 21 in a 480-wide viewBox looks fine on a laptop and comes out
// at 13.4 px on a phone (landing-in-fog, Phase 38). Nothing failed, because
// the number in the file is perfectly reasonable; only the product of the font
// size and the scale is small. This does that multiplication for every figure
// and fails below 14 px, the floor Phase 24 set for drawn text.
//
// It is static on purpose: no browser, so it runs in a second. The price is
// that the phone width has to be worked out from the CSS rather than measured.
//
// Where the 307 px comes from. A reading page puts its figures in
// `<section class="frame">`, and museum.css gives .frame the width
// min(1440px, 100vw - 4rem). At a 375 px phone that is 375 - 64 = 311 px. The
// figure is `.hr-fig` (max-width 30rem = 480 px) or `.hr-fig.hr-fig-wide`
// (34rem = 544 px) in how-rockets.css; both caps are wider than 311, so the
// figure fills the frame. The svg is `width: 100%` with a 2 px border on each
// side and border-box sizing, so the drawing itself gets 311 - 4 = 307 px.
// Scale is 307 / viewBox width. Checked against measurements taken in a
// browser at 375: landing-in-fog smallest 23 in 480 -> 14.7 px, shooting-stars
// smallest 22 -> 14.1 px, into-the-wind smallest 24 -> 15.3 px. All three
// match to the tenth.
//
// If the frame, the border or the figure caps change, change PHONE_WIDTH and
// the comment together, and re-measure one page.
//
// Only font-size attributes on <text> and <tspan> are read. A <text> with no
// font-size of its own is reported as a failure, since its size would then
// come from CSS this script does not evaluate.
//
// Run: node tools/figure-text-check.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");

const PHONE = 375;
const FRAME_MARGIN = 64; // 4rem, the .frame gutter in museum.css
const SVG_BORDER = 4; // 2 px each side
const PHONE_WIDTH = PHONE - FRAME_MARGIN - SVG_BORDER; // 307
const MIN_PX = 14;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (e.name.endsWith(".html")) out.push(f);
  }
  return out;
}

const rows = [];
let failures = 0;

for (const file of walk(PUBLIC)) {
  const html = fs.readFileSync(file, "utf8");
  const rel = path.relative(PUBLIC, file).split(path.sep).join("/");
  const figures = html.match(/<figure\b[^>]*class="[^"]*\bhr-fig\b[^"]*"[\s\S]*?<\/figure>/g) || [];
  figures.forEach((fig, i) => {
    const svg = fig.match(/<svg\b[^>]*viewBox="([^"]+)"[^>]*>[\s\S]*?<\/svg>/);
    if (!svg) return;
    const vb = svg[1].trim().split(/[\s,]+/).map(Number);
    const vbWidth = vb[2];
    const sizes = [];
    let missing = 0;
    for (const m of svg[0].matchAll(/<(text|tspan)\b([^>]*)>/g)) {
      const fs_ = m[2].match(/font-size="([\d.]+)"/);
      if (fs_) sizes.push(Number(fs_[1]));
      else if (m[1] === "text") missing++;
    }
    if (!sizes.length && !missing) return;
    const smallest = sizes.length ? Math.min(...sizes) : NaN;
    const px = smallest * (PHONE_WIDTH / vbWidth);
    const bad = missing > 0 || !(px >= MIN_PX);
    if (bad) failures++;
    rows.push({ page: rel + (figures.length > 1 ? " #" + (i + 1) : ""), vbWidth, smallest, px, missing, bad });
  });
}

rows.sort((a, b) => a.px - b.px);
console.log(`Smallest drawn text at ${PHONE} px (drawing ${PHONE_WIDTH} px wide), floor ${MIN_PX} px`);
console.log("page".padEnd(40) + "viewBox  min font  px at 375");
for (const r of rows) {
  console.log(
    (r.bad ? "FAIL  " : "ok    ") + r.page.padEnd(34) +
      String(r.vbWidth).padEnd(9) + String(r.smallest).padEnd(10) + r.px.toFixed(1) +
      (r.missing ? `  (${r.missing} <text> without font-size)` : "")
  );
}
if (!rows.length) {
  console.log("FAIL  no figures found; the pattern has drifted from the pages");
  failures++;
}
console.log(failures ? `${failures} figure(s) below ${MIN_PX} px` : `All ${rows.length} figures at ${MIN_PX} px or more.`);
process.exit(failures ? 1 : 0);
