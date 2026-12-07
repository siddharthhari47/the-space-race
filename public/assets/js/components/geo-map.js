// <geo-map> draws one flat world map in SVG over the site's own Earth picture
// (assets/textures/earth-day-2k.webp, an equirectangular image: longitude runs
// left to right across -180..180, latitude top to bottom across 90..-90, so a
// position is a straight multiplication and no projection library is needed).
//
// What goes on top is set by a small spec object, normally the "map" entry of a
// vehicle's JSON file:
//
//   { mode: "track", altKm, incDeg, orbits }          ISS-style ground track
//   { mode: "route", from: {...}, to: {...} }         great-circle path
//   { mode: "ring",  center: {...}, km }              range ring on its own
//   any mode may also carry  ring: { center, km }     a range ring on top
//
// A point is { code, name, lat, lon }. The picture is decoration with a job:
// every line on it is computed from the numbers in the spec (systems/geo.js and
// systems/groundtrack.js), so nothing is traced by hand. The words under it say
// what the lines are and, for a model, that it is a model.
//
// renderGeoMap is a pure function from spec to an HTML string and has no DOM
// in it, so tools/vehicles-check.mjs can run it under plain Node and look at
// what it draws. The component is a thin shell around it.

import { groundTrack } from "../systems/groundtrack.js";
import { greatCirclePoints, ringSegments, splitAtAntimeridian, project } from "../systems/geo.js";

const IMAGE = "/assets/textures/earth-day-2k.webp";
const W = 720;
const H = 360;

function esc(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const fmt = (n) => (Math.round(n * 10) / 10).toString();

// A point with a finite latitude and longitude. A bad number in a vehicle's JSON
// would otherwise turn into "NaN" inside an SVG path and the line would just
// vanish; checking here means the layer is left out and the console says so.
const okPoint = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon);

// A list of [lon, lat] pieces as one SVG path. Each piece starts a new "M", so
// the pieces left over from cutting at the map edge never get joined.
function pathOf(pieces) {
  return pieces
    .map((piece) =>
      piece
        .map(([lon, lat], i) => {
          const [x, y] = project(lon, lat, W, H);
          return `${i ? "L" : "M"}${fmt(x)} ${fmt(y)}`;
        })
        .join("")
    )
    .join("");
}

function gridLines() {
  const lines = [];
  for (let lon = -150; lon <= 150; lon += 30) {
    const [x] = project(lon, 0, W, H);
    lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${H}"/>`);
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const [, y] = project(0, lat, W, H);
    lines.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}"/>`);
  }
  return `<g class="gm-grid" aria-hidden="true">${lines.join("")}</g>`;
}

function marker(p, cls) {
  const [x, y] = project(p.lon, p.lat, W, H);
  // Labels sit above and to the right of the dot, and flip to the left near the
  // right edge so a code is never cut off by the frame.
  const flip = x > W - 120;
  const tx = flip ? x - 9 : x + 9;
  // Near the top edge (latitude above about 80) a label above the dot would sit
  // outside the picture and be cut off, so it goes below the dot there.
  const ty = y < 44 ? y + 38 : y - 9;
  return `<g class="gm-point ${cls}"><circle cx="${fmt(x)}" cy="${fmt(y)}" r="4.5"/>${
    p.code ? `<text x="${fmt(tx)}" y="${fmt(ty)}" text-anchor="${flip ? "end" : "start"}">${esc(p.code)}</text>` : ""
  }</g>`;
}

export function mapLayers(spec) {
  const layers = [];
  const legend = [];
  let summary = "";
  const bad = (what) => console.warn(`geo-map: ${what} has a latitude or longitude that is not a number, so it was not drawn.`);

  if (spec.mode === "track") {
    const pts = groundTrack({ altKm: spec.altKm, incDeg: spec.incDeg, orbits: spec.orbits || 3, samples: 900 });
    const pieces = splitAtAntimeridian(pts);
    layers.push(`<path class="gm-track" d="${pathOf(pieces)}"/>`);
    const first = pts[0];
    layers.push(marker({ lat: first.lat, lon: first.lon, code: "start" }, "gm-start"));
    legend.push(["track", `Ground track, ${spec.orbits || 3} orbits`]);
    summary = `Ground track of a circular orbit ${spec.altKm} km up, inclined ${spec.incDeg} degrees, over ${spec.orbits || 3} orbits.`;
  }

  if (spec.mode === "route" && spec.from && spec.to && !(okPoint(spec.from) && okPoint(spec.to))) bad("the route");
  else if (spec.mode === "route" && spec.from && spec.to) {
    const pts = greatCirclePoints(spec.from, spec.to, 120);
    layers.push(`<path class="gm-route" d="${pathOf(splitAtAntimeridian(pts))}"/>`);
    layers.push(marker(spec.from, "gm-end"));
    layers.push(marker(spec.to, "gm-end"));
    legend.push(["route", `Great circle, ${spec.from.name} to ${spec.to.name}`]);
    summary = `Great-circle route from ${spec.from.name} to ${spec.to.name}.`;
  }

  const ring = spec.mode === "ring" ? { center: spec.center, km: spec.km, label: spec.label } : spec.ring;
  if (ring && ring.center && ring.km && !(okPoint(ring.center) && Number.isFinite(ring.km))) bad("the range ring");
  else if (ring && ring.center && ring.km) {
    const { segments, pole } = ringSegments(ring.center, ring.km, 360);
    layers.unshift(`<path class="gm-ring" d="${pathOf(segments)}"/>`);
    layers.push(marker(ring.center, "gm-centre"));
    legend.push(["ring", ring.label || `Range ring, ${Math.round(ring.km).toLocaleString("en-US")} km around ${ring.center.name}`]);
    // A ring that goes round a pole is one line across the whole map, so say
    // which side of it is in range: the side the centre is on.
    summary += ` A ring ${Math.round(ring.km).toLocaleString("en-US")} km from ${ring.center.name}${
      pole ? `. It runs from edge to edge of the map and goes round the ${pole} pole. Places on the same side of it as ${ring.center.name} are within that distance` : ""
    }.`;
  }

  return { layers, legend, summary: summary.trim() };
}

let uid = 0;

export function renderGeoMap(spec) {
  const { layers, legend, summary } = mapLayers(spec);
  if (!layers.length) return "";
  const id = `gm-${++uid}`;
  // A short name for the picture and the full description beside it, so a
  // screen reader says what the map is first and reads the details on request.
  const title = spec.mode === "track" ? "Ground track map" : spec.mode === "route" ? "Route map" : "Range ring map";
  const key = legend
    .map(([cls, text]) => `<li><span class="gm-key gm-key-${cls}" aria-hidden="true"></span>${esc(text)}</li>`)
    .join("");
  return `<figure class="gm">
    <svg class="gm-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${id}-t" aria-describedby="${id}-d">
      <title id="${id}-t">${esc(title)}</title>
      <desc id="${id}-d">${esc(summary)}</desc>
      <image href="${IMAGE}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>
      <rect class="gm-shade" x="0" y="0" width="${W}" height="${H}"/>
      ${gridLines()}
      ${layers.join("")}
    </svg>
    <ul class="gm-legend">${key}</ul>
    ${spec.caption ? `<figcaption class="gm-cap">${esc(spec.caption)}</figcaption>` : ""}
  </figure>`;
}

// The map is drawn 720 units wide and shown at whatever width the page gives
// it, so a fixed font size in those units comes out different on a phone and
// on a desktop. Work out how many units make 14 CSS px at the width it is
// shown at, so the codes are never smaller than 14 px, and keep it current as
// the page is resized. The dashboard draws the map as a string, so it calls
// this too. Returns the observer so the caller can disconnect it.
export function fitGeoMapText(root) {
  const svg = root.querySelector(".gm-svg");
  if (!svg) return null;
  const fit = () => {
    // clientWidth leaves out the 1 px frame, which the picture is not drawn under.
    const w = svg.clientWidth;
    if (w > 0) svg.style.setProperty("--gm-font", `${(14 * W / w).toFixed(2)}px`);
  };
  fit();
  if (typeof ResizeObserver === "undefined") return null;
  const ro = new ResizeObserver(fit);
  ro.observe(svg);
  return ro;
}

if (typeof customElements !== "undefined") {
  class GeoMap extends HTMLElement {
    set spec(value) {
      this._spec = value;
      if (this.isConnected) this._draw();
    }
    connectedCallback() {
      if (!this._spec) {
        try {
          this._spec = JSON.parse(this.getAttribute("data-spec") || "null");
        } catch (e) {
          this._spec = null;
        }
      }
      this._draw();
    }
    _draw() {
      this.innerHTML = this._spec ? renderGeoMap(this._spec) : "";
      this._fitText();
    }
    // The map is drawn 720 units wide and shown at whatever width the page
    // gives it, so a fixed font size in those units comes out different on a
    // phone and on a desktop. Work out how many units make 14 CSS px at the
    // width it is shown at, so the codes are never smaller than 14 px.
    _fitText() {
      if (this._ro) this._ro.disconnect();
      this._ro = fitGeoMapText(this);
    }
    disconnectedCallback() {
      if (this._ro) this._ro.disconnect();
    }
  }
  customElements.define("geo-map", GeoMap);
}
