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

import { browserStorage, loadVisited, recordVisit, pathOf } from "../systems/visited.js";

const DOT = '<span class="visited-dot"><span class="visually-hidden"> visited</span></span>';

let seen = null;
let here = null;

// Called once per page by the header, which is on every page. Reads the list
// before adding this page so the page you are on is never marked in its own
// menu; it is marked for the next page.
export function recordThisPage(loc = globalThis.location, storage = browserStorage()) {
  if (!loc) return;
  here = pathOf(loc.href, loc.href);
  if (here === null) return;
  seen = new Set(loadVisited(storage));
  recordVisit(storage, here);
}

export function markVisited(root, loc = globalThis.location) {
  if (!root || !loc) return;
  if (seen === null) recordThisPage(loc);
  if (!seen || seen.size === 0) return;
  for (const a of root.querySelectorAll("a[href]")) {
    if (a.hasAttribute("data-visited")) continue;
    const p = pathOf(a.getAttribute("href"), loc.href);
    if (p === null || p === here || !seen.has(p)) continue;
    a.setAttribute("data-visited", "");
    a.insertAdjacentHTML("beforeend", DOT);
  }
}
