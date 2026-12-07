// References check: do the links between the reading pages, the glossary and
// the References page still land on something?
//
// Why this exists: every reading page ends its claims in a section of
// references/index.html, and the glossary (space-lab/words.html) links to both
// that page and, from other pages, to its own entries. Merging glossary words
// (Phase 33, Phase 41) or renaming a references section can leave a link that
// opens the right page but scrolls nowhere, and nothing fails. The page looks
// fine; the reader just lands at the top. This reads every link and checks that
// the id it names is on the page it names.
//
// It checks three things:
//   (a) every link anywhere in public/ to references/index.html#X points at an
//       id that exists on the References page;
//   (b) every link to words.html#X points at an id that exists on the glossary
//       (merged words keep their old id as an empty <span id=...>, so an old
//       link still counts as live);
//   (c) every reading page listed in nav-data.js under the Space Lab groups
//       "Earth, sky and Moon" and "Rockets and spacecraft", or the Flight Lab
//       group "Flying in plain words", links to a references section. A page
//       with factual claims and no way to see where they come from is the gap
//       Phase 29 to 40 closed one page at a time; this keeps it closed. The
//       glossary itself is exempt, since its entries carry their own source
//       lines.
//
// The other way round is not checked, on purpose: references sections with no
// incoming anchor link (vehicle-*, space-lab-expansion and so on) are allowed,
// because they back pages that link the References page as a whole, not one
// section. Phase 35 went through them and every one backs a live page.
//
// It is static: no browser, so it runs in a second.
//
// Run: node tools/references-check.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (e.name.endsWith(".html")) out.push(f);
  }
  return out;
}

function idsOf(file) {
  const html = fs.readFileSync(file, "utf8");
  return new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
}

const refIds = idsOf(path.join(PUBLIC, "references", "index.html"));
const wordIds = idsOf(path.join(PUBLIC, "space-lab", "words.html"));

const problems = [];
let refLinks = 0;
let wordLinks = 0;

const pages = walk(PUBLIC);
for (const file of pages) {
  const html = fs.readFileSync(file, "utf8");
  const rel = path.relative(PUBLIC, file).split(path.sep).join("/");
  for (const m of html.matchAll(/href="[^"#]*references\/index\.html#([^"]+)"/g)) {
    refLinks++;
    if (!refIds.has(m[1])) problems.push(`${rel}: references/index.html#${m[1]} has no such id`);
  }
  for (const m of html.matchAll(/href="[^"#]*words\.html#([^"]+)"/g)) {
    wordLinks++;
    if (!wordIds.has(m[1])) problems.push(`${rel}: words.html#${m[1]} has no such id`);
  }
}

const nav = await import(pathToFileURL(path.join(PUBLIC, "assets/js/components/nav-data.js")).href);
const WANTED = {
  "space-lab": ["Earth, sky and Moon", "Rockets and spacecraft"],
  "flight-lab": ["Flying in plain words"],
};
let readingPages = 0;
for (const wing of nav.NAV_ITEMS) {
  for (const label of WANTED[wing.id] || []) {
    const group = (wing.groups || []).find((g) => g.label === label);
    if (!group) {
      problems.push(`nav-data.js: ${wing.id} has no group "${label}"`);
      continue;
    }
    for (const item of group.items) {
      if (item.href.endsWith("/words.html")) continue;
      const file = path.join(PUBLIC, item.href);
      if (!fs.existsSync(file)) {
        problems.push(`nav-data.js: ${item.href} does not exist`);
        continue;
      }
      readingPages++;
      const html = fs.readFileSync(file, "utf8");
      if (!/href="[^"#]*references\/index\.html(#[^"]*)?"/.test(html)) {
        problems.push(`${item.href} ("${label}") has no link to a references section`);
      }
    }
  }
}

console.log(
  `references-check: ${pages.length} pages scanned, ${refLinks} references links, ` +
    `${wordLinks} glossary links, ${readingPages} reading pages checked.`
);
if (problems.length) {
  for (const p of problems) console.log("FAIL " + p);
  process.exit(1);
}
console.log("All checks passed.");
