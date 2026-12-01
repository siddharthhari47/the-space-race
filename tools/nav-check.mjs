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
if (topLabels !== "Space Lab, Flight Lab, Simulators, Blog, About") fail(`top level is "${topLabels}"`);
else ok(`top level: ${topLabels}`);
if (NAV_ITEMS.length > 6) fail(`the menu has ${NAV_ITEMS.length} top-level items; the limit is 6`);
if (NAV_ITEMS.some((i) => /timeline/i.test(i.label) || i.href.startsWith("/timeline"))) fail("Timeline must stay out of the menu (see nav-data.js)");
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
// ---------- 4b. Each wing menu's Vehicles group matches the vehicle list ----------
const vehicleIndex = JSON.parse(fs.readFileSync(path.join(PUBLIC, "assets/data/vehicles/index.json"), "utf8"));
for (const [wing, id] of Object.entries(wingToMenu)) {
  const item = NAV_ITEMS.find((i) => i.id === id);
  const group = (item.groups || []).find((g) => g.label === "Vehicles");
  const want = vehicleIndex.vehicles.filter((v) => v.wing === wing).map((v) => v.href).sort();
  const got = group ? group.items.map((c) => c.href).filter((h) => h !== "/vehicles/index.html").sort() : [];
  if (want.length && !group) fail(`${id} menu has no Vehicles group, but ${want.length} vehicle(s) belong to it`);
  else if (JSON.stringify(want) !== JSON.stringify(got)) fail(`${id} Vehicles group is [${got}] but vehicles/index.json says [${want}]`);
  else ok(`${id} menu Vehicles group matches vehicles/index.json (${want.length})`);
}
// The atlas is reached from each wing's Vehicles group, not a top-level item.
for (const id of Object.values(wingToMenu)) {
  const group = (NAV_ITEMS.find((i) => i.id === id).groups || []).find((g) => g.label === "Vehicles");
  if (group && group.items[0]?.href !== "/vehicles/index.html") fail(`${id} Vehicles group should start with "All vehicles"`);
}

// Space Lab's Vehicles group: "All vehicles", then the dashboards in the order of
// vehicles/index.json (Phase 10 added Saturn V, Hubble and Webb after the ISS).
{
  const group = (NAV_ITEMS.find((i) => i.id === "space-lab").groups || []).find((g) => g.label === "Vehicles");
  const got = group ? group.items.map((c) => c.href) : [];
  const want = ["/vehicles/index.html", ...vehicleIndex.vehicles.filter((v) => v.wing === "space").map((v) => v.href)];
  if (JSON.stringify(got) !== JSON.stringify(want)) fail(`Space Lab Vehicles group is [${got}] but should be [${want}]`);
  for (const h of ["/vehicles/saturn-v.html", "/vehicles/hubble.html", "/vehicles/jwst.html"]) {
    if (!got.includes(h)) fail(`Space Lab Vehicles group is missing ${h}`);
  }
  if (got.length === want.length) ok(`Space Lab Vehicles group lists All vehicles and ${want.length - 1} dashboards in order`);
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
