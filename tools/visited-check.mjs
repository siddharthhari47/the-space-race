// Checks the "visited" dots: the storage helpers (public/assets/js/systems/visited.js)
// and the page wiring (components/visited-dots.js), under plain Node with small
// stand-ins for storage and for the page's links.
//
// What matters most here is that nothing about the dots can break a page: a
// blocked, full or corrupt localStorage must give no dots and no error.
//
// Run: node tools/visited-check.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const P = path.join(ROOT, "public");
const load = (rel) => import(pathToFileURL(path.join(P, rel)).href);
const V = await load("assets/js/systems/visited.js");
const D = await load("assets/js/components/visited-dots.js");

let failures = 0;
const ok = (msg) => console.log("ok    " + msg);
const fail = (msg) => {
  failures++;
  console.log("FAIL  " + msg);
};
const check = (cond, pass, bad) => (cond ? ok(pass) : fail(bad || pass));

// ---------- 1. Paths ----------
const BASE = "https://example.test/space-lab/index.html";
const same = (a, b, what) => check(V.pathOf(a, BASE) === b, `${what}: ${a} -> ${b}`, `${what}: ${a} gave ${V.pathOf(a, BASE)}, wanted ${b}`);
same("/space-lab/rockets.html", "/space-lab/rockets.html", "root-relative");
same("rockets.html", "/space-lab/rockets.html", "relative");
same("../vehicles/hubble.html#sources", "/vehicles/hubble.html", "hash dropped");
same("/timeline/rocket-development.html?x=1#falcon-2017", "/timeline/rocket-development.html", "query and hash dropped");
same("https://example.test/about/", "/about/index.html", "trailing slash is index.html");
same("/", "/index.html", "the root is index.html");
same("https://example.test/blog/index.html", "/blog/index.html", "absolute, same origin");
check(V.pathOf("https://other.test/blog/index.html", BASE) === null, "another origin is not a page of this site");
check(V.pathOf("mailto:a@b.c", BASE) === null, "mailto: is not a page");
check(V.pathOf("javascript:alert(1)", BASE) === null, "javascript: is not a page");

// ---------- 2. Stored text ----------
check(JSON.stringify(V.parse(null)) === "[]", "no stored value is an empty list");
check(JSON.stringify(V.parse("not json")) === "[]", "unparseable text is an empty list");
check(JSON.stringify(V.parse('{"a":1}')) === "[]", "a stored object is an empty list");
check(JSON.stringify(V.parse('["/a.html",3,null,"b.html","/c.html"]')) === '["/a.html","/c.html"]', "only strings that start with / are kept");
{
  const long = Array.from({ length: V.MAX_PATHS + 50 }, (_, i) => `/p${i}.html`);
  const got = V.parse(JSON.stringify(long));
  check(got.length === V.MAX_PATHS && got.at(-1) === `/p${V.MAX_PATHS + 49}.html`, `a stored list is cut to the newest ${V.MAX_PATHS}`);
  const next = V.withPath(long.slice(0, V.MAX_PATHS), "/new.html");
  check(next.length === V.MAX_PATHS && next.at(-1) === "/new.html" && !next.includes("/p0.html"), "adding one drops the oldest");
  const again = V.withPath(["/a.html", "/b.html"], "/a.html");
  check(JSON.stringify(again) === '["/b.html","/a.html"]', "a repeat visit moves the path to the end and is not stored twice");
}

// ---------- 3. Storage that works, and storage that does not ----------
const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), m };
};
{
  const s = memory();
  V.recordVisit(s, "/a.html");
  V.recordVisit(s, "/b.html");
  check(JSON.stringify(V.loadVisited(s)) === '["/a.html","/b.html"]', "visits are saved and read back in order");
}
{
  const s = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  let threw = false;
  let list;
  try {
    list = V.recordVisit(s, "/a.html");
    V.loadVisited(s);
  } catch (e) {
    threw = true;
  }
  check(!threw, "storage that throws on every call raises nothing");
  check(JSON.stringify(list) === '["/a.html"]', "and the visit is still returned for this page view");
}
{
  const s = {
    getItem: () => '["/a.html"]',
    setItem: () => {
      throw new Error("QuotaExceededError");
    },
  };
  let threw = false;
  try {
    V.recordVisit(s, "/b.html");
  } catch (e) {
    threw = true;
  }
  check(!threw, "a full storage (setItem throws) raises nothing");
}
check(JSON.stringify(V.loadVisited(null)) === "[]" && JSON.stringify(V.recordVisit(null, "/a.html")) === '["/a.html"]', "no storage at all raises nothing");
{
  // Safari with site data blocked and Chrome with cookies blocked throw on the
  // window.localStorage getter itself, not on a method call.
  const had = Object.getOwnPropertyDescriptor(globalThis, "window");
  const win = {};
  Object.defineProperty(win, "localStorage", {
    get() {
      throw new Error("SecurityError");
    },
  });
  globalThis.window = win;
  let got;
  let threw = false;
  try {
    got = V.browserStorage();
  } catch (e) {
    threw = true;
  }
  check(!threw && got === null, "a throwing window.localStorage getter gives null, not an error");
  if (had) Object.defineProperty(globalThis, "window", had);
  else delete globalThis.window;
}

// ---------- 4. The page side, with stand-in links ----------
function link(href) {
  const attrs = new Map([["href", href]]);
  return {
    html: "",
    getAttribute: (n) => attrs.get(n) ?? null,
    hasAttribute: (n) => attrs.has(n),
    setAttribute: (n, v) => void attrs.set(n, v),
    insertAdjacentHTML(where, h) {
      if (where === "beforeend") this.html += h;
    },
  };
}
const rootOf = (links) => ({ querySelectorAll: () => links });
const LOC = { href: "https://example.test/space-lab/rockets.html" };

{
  const s = memory();
  s.setItem(V.KEY, JSON.stringify(["/space-lab/satellites.html", "/vehicles/hubble.html", "/space-lab/rockets.html", "/blog/index.html"]));
  D.recordThisPage(LOC, s);
  const links = {
    seen: link("/space-lab/satellites.html"),
    seenRel: link("satellites.html"),
    seenHash: link("../vehicles/hubble.html#sources"),
    here: link("/space-lab/rockets.html"),
    unseen: link("/space-lab/cubesats.html"),
    other: link("https://other.test/blog/index.html"),
    frag: link("#top"),
    blog: link("/blog/"),
  };
  const root = rootOf(Object.values(links));
  D.markVisited(root, LOC);
  const dotted = (l) => l.hasAttribute("data-visited");
  check(dotted(links.seen) && dotted(links.seenRel) && dotted(links.seenHash), "links to opened pages get a dot, however the href is written");
  check(dotted(links.blog), "a /blog/ link matches the stored /blog/index.html");
  check(!dotted(links.unseen), "a link to a page not opened gets none");
  check(!dotted(links.here), "the page you are on is not dotted in its own menu");
  check(!dotted(links.other) && !dotted(links.frag), "another site's link and a #fragment get none");
  check(/class="visited-dot"/.test(links.seen.html) && /class="visually-hidden">\s*visited</.test(links.seen.html), 'the dot carries the hidden text "visited"');
  D.markVisited(root, LOC);
  check((links.seen.html.match(/visited-dot/g) || []).length === 1, "marking twice does not add a second dot");
  check(JSON.stringify(V.loadVisited(s)).includes("/space-lab/rockets.html"), "this page is recorded for the next one");
}
{
  const links = [link("/space-lab/satellites.html")];
  let threw = false;
  try {
    D.recordThisPage(LOC, null);
    D.markVisited(rootOf(links), LOC);
  } catch (e) {
    threw = true;
  }
  check(!threw && !links[0].hasAttribute("data-visited") && links[0].html === "", "with no storage the page records nothing, shows no dots and raises nothing");
}

// ---------- 5. Wiring and layout rules ----------
const read = (rel) => fs.readFileSync(path.join(P, rel), "utf8");
for (const rel of ["assets/js/components/site-header.js", "assets/js/components/wing-map.js", "assets/js/components/vehicle-dashboard.js"]) {
  check(/markVisited\(/.test(read(rel)), `${rel} marks its links`);
}
{
  const css = read("assets/css/style.css").replace(/\r/g, "");
  const dot = css.match(/\n\.visited-dot \{([^}]*)\}/);
  check(!!dot && /position:\s*absolute/.test(dot[1]), "the dot is absolutely positioned, so it cannot move any text");
  check(!!dot && !/(^|[;\s])(display|float):/.test(dot[1]), "the dot sets no display or float");
  check(/\.visually-hidden \{[^}]*clip:/.test(css), "style.css (loaded by every page) defines .visually-hidden for the dot's hidden text");
  check(!/\.nav-item > a \.visited-dot/.test(css), "no dot rule for top-level menu links (they are not dotted)");
  check(/querySelectorAll\("\.nav-dropdown"\)[^;]*markVisited/.test(read("assets/js/components/site-header.js")), "the header dots the drop-down links only");
  check(/:where\(a\[data-visited\]\)\s*\{\s*position:\s*relative/.test(css), "a marked link is a positioning parent at zero specificity");
}

// ---------- 6. Clear, and the legend ----------
{
  const s = memory();
  s.removeItem = (k) => void s.m.delete(k);
  V.recordVisit(s, "/a.html");
  check(V.clearVisited(s) === true && JSON.stringify(V.loadVisited(s)) === "[]", "clearVisited empties the stored list");
  const bad = { getItem: () => null, removeItem: () => { throw new Error("blocked"); } };
  let threw = false;
  let r;
  try { r = V.clearVisited(bad); } catch (e) { threw = true; }
  check(!threw && r === false, "clearVisited on storage that throws returns false and raises nothing");
  check(V.clearVisited(null) === false, "clearVisited with no storage returns false");
}
{
  const s = memory();
  s.removeItem = (k) => void s.m.delete(k);
  s.setItem(V.KEY, JSON.stringify(["/space-lab/satellites.html"]));
  D.recordThisPage(LOC, s);
  const a = link("/space-lab/satellites.html");
  D.markVisited(rootOf([a]), LOC);
  check(a.hasAttribute("data-visited"), "before clearing the link is dotted");
  const removed = [];
  const dotEl = { remove: () => removed.push("dot") };
  const linkEl = { removeAttribute: () => removed.push("attr") };
  const status = { textContent: "" };
  const doc = { querySelectorAll: (q) => (q === ".visited-dot" ? [dotEl] : q === "[data-visited]" ? [linkEl] : q === ".visited-status" ? [status] : []) };
  D.clearDots(s, doc);
  check(removed.includes("dot") && removed.includes("attr") && /^Cleared/.test(status.textContent) && V.loadVisited(s).length === 0, "clearDots removes dots, marks and the stored list, and says Cleared");
  const b = link("/space-lab/satellites.html");
  D.markVisited(rootOf([b]), LOC);
  check(!b.hasAttribute("data-visited"), "after clearing no link is dotted again on this page view");
}
{
  const src = read("assets/js/components/visited-dots.js");
  check(/= a page you have opened/.test(src), "the legend says in plain words what the dot means");
  check(/Clear my visited pages/.test(src), "a button labelled 'Clear my visited pages' exists");
  check(!/^\s*mountFooterClear\(/m.test(src), "no footer copy of the legend; it shows only beside dots");
  const css = read("assets/css/style.css");
  check(/\.visited-clear \{[^}]*min-height:\s*44px/.test(css), "the clear button is at least 44px tall");
  check(/\.visited-dot \{[^}]*width:\s*10px/.test(css), "the dot is 10px with a ring");
}

console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
