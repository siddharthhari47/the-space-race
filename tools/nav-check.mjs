// Navigation check: does every page have a way in, and does every link in the
// menu, the wing maps and the footer go somewhere?
//
// Why this exists: the menu had 22 links and a page (military-aircraft) that
// no index linked to at all, and nobody noticed because nothing looked. This
// reads the same three sources a visitor uses (the header menu data, the wing
// map data, the footer) and fails on the things that rot quietly: a dead href,
// a page nothing links to, a page listed twice, a menu that disagrees with its
// own map.
//
// Run: node tools/nav-check.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");

let failures = 0;
const fail = (msg) => {
  failures++;
  console.log("FAIL  " + msg);
};
const ok = (msg) => console.log("ok    " + msg);

const exists = (href) => {
  const clean = href.split("#")[0].split("?")[0];
  return fs.existsSync(path.join(PUBLIC, clean));
};

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (e.name.endsWith(".html")) out.push(f);
  }
  return out;
}

const { NAV_ITEMS } = await import(pathToFileURL(path.join(PUBLIC, "assets/js/components/nav-data.js")).href);
const { SIMULATOR_REGISTRY } = await import(pathToFileURL(path.join(PUBLIC, "assets/js/simulators/registry.js")).href);
const wingMap = JSON.parse(fs.readFileSync(path.join(PUBLIC, "assets/data/wing-map.json"), "utf8"));
const footerSrc = fs.readFileSync(path.join(PUBLIC, "assets/js/components/site-footer.js"), "utf8");
const footerHrefs = [...footerSrc.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]);

// ---------- 1. Menu structure and hrefs ----------
const menuTop = [];
const menuDropdown = {}; // item id -> hrefs inside its dropdown (not the overview)
const menuAll = [];
for (const item of NAV_ITEMS) {
  menuTop.push(item.href);
  menuAll.push(item.href);
  if (item.groups && item.children) fail(`menu item ${item.id} has both groups and children`);
  const inside = [];
  if (item.overview) {
    menuAll.push(item.overview.href);
    if (item.overview.href !== item.href) fail(`menu item ${item.id}: "Wing map" should be the wing index (${item.href})`);
  }
  for (const g of item.groups || []) {
    if (!g.label || !g.items || !g.items.length) fail(`menu item ${item.id}: group needs a label and items`);
    for (const c of g.items) {
      if (c.items || c.children || c.groups) fail(`menu item ${item.id}: ${c.label} nests deeper than two levels`);
      inside.push(c.href);
    }
  }
  for (const c of item.children || []) {
    if (c.items || c.children || c.groups) fail(`menu item ${item.id}: ${c.label} nests deeper than two levels`);
    inside.push(c.href);
  }
  inside.forEach((h) => menuAll.push(h));
  menuDropdown[item.id] = inside;
  const dup = inside.filter((h, i) => inside.indexOf(h) !== i);
  if (dup.length) fail(`menu item ${item.id} lists ${[...new Set(dup)].join(", ")} twice`);
}
const topLabels = NAV_ITEMS.map((i) => i.label).join(", ");
if (topLabels !== "Space Lab, Flight Lab, Vehicles, Simulators, Timeline, Blog, About") fail(`top level is "${topLabels}"`);
else ok(`top level: ${topLabels}`);
if (NAV_ITEMS.length > 7) fail(`the menu has ${NAV_ITEMS.length} top-level items; the limit is 7`);
// Every word on the bar is a real link, and a wing's list opens on click only.
for (const i of NAV_ITEMS) if (!i.href || i.href === "#") fail(`top-level item ${i.id} has no page to go to`);
// Eight links is about the most a reader scans without losing their place; the limit was 10 until Phase 33.
for (const i of NAV_ITEMS) for (const g of i.groups || []) if (g.items.length > 8) fail(`${i.id}: group "${g.label}" has ${g.items.length} links; keep a group to 8 or fewer`);
{
  const css = fs.readFileSync(path.join(PUBLIC, "assets/css/style.css"), "utf8");
  if (/\.nav-item[^{,]*:hover[^{,]*\.nav-dropdown/.test(css)) fail("style.css opens a nav drop-down on :hover; lists must open on click or tap only");
  else ok("no hover rule opens a nav drop-down");
  const header = fs.readFileSync(path.join(PUBLIC, "assets/js/components/site-header.js"), "utf8");
  if (!/class="nav-link" href=/.test(header)) fail("site-header.js: a wing name must be a link (class nav-link)");
  if (!/>Menu</.test(header)) fail("site-header.js: the phone menu button needs the visible word Menu");
  if (!/nav-close/.test(header)) fail("site-header.js: the phone drawer needs a visible Close menu button");
}
if (NAV_ITEMS.some((i) => i.href.startsWith("/engineering-lab"))) fail("Engineering Lab belongs in the footer, not the menu");

// ---------- 2. Wing map data ----------
const seen = new Map();
const mapByWing = {};
for (const [wing, w] of Object.entries(wingMap.wings)) {
  mapByWing[wing] = [];
  const groupIds = new Set(w.groups.map((g) => g.id));
  for (const g of w.groups) {
    if (!g.label || !g.note || !(g.span >= 1 && g.span <= 12)) fail(`${wing}/${g.id}: group needs label, note and span 1-12`);
  }
  for (const p of w.pages) {
    mapByWing[wing].push(p.href);
    for (const k of ["title", "href", "desc", "group", "kind"]) if (!p[k]) fail(`${wing}: ${p.href || p.title} has no ${k}`);
    if (!groupIds.has(p.group)) fail(`${wing}: ${p.href} is in unknown group "${p.group}"`);
    if (!wingMap.kinds[p.kind]) fail(`${wing}: ${p.href} has unknown kind "${p.kind}"`);
    if (!Array.isArray(p.vehicles)) fail(`${wing}: ${p.href} needs a vehicles array (may be empty)`);
    if (p.desc && p.desc.length > 130) fail(`${wing}: ${p.href} description is ${p.desc.length} characters; keep it to one line`);
    if (!exists(p.href)) fail(`wing-map.json: ${p.href} does not exist under public/`);
    if (seen.has(p.href)) fail(`wing-map.json lists ${p.href} twice (${seen.get(p.href)} and ${wing})`);
    seen.set(p.href, wing);
  }
  groupIds.forEach((id) => {
    if (!w.pages.some((p) => p.group === id)) fail(`${wing}: group "${id}" is empty`);
  });
}
if (!failures) ok(`wing-map.json: ${seen.size} pages, no duplicates`);

// ---------- 3. Every href that is written down exists ----------
const written = [...menuAll, ...footerHrefs, ...seen.keys()];
const missing = [...new Set(written)].filter((h) => !exists(h));
missing.forEach((h) => fail(`href does not exist: ${h}`));
if (!missing.length) ok(`${new Set(written).size} distinct menu, map and footer hrefs all exist`);

// ---------- 4. Menu and wing map agree ----------
const wingToMenu = { space: "space-lab", aircraft: "flight-lab" };
for (const [wing, id] of Object.entries(wingToMenu)) {
  // Vehicle dashboards sit in a "Vehicles" group in the menu but are not pages
  // of the wing, so they are not on its map; section 4b checks that group.
  const inMenu = new Set(menuDropdown[id].filter((h) => !h.startsWith("/vehicles/")));
  const inMap = new Set(mapByWing[wing]);
  for (const h of inMap) if (!inMenu.has(h)) fail(`${h} is on the ${wing} map but not in the ${id} menu`);
  for (const h of inMenu) if (!inMap.has(h)) fail(`${h} is in the ${id} menu but not on the ${wing} map`);
}
// Each wing's menu groups and its wing-map groups carry the same names in the
// same order. This used to demand that the two wings also share one set of
// group names ("Read and learn" / "Play and try"). That is gone on purpose: a
// wing's reading list outgrew 10 links (the limit is now 8), so each wing now splits it into its own
// topic groups, and a name that fits Space ("Earth, sky and Moon") does not fit
// Flight. The 8-link limit per group, menu == map per wing, and one listing
// per page are all still enforced above and below.
for (const [wing, id] of Object.entries(wingToMenu)) {
  const menuNames = (NAV_ITEMS.find((i) => i.id === id).groups || []).map((g) => g.label).join(" | ");
  const mapNames = wingMap.wings[wing].groups.map((g) => g.label).join(" | ");
  if (menuNames !== mapNames) fail(`${id}: menu groups "${menuNames}" differ from wing-map groups "${mapNames}"`);
}
// ---------- 4b. Vehicles is a top-level link to the atlas ----------
// The dashboards are listed on the atlas, not in the menu. The atlas has its
// own place on the bar, so the wings no longer carry a one-link Vehicles group.
// Every dashboard must still be on the atlas, so none is left without a way in.
const vehicleIndex = JSON.parse(fs.readFileSync(path.join(PUBLIC, "assets/data/vehicles/index.json"), "utf8"));
{
  const v = NAV_ITEMS.find((i) => i.id === "vehicles");
  if (!v || v.href !== "/vehicles/index.html") fail("the bar needs a Vehicles link to /vehicles/index.html");
  else ok("Vehicles is a top-level link to the atlas");
  for (const id of Object.values(wingToMenu)) {
    const group = (NAV_ITEMS.find((i) => i.id === id).groups || []).find((g) => g.label === "Vehicles");
    if (group) fail(`${id} menu still has a Vehicles group; the atlas is on the bar`);
  }
}
{
  const atlas = fs.readFileSync(path.join(PUBLIC, "vehicles/index.html"), "utf8");
  for (const v of vehicleIndex.vehicles) if (!atlas.includes(v.href)) fail(`${v.href} is not linked from vehicles/index.html`);
}

// ---------- 4c. The homepage has a plain "Start here" card for every section ----------
{
  const home = fs.readFileSync(path.join(PUBLIC, "index.html"), "utf8");
  const block = (home.match(/<nav class="start-here"[\s\S]*?<\/nav>/) || [""])[0];
  if (!block) fail("index.html has no Start here cards");
  for (const h of ["/space-lab/index.html", "/flight-lab/index.html", "/playground/index.html", "/vehicles/index.html", "/timeline/index.html", "/blog/index.html"])
    if (!block.includes(`href="${h}"`)) fail(`the homepage Start here cards do not link to ${h}`);
  if (block) ok("homepage Start here cards reach every wing hub, the atlas, simulators, timeline and blog");
}

// Every page in a wing's folder is on that wing's map.
for (const [wing, folder] of [["space", "space-lab"], ["aircraft", "flight-lab"]]) {
  for (const f of walk(path.join(PUBLIC, folder))) {
    const href = "/" + path.relative(PUBLIC, f).split(path.sep).join("/");
    if (href.endsWith("/index.html")) continue;
    if (!mapByWing[wing].includes(href)) fail(`${href} is in ${folder}/ but not on the ${wing} map`);
  }
}

// ---------- 5. The two wing index pages use the map, not a card list ----------
for (const [wing, file] of [["space", "space-lab/index.html"], ["aircraft", "flight-lab/index.html"]]) {
  const html = fs.readFileSync(path.join(PUBLIC, file), "utf8");
  if (!html.includes(`<wing-map data-wing="${wing}">`)) fail(`${file} has no <wing-map data-wing="${wing}">`);
  if (/class="rooms\b/.test(html)) fail(`${file} still has the flat room cards`);
  if (!html.includes("/timeline/index.html")) fail(`${file} does not link to the timeline (the timeline is out of the menu, so the wings must reach it)`);
  if (!html.includes("wing-map.css")) fail(`${file} does not load wing-map.css`);
}

// ---------- 6. Timeline pages read as one section ----------
for (const [file, other] of [["timeline/index.html", "rocket-development.html"], ["timeline/rocket-development.html", "index.html"]]) {
  const html = fs.readFileSync(path.join(PUBLIC, file), "utf8");
  if (!/class="section-tabs"/.test(html) || !html.includes(`href="${other}"`)) fail(`${file} has no tab bar linking to ${other}`);
}

// ---------- 7. Playground ----------
const pg = fs.readFileSync(path.join(PUBLIC, "playground/index.html"), "utf8");
if (/Every interactive simulation/i.test(pg)) fail("playground/index.html still claims it lists every simulation");
if (!/<h1>Simulators<\/h1>/.test(pg)) fail("playground/index.html heading should say Simulators");
const registryPages = [];
for (const [id, meta] of Object.entries(SIMULATOR_REGISTRY)) {
  if (meta.page) registryPages.push(meta.page);
  if (meta.page && !exists(meta.page)) fail(`registry ${id}: page ${meta.page} does not exist`);
  for (const r of meta.alsoIn || []) {
    if (!exists(r.page)) {
      fail(`registry ${id}: alsoIn page ${r.page} does not exist`);
      continue;
    }
    const room = fs.readFileSync(path.join(PUBLIC, r.page), "utf8");
    if (!room.includes(`<simulation-container type="${id}"`)) fail(`registry ${id} says it is also inside ${r.label}, but ${r.page} does not embed it`);
  }
}
// Every standalone simulator page that embeds a simulator is on the Playground.
for (const f of walk(path.join(PUBLIC, "playground"))) {
  const href = "/" + path.relative(PUBLIC, f).split(path.sep).join("/");
  if (href.endsWith("/index.html")) continue;
  if (!registryPages.includes(href)) fail(`${href} is not in the simulator registry, so the Simulators page cannot list it`);
}

// ---------- 8. Every page has a way in ----------
// Reachable means: in the header menu (two levels at most), on a wing map, in
// the footer, or listed on the Simulators page (which is built from the
// registry, so its cards are one click below a top-level menu item).
const reachable = new Set([...menuAll, ...seen.keys(), ...footerHrefs, ...registryPages]);
// Pages that are deliberately not in the navigation: the homepage and the
// reference pages have their own entry points, blog posts hang off the blog
// index, and the timeline pages are reached from the wings and from each other
// (section 5 and 6 above). event.html is a template filled by a query string.
const exempt = (href) =>
  href === "/index.html" ||
  href === "/references/index.html" ||
  href === "/about/index.html" ||
  href.startsWith("/blog/") ||
  href.startsWith("/timeline/") ||
  /404/.test(href);
// A dashboard is reached through the atlas, which section 4b checks links every
// one of them, so the atlas counts as a way in for /vehicles/ pages.
for (const v of vehicleIndex.vehicles) reachable.add(v.href);
const orphans = [];
for (const f of walk(PUBLIC)) {
  const href = "/" + path.relative(PUBLIC, f).split(path.sep).join("/");
  if (exempt(href)) continue;
  if (!reachable.has(href)) orphans.push(href);
}
orphans.forEach((h) => fail(`no way in from the menu, a wing map or the footer: ${h}`));
if (!orphans.length) ok("every page is reachable from the menu, a wing map, the footer or the Simulators page");

console.log("");
if (failures) {
  console.log(`${failures} nav check(s) failed.`);
  process.exit(1);
}
console.log("All nav checks passed.");
