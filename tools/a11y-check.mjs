// Static accessibility check over dist/*.html (and its sub-folders).
//
// Why static: it runs in a second, needs no browser, and catches the faults
// that come back most often when a page is copied from another one. What it
// cannot see is anything a script draws after load, so the colour contrast,
// focus outline and canvas-label checks in Phase 51 were run in headless
// Chrome and are not repeated here.
//
// What it checks, per built page:
//   * <html lang="en"> is present
//   * every <img> has an alt attribute (alt="" is allowed: it marks a
//     decorative picture)
//   * exactly one <h1>
//   * no skipped heading levels (h2 straight to h4, or h1 straight to h3)
//   * every <canvas> has an aria-label, or sits inside an element that does,
//     or inside aria-hidden content
// And once, for the whole site: a :focus-visible rule exists in
// assets/css/style.css, and a prefers-reduced-motion guard exists there too.
//
// Custom elements that write their own headings are counted at the level
// they render, because the source of a page says <section-header> and the
// browser says <h2>. Keep the table below in step with public/assets/js/
// components when a component changes its heading.
//
// Run: node tools/a11y-check.mjs   (after npm run build)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
if (!fs.existsSync(root)) {
  console.error("dist/ is missing. Run npm run build first.");
  process.exit(2);
}

// Heading level each component renders. A function gets the tag's attributes.
const COMPONENT_HEADINGS = {
  "section-header": () => [2],
  "info-card": (a) => [/level\s*=\s*"2"/.test(a) ? 2 : 3],
  "interactive-card": () => [3],
  "mission-card": () => [3],
  "timeline-event": (a) => [/level\s*=\s*"2"/.test(a) ? 2 : 3],
  "site-footer": () => [2],
  // The vehicle pages carry their own h1; the dashboard adds h2 sections.
  "vehicle-dashboard": () => [2],
};

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (dir === root && ["assets", "models", "draco", "textures"].includes(e.name)) continue;
      walk(f, out);
    } else if (e.name.endsWith(".html")) out.push(f);
  }
  return out;
}

// Pages whose single <h1> is written by a script after load, so the static
// HTML has none. timeline/event.html fills the title from the event's data.
const SCRIPT_H1 = new Set(["timeline/event.html"]);

const problems = [];
const fail = (page, msg) => problems.push(`${page}: ${msg}`);

function stripNonContent(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");
}

const pages = walk(root);
for (const file of pages) {
  const page = path.relative(root, file).split(path.sep).join("/");
  const html = stripNonContent(fs.readFileSync(file, "utf8"));

  if (!/<html\b[^>]*\blang\s*=\s*["']en["']/i.test(html)) fail(page, 'missing <html lang="en">');

  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    if (!/\balt\s*=/.test(m[0])) fail(page, `<img> without alt: ${m[0].slice(0, 80)}`);
  }

  // Headings in document order: plain <hN> tags and the components above.
  const found = [];
  const re = /<(h[1-6])\b[^>]*>|<(section-header|info-card|interactive-card|mission-card|timeline-event|site-footer|vehicle-dashboard)\b([^>]*)>/gi;
  for (const m of html.matchAll(re)) {
    if (m[1]) found.push(+m[1][1]);
    else for (const l of COMPONENT_HEADINGS[m[2].toLowerCase()](m[3] || "")) found.push(l);
  }
  const h1s = found.filter((l) => l === 1).length;
  const wantH1 = SCRIPT_H1.has(page) ? 0 : 1;
  if (h1s !== wantH1) fail(page, `${h1s} <h1> (want ${wantH1})`);
  for (let i = 1; i < found.length; i++) {
    if (found[i] > found[i - 1] + 1) {
      fail(page, `heading jumps from h${found[i - 1]} to h${found[i]}`);
      break;
    }
  }

  // Canvases: a label on the canvas, on an ancestor, or hidden from readers.
  // Walk the tags with a small stack so "inside" means inside.
  const stack = [];
  const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
  for (const m of html.matchAll(/<(\/?)([a-z][a-z0-9-]*)\b([^>]*)>/gi)) {
    const [, closing, tag, attrs] = m;
    const name = tag.toLowerCase();
    if (closing) {
      for (let i = stack.length - 1; i >= 0; i--) if (stack[i].name === name) { stack.length = i; break; }
      continue;
    }
    if (name === "canvas") {
      const labelled = /\baria-label(ledby)?\s*=/.test(attrs) || /aria-hidden\s*=\s*"true"/.test(attrs) ||
        stack.some((s) => s.labelled);
      if (!labelled) fail(page, `<canvas${/\bid="([^"]*)"/.test(attrs) ? " id=" + RegExp.$1 : ""}> has no aria-label`);
    }
    if (!VOID.has(name) && !/\/\s*$/.test(attrs)) {
      stack.push({ name, labelled: /\baria-label(ledby)?\s*=/.test(attrs) || /aria-hidden\s*=\s*"true"/.test(attrs) });
    }
  }
}

// Site-wide rules, read from the shared stylesheet.
const css = fs.readFileSync(path.join(root, "assets/css/style.css"), "utf8");
if (!/:focus-visible\s*\{[^}]*outline\s*:\s*[2-9]px/.test(css)) {
  fail("assets/css/style.css", "no shared :focus-visible rule with an outline of 2px or more");
}
if (!/prefers-reduced-motion\s*:\s*reduce/.test(css)) {
  fail("assets/css/style.css", "no prefers-reduced-motion guard");
}

if (problems.length) {
  console.log(`a11y-check: ${problems.length} problem(s) in ${pages.length} pages`);
  for (const p of problems) console.log("  " + p);
  process.exit(1);
}
console.log(`a11y-check: ${pages.length} pages, no problems.`);
