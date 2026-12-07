// Renders both wing maps with the real component code under plain Node (the
// render is a pure function, no DOM) and checks the markup that screen readers
// and the keyboard depend on: a real list, one link per page, a name on every
// link, and the groups the page promises.
//
// Run: node tools/wing-map-check.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const P = path.join(ROOT, "public");
const { renderWingMap } = await import(pathToFileURL(path.join(P, "assets/js/components/wing-map.js")).href);
const data = JSON.parse(fs.readFileSync(path.join(P, "assets/data/wing-map.json"), "utf8"));

let failures = 0;
const check = (cond, msg) => {
  if (!cond) {
    failures++;
    console.log("FAIL  " + msg);
  }
};
const count = (s, re) => (s.match(re) || []).length;

const expectGroups = {
  space: ["Earth, sky and Moon", "Rockets and spacecraft", "Play and try"],
  aircraft: ["Flying in plain words", "Kinds of aircraft", "Play and try", "3D models"],
};

for (const wing of ["space", "aircraft"]) {
  const pages = data.wings[wing].pages;
  const html = renderWingMap(data, wing);
  check(html.length > 0, `${wing}: nothing rendered`);
  check(count(html, /<a class="wm-node"/g) === pages.length, `${wing}: ${count(html, /<a class="wm-node"/g)} links for ${pages.length} pages`);
  check(!/undefined|NaN|\[object/.test(html), `${wing}: undefined/NaN/[object in output`);
  const opens = count(html, /<ul[ >]/g);
  const closes = count(html, /<\/ul>/g);
  check(opens === closes, `${wing}: unbalanced ul (${opens} open, ${closes} close)`);
  check(count(html, /<li[ >]/g) === count(html, /<\/li>/g), `${wing}: unbalanced li`);
  for (const g of expectGroups[wing]) check(html.includes(`>${g}</h3>`), `${wing}: missing region heading "${g}"`);
  // Every link carries a visible name; the shape and number are decoration.
  for (const m of html.matchAll(/<span class="wm-name">([^<]*)<\/span>/g)) check(m[1].trim().length > 0, `${wing}: empty link name`);
  check(count(html, /aria-hidden="true"/g) >= pages.length, `${wing}: decorative marks should be aria-hidden`);
  // Titles with an ampersand must come out escaped.
  check(!/&(?!amp;|lt;|gt;|quot;)/.test(html.replace(/&hellip;/g, "")), `${wing}: unescaped ampersand`);
  // Each region's ul is labelled by its heading.
  for (const m of html.matchAll(/aria-labelledby="([^"]+)"/g)) check(html.includes(`id="${m[1]}"`), `${wing}: aria-labelledby ${m[1]} has no target`);
  console.log(`ok    ${wing}: ${pages.length} links, ${count(html, /class="wm-region"/g)} regions`);
}
check(renderWingMap(data, "nowhere") === "", "an unknown wing should render nothing");

console.log("");
if (failures) {
  console.log(`${failures} wing-map check(s) failed.`);
  process.exit(1);
}
console.log("All wing-map checks passed.");
