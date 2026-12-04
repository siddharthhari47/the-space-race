// The page side of systems/visited.js: record that this page was opened, and put
// a small dot inside links to pages that were opened before.
//
// The dot is a real element and not a CSS-only mark so that it can carry the
// text "visited", hidden from the eye (the site's .visually-hidden class) but
// read out after the link's own text. It is out of the layout flow (see
// style.css), so a link is the same size with or without it and nothing moves
// when a dot appears after the map or the atlas has drawn.
//
// The menu, the wing maps and the atlas are drawn at different moments (the map
// and the atlas wait for a fetch), so each calls markVisited on its own content
// once it exists.

import { browserStorage, loadVisited, recordVisit, clearVisited, pathOf } from "../systems/visited.js";

const DOT = '<span class="visited-dot"><span class="visually-hidden"> visited</span></span>';

let seen = null;
let here = null;

const LEGEND_TEXT = "= a page you have opened";
const CLEAR_TEXT = "Clear my visited pages";
const CLEARED_TEXT = "Cleared. The dots are gone.";

// Called once per page by the header, which is on every page. Reads the list
// before adding this page so the page you are on is never marked in its own
// menu; it is marked for the next page.
export function recordThisPage(loc = globalThis.location, storage = browserStorage()) {
  if (!loc) return;
  here = pathOf(loc.href, loc.href);
  if (here === null) return;
  seen = new Set(loadVisited(storage));
  recordVisit(storage, here);
  // No footer copy: the legend and Clear button sit beside the dots themselves,
  // so they show only when there is something to explain or clear. A third copy
  // in the footer on every page was clutter for the readers this site is for.
}

// Takes every dot off the page and empties the stored list. No reload.
export function clearDots(storage = browserStorage(), doc = globalThis.document) {
  const done = clearVisited(storage);
  seen = new Set();
  if (doc) {
    doc.querySelectorAll(".visited-dot").forEach((d) => d.remove());
    doc.querySelectorAll("[data-visited]").forEach((a) => a.removeAttribute("data-visited"));
    doc.querySelectorAll(".visited-status").forEach((s) => {
      s.textContent = done ? CLEARED_TEXT : "Could not clear. Your browser is blocking saved data.";
    });
  }
  return done;
}

// The legend: what the dot means, and the button that clears it. Plain words,
// always visible, and a button of at least 44px. Built from DOM calls so that
// nothing in it can be mistaken for markup.
function buildLegend(doc, storage, compact) {
  const box = doc.createElement("div");
  box.className = "visited-legend" + (compact ? " visited-legend-compact" : "");
  const p = doc.createElement("p");
  const key = doc.createElement("span");
  key.className = "visited-key";
  key.setAttribute("aria-hidden", "true");
  p.append(key, " " + LEGEND_TEXT);
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "visited-clear";
  btn.textContent = CLEAR_TEXT;
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    clearDots(storage, doc);
  });
  const status = doc.createElement("span");
  status.className = "visited-status";
  status.setAttribute("role", "status");
  box.append(p, btn, status);
  return box;
}

// A clear button in the site footer, on every page, whether or not a dot shows.
// The footer may draw after the header, so wait for it.
function mountFooterClear(storage) {
  const doc = globalThis.document;
  if (!doc || !storage) return;
  const place = () => {
    const links = doc.querySelector(".site-footer .footer-links");
    if (!links) return false;
    if (!links.parentNode.querySelector(".visited-legend")) {
      links.insertAdjacentElement("afterend", buildLegend(doc, storage, false));
    }
    return true;
  };
  try {
    if (place()) return;
    const mo = new MutationObserver(() => {
      if (place()) mo.disconnect();
    });
    mo.observe(doc.documentElement, { childList: true, subtree: true });
    setTimeout(() => mo.disconnect(), 5000);
  } catch (e) {
    // The footer button is a convenience; the page does not need it.
  }
}

export function markVisited(root, loc = globalThis.location) {
  if (!root || !loc) return;
  if (seen === null) recordThisPage(loc);
  if (!seen) return;
  let added = 0;
  for (const a of seen.size === 0 ? [] : root.querySelectorAll("a[href]")) {
    if (a.hasAttribute("data-visited")) continue;
    const p = pathOf(a.getAttribute("href"), loc.href);
    if (p === null || p === here || !seen.has(p)) continue;
    a.setAttribute("data-visited", "");
    a.insertAdjacentHTML("beforeend", DOT);
    added++;
  }
  addLegend(root, added > 0);
}

// Menus get the legend once a dot is in them. Maps and the atlas always get it,
// at the top, as long as the browser lets the site save anything (without
// storage there are never dots, so there is nothing to explain or clear).
function addLegend(root, hasDots) {
  const doc = root.ownerDocument || globalThis.document;
  const storage = browserStorage();
  if (!doc || !storage || typeof root.insertAdjacentElement !== "function") return;
  const inMenu = root.classList && root.classList.contains("nav-dropdown");
  if (!hasDots && !root.querySelector(".visited-dot")) return;
  if (root.querySelector(".visited-legend")) return;
  const legend = buildLegend(doc, storage, inMenu);
  if (inMenu) root.append(legend);
  else root.prepend(legend);
}
