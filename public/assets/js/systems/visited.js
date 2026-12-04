// Which pages has this visitor opened? A list of site paths in localStorage, so
// the header menu, the wing maps and the vehicles atlas can put a small dot
// next to the ones already seen.
//
// This file is DOM-free (a storage object is passed in), so tools/visited-check.mjs
// can run it under plain Node. The code that touches the page is in
// components/visited-dots.js.
//
// The rule that shapes all of it: storage is a convenience, never a
// requirement. Browsers throw on the localStorage getter itself when site data
// is blocked, setItem throws when the quota is full or in some private
// windows, and the stored text can be anything. So every access is inside
// try/catch, a bad value is treated as an empty list, and a failed write is
// dropped without a word. With storage blocked the site behaves exactly as it
// did before this existed: no dots, no errors.

export const KEY = "spacerace:visited:v1";

// Enough for every page on the site several times over; the oldest entries go
// first so the value can never grow without limit.
export const MAX_PATHS = 400;

// "/", "/space-lab/", "/space-lab/rockets.html?x=1#top" and the absolute form of
// any of them all name a page. This gives the one spelling used as the key, or
// null for a link that is not a page on this site (another origin, mailto:,
// a bare "#fragment" on the same page).
export function pathOf(href, baseHref) {
  let url;
  try {
    url = new URL(String(href), baseHref);
  } catch (e) {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const base = new URL(baseHref);
  if (url.origin !== base.origin) return null;
  let p = url.pathname;
  if (p.endsWith("/")) p += "index.html";
  return p;
}

// The stored text back into a list of paths. Anything that is not a list of
// strings starting with "/" is thrown away rather than repaired.
export function parse(raw) {
  if (typeof raw !== "string") return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter((p) => typeof p === "string" && p.startsWith("/")).slice(-MAX_PATHS);
  } catch (e) {
    return [];
  }
}

// A list with one more path on the end. A path already in the list moves to the
// end, so what is left after trimming is the most recently opened.
export function withPath(list, path) {
  const next = list.filter((p) => p !== path);
  next.push(path);
  return next.slice(-MAX_PATHS);
}

// The window's localStorage, or null if the browser will not hand it over.
export function browserStorage() {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch (e) {
    return null;
  }
}

export function loadVisited(storage) {
  if (!storage) return [];
  try {
    return parse(storage.getItem(KEY));
  } catch (e) {
    return [];
  }
}

// Returns the list as it stands after the visit, whether or not it could be saved.
export function recordVisit(storage, path) {
  const next = withPath(loadVisited(storage), path);
  if (!storage) return next;
  try {
    storage.setItem(KEY, JSON.stringify(next));
  } catch (e) {
    // Full or blocked. The page still works; it just forgets this visit.
  }
  return next;
}

// Empties the list. Returns true if the store is now empty, false if it could
// not be reached (blocked) or refused the change.
export function clearVisited(storage) {
  if (!storage) return false;
  try {
    storage.removeItem(KEY);
    return true;
  } catch (e) {
    return false;
  }
}
