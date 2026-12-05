// <wing-map data-wing="space|aircraft"> draws one wing as a map: each group of
// pages is a region, each page is a node on a line through that region, and
// the node's shape says what kind of page it is.
//
// Underneath it is a plain nested list (ul > li > ul > li > a). The drawing is
// all CSS on top of that list (wing-map.css), so a screen reader gets a list
// of regions with links in them, the tab key walks it in reading order, and
// under 640 px the CSS drops the map and it is simply a grouped list.
//
// The data lives in /assets/data/wing-map.json and nowhere else, so adding a
// page to a wing is one entry there plus one line in nav-data.js. Rendering is
// a pure function (renderWingMap) with no DOM in it, which is what lets
// tools/wing-map-check.mjs run it under plain Node.

import { markVisited } from "./visited-dots.js";

const DATA_URL = "/assets/data/wing-map.json";

function esc(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Inner columns for a region. A region wide enough for two columns of nodes
// (span 6 of 12 or more, and more than four nodes) fills them top to bottom,
// so each column is one unbroken line of nodes.
function columnsFor(group, count) {
  return (group.span >= 12 && count >= 4) || (group.span >= 6 && count > 4) ? 2 : 1;
}

function renderNode(page, kinds, endClass) {
  const kind = kinds[page.kind] || page.kind;
  const num = page.num ? `<span class="wm-num" aria-hidden="true">${esc(page.num)}</span>` : "";
  const vehicles = page.vehicles && page.vehicles.length ? ` data-vehicles="${esc(page.vehicles.join(" "))}"` : "";
  return `<li class="wm-item${endClass}"${vehicles}>
          <a class="wm-node" href="${esc(page.href)}" data-kind="${esc(page.kind)}">
            <span class="wm-mark" aria-hidden="true"></span>
            <span class="wm-text">
              <span class="wm-head">${num}<span class="wm-kind">${esc(kind)}</span></span>
              <span class="wm-name">${esc(page.title)}</span>
              <span class="wm-desc">${esc(page.desc)}</span>
            </span>
          </a>
        </li>`;
}

export function renderWingMap(data, wing) {
  const w = data.wings && data.wings[wing];
  if (!w) return "";
  const kinds = data.kinds || {};

  const usedKinds = [];
  w.pages.forEach((p) => {
    if (!usedKinds.includes(p.kind)) usedKinds.push(p.kind);
  });
  const legend = usedKinds
    .map(
      (k) =>
        `<li class="wm-legend-item"><span class="wm-mark" data-kind="${esc(k)}" aria-hidden="true"></span>${esc(kinds[k] || k)}</li>`
    )
    .join("");

  const regions = w.groups
    .map((group) => {
      const pages = w.pages.filter((p) => p.group === group.id);
      if (!pages.length) return "";
      const cols = columnsFor(group, pages.length);
      const rows = Math.ceil(pages.length / cols);
      const nodes = pages
        .map((p, i) => {
          const inCol = i % rows;
          let end = "";
          if (inCol === 0) end += " wm-first";
          if (inCol === rows - 1 || i === pages.length - 1) end += " wm-last";
          return renderNode(p, kinds, end);
        })
        .join("");
      return `<li class="wm-region" data-group="${esc(group.id)}" style="--wm-span:${group.span};--wm-rows:${rows}">
        <h3 class="wm-region-title" id="wm-${esc(wing)}-${esc(group.id)}">${esc(group.label)}</h3>
        <p class="wm-region-note">${esc(group.note)}</p>
        <ul class="wm-nodes" data-cols="${cols}" aria-labelledby="wm-${esc(wing)}-${esc(group.id)}">${nodes}</ul>
      </li>`;
    })
    .join("");

  return `<ul class="wm-legend" aria-label="What the shapes mean">${legend}</ul>
    <ul class="wm-regions" aria-label="${esc(w.title)} wing map">${regions}</ul>`;
}

let dataPromise = null;
function loadData() {
  if (!dataPromise) {
    dataPromise = fetch(DATA_URL).then((r) => {
      if (!r.ok) throw new Error(`${DATA_URL}: ${r.status}`);
      return r.json();
    });
  }
  return dataPromise;
}

if (typeof customElements !== "undefined") {
  class WingMap extends HTMLElement {
    connectedCallback() {
      const wing = this.getAttribute("data-wing");
      this.classList.add("wm");
      this.setAttribute("aria-busy", "true");
      this.innerHTML = `<p class="wm-status">Loading the map&hellip;</p>`;
      loadData()
        .then((data) => {
          const html = renderWingMap(data, wing);
          if (!html) throw new Error(`no wing called "${wing}"`);
          this.innerHTML = html;
          markVisited(this);
        })
        .catch(() => {
          this.innerHTML = `<p class="wm-status">The map could not be loaded. The menu at the top of the page lists the same pages.</p>`;
        })
        .finally(() => this.removeAttribute("aria-busy"));
    }
  }
  customElements.define("wing-map", WingMap);
}
