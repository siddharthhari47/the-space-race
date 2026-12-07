// <vehicle-dashboard data-id="iss"> fetches /assets/data/vehicles/<id>.json and
// draws one vehicle's page: a header strip, the readouts, a map, a grid of
// every page on this site about it, and the sources. <vehicle-atlas> draws the
// list of all vehicles from /assets/data/vehicles/index.json.
//
// Two rules the template enforces, because the pages are only worth having if
// they are true:
//
//   1. A readout with no source does not render. It logs a console warning
//      saying which one, so a missing citation shows up while the page is being
//      built and is never silently shown to a visitor. "Has a source" means the
//      readout names an id that exists in the file's own sources list.
//   2. Every readout carries a footnote marker that jumps to its source, and
//      the source list says when it was read.
//
// The page that holds the element also holds static HTML inside it: a heading
// and the links, so a visitor without scripts, or whose fetch fails, still gets
// the way into every related page. The component only replaces that content once
// the data has arrived. tools/vehicles-check.mjs makes sure the static links
// and the JSON's links stay the same list.
//
// renderDashboard and renderAtlas are pure functions with no DOM in them, so
// the check can run them under plain Node.

import { renderGeoMap, fitGeoMapText } from "./geo-map.js";
import { markVisited } from "./visited-dots.js";

const BASE = "/assets/data/vehicles/";

function esc(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Links come from first-party JSON, so this is a guard and not a defence: only
// a path on this site or an https address is allowed through, so a bad entry
// can never become a javascript: link.
function safeHref(url) {
  const u = String(url);
  return u.startsWith("/") || u.startsWith("https://") ? u : "#";
}

// Link kinds, in the order the grid shows them, with the heading each gets.
export const LINK_GROUPS = [
  ["room", "Rooms"],
  ["exhibit", "Exhibits"],
  ["3D", "3D model"],
  ["simulator", "Simulators"],
  ["mission", "Missions"],
];

export function renderDashboard(v, index, warn = (m) => console.warn(m)) {
  const sourceById = new Map((v.sources || []).map((s) => [s.id, s]));

  // Footnote numbers go by first use, so the first marker on the page is [1].
  const order = [];
  const numberOf = (id) => {
    if (!order.includes(id)) order.push(id);
    return order.indexOf(id) + 1;
  };

  const readouts = [];
  for (const r of v.readouts || []) {
    if (!r.source || !sourceById.has(r.source)) {
      warn(`vehicle-dashboard: "${r.label}" on ${v.id} has no source that resolves, so it was not shown.`);
      continue;
    }
    const n = numberOf(r.source);
    readouts.push(`<div class="vd-readout">
        <dt>${esc(r.label)}</dt>
        <dd><span class="vd-value">${esc(r.value)}</span>${r.unit ? ` <span class="vd-unit">${esc(r.unit)}</span>` : ""}${
          r.plain ? `<span class="vd-plain">${esc(r.plain)}</span>` : ""
        }${
          r.note ? `<span class="vd-note">${esc(r.note)}</span>` : ""
        }<a class="vd-fn" href="#vd-src-${esc(r.source)}" aria-label="Source ${n}: ${esc(sourceById.get(r.source).title)}">[${n}]</a></dd>
      </div>`);
    // The marker sits inside the dd because a div inside a dl may hold only dt
    // and dd; it is still pinned to the card's corner by the CSS.
  }

  let map = "";
  if (v.map && v.map.mode === "none") {
    map = `<section class="vd-section" aria-labelledby="vd-map-h"><h2 id="vd-map-h">Map</h2><p class="vd-nomap">${esc(v.map.reason || "")}</p></section>`;
  } else if (v.map) {
    const drawn = renderGeoMap(v.map);
    if (drawn) map = `<section class="vd-section" aria-labelledby="vd-map-h"><h2 id="vd-map-h">Map</h2>${drawn}</section>`;
  }

  const links = LINK_GROUPS.map(([kind, heading]) => {
    const items = (v.links || []).filter((l) => l.kind === kind);
    if (!items.length) return "";
    return `<div class="vd-linkgroup"><h3>${esc(heading)}</h3><ul>${items
      .map((l) => `<li><a href="${esc(safeHref(l.href))}">${esc(l.title)}</a></li>`)
      .join("")}</ul></div>`;
  }).join("");

  const wing = index && index.wings && index.wings[v.wing];
  const wingLabel = wing ? wing.label : v.wing;

  // The URL comes last because its link is an inline-block (for a 44 px tap
  // target), and on a phone anything after it, even a full stop, dropped to a
  // line of its own.
  // Only sources that a readout actually used are listed, in footnote order, so
  // a source cannot sit in the list with nothing hanging from it.
  const sources = order
    .map((id, i) => {
      const s = sourceById.get(id);
      const dates = [...new Set((v.readouts || []).filter((r) => r.source === id).map((r) => r.retrieved))];
      const isLocal = String(s.url).startsWith("/");
      return `<li id="vd-src-${esc(id)}"><span class="vd-srcnum">[${i + 1}]</span> ${esc(s.title)}. ${esc(s.publisher)}. Retrieved ${esc(dates.join(", "))}. <a href="${esc(
        safeHref(s.url)
      )}"${isLocal ? "" : ' target="_blank" rel="noopener"'}>${esc(s.url)}</a></li>`;
    })
    .join("");

  return `<header class="vd-head">
      <p class="tag tag-accent">${esc(wingLabel)} &middot; ${esc(v.group)}</p>
      <h1 class="vd-title">${esc(v.name)}</h1>
      <p class="vd-tagline">${esc(v.tagline)}</p>
    </header>
    ${
      readouts.length
        ? `<section class="vd-section" aria-labelledby="vd-read-h">
      <h2 id="vd-read-h">The numbers</h2>
      <p class="vd-lead">Each box gives a number, then says in plain words what it means.</p>
      <dl class="vd-readouts">${readouts.join("")}</dl>
    </section>`
        : ""
    }
    ${map}
    <section class="vd-section" aria-labelledby="vd-links-h">
      <h2 id="vd-links-h">Everything about the ${esc(v.name)} on this site</h2>
      <div class="vd-links">${links}</div>
    </section>
    <section class="vd-section" aria-labelledby="vd-src-h">
      <h2 id="vd-src-h">Sources</h2>
      <ol class="vd-sources">${sources}</ol>
    </section>`;
}

export function renderAtlas(index) {
  const wings = Object.entries(index.wings || {});
  const lead = `<p class="vd-lead">Pick a rocket, spacecraft or aircraft to see its main numbers in plain words.</p>`;
  return lead + wings
    .map(([wingId, wing]) => {
      const inWing = index.vehicles.filter((v) => v.wing === wingId);
      if (!inWing.length) return "";
      const groups = [...new Set(inWing.map((v) => v.group))];
      return `<section class="vd-wing" data-world="${wingId}" aria-labelledby="vd-wing-${wingId}">
        <h2 id="vd-wing-${wingId}">${esc(wing.label)}</h2>
        ${groups
          .map(
            (g) => `<h3 class="vd-group">${esc(g)}</h3>
        <ul class="vd-cards">${inWing
          .filter((v) => v.group === g)
          .map(
            (v) => `<li><a class="vd-card" href="${esc(safeHref(v.href))}"><span class="vd-card-name">${esc(v.name)}</span><span class="vd-card-tag">${esc(
              v.tagline
            )}</span></a></li>`
          )
          .join("")}</ul>`
          )
          .join("")}
      </section>`;
    })
    .join("");
}

// A fetch is cached as a promise for the life of the page, a failed one
// included. That is fine here: every vehicle is its own page, so a reload is a
// fresh start, and nothing on the page retries.
const cache = new Map();
function load(url) {
  if (!cache.has(url)) {
    cache.set(
      url,
      fetch(url).then((r) => {
        if (!r.ok) throw new Error(`${url}: ${r.status}`);
        return r.json();
      })
    );
  }
  return cache.get(url);
}

if (typeof customElements !== "undefined") {
  class VehicleDashboard extends HTMLElement {
    disconnectedCallback() {
      if (this._ro) this._ro.disconnect();
    }
    connectedCallback() {
      const id = this.getAttribute("data-id");
      this.setAttribute("aria-busy", "true");
      Promise.all([load(`${BASE}${id}.json`), load(`${BASE}index.json`)])
        .then(([vehicle, index]) => {
          this.innerHTML = renderDashboard(vehicle, index);
          if (this._ro) this._ro.disconnect();
          this._ro = fitGeoMapText(this);
          markVisited(this);
        })
        .catch((err) => {
          // A swallowed error is how a malformed JSON entry would hide, so it is
          // logged before the page says anything.
          console.warn("vehicle-dashboard: could not draw the dashboard.", err);
          // The static content already in the element stays. Say why it is short.
          const note = document.createElement("p");
          note.className = "vd-fail";
          note.textContent = "The numbers and the map could not be loaded. The links above still work.";
          this.append(note);
        })
        .finally(() => this.removeAttribute("aria-busy"));
    }
  }
  customElements.define("vehicle-dashboard", VehicleDashboard);

  class VehicleAtlas extends HTMLElement {
    connectedCallback() {
      this.setAttribute("aria-busy", "true");
      load(`${BASE}index.json`)
        .then((index) => {
          this.innerHTML = renderAtlas(index);
          markVisited(this);
        })
        .catch((err) => console.warn("vehicle-atlas: could not load the vehicle list.", err))
        .finally(() => this.removeAttribute("aria-busy"));
    }
  }
  customElements.define("vehicle-atlas", VehicleAtlas);
}
