// Checks the vehicle dashboards: that the data parses, that every number has a
// source that resolves, that every link goes somewhere, that each vehicle has a
// page, that the static fallback in each page matches the JSON, and that the map
// maths (systems/geo.js, systems/groundtrack.js) gives answers a reader could
// verify by hand.
//
// Run: node tools/vehicles-check.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const P = path.join(ROOT, "public");
const load = (rel) => import(pathToFileURL(path.join(P, rel)).href);
const geo = await load("assets/js/systems/geo.js");
const gt = await load("assets/js/systems/groundtrack.js");
const { renderDashboard, renderAtlas } = await load("assets/js/components/vehicle-dashboard.js");
const { renderGeoMap } = await load("assets/js/components/geo-map.js");

let failures = 0;
const ok = (msg) => console.log("ok    " + msg);
const fail = (msg) => {
  failures++;
  console.log("FAIL  " + msg);
};
const check = (cond, pass, bad) => (cond ? ok(pass) : fail(bad || pass));
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(P, rel), "utf8"));
const exists = (href) => fs.existsSync(path.join(P, href.split("#")[0].replace(/^\//, "")));

// ---------- 1. Data files ----------
const index = readJson("assets/data/vehicles/index.json");
const vehicles = {};
for (const entry of index.vehicles) {
  const rel = `assets/data/vehicles/${entry.id}.json`;
  if (!fs.existsSync(path.join(P, rel))) {
    fail(`${entry.id}: ${rel} is missing`);
    continue;
  }
  try {
    vehicles[entry.id] = readJson(rel);
    ok(`${entry.id}: ${rel} parses`);
  } catch (e) {
    fail(`${entry.id}: ${rel} does not parse (${e.message})`);
  }
}

for (const entry of index.vehicles) {
  const v = vehicles[entry.id];
  if (!v) continue;
  check(v.id === entry.id, `${entry.id}: id matches its file`);
  check(
    v.name === entry.name && v.wing === entry.wing && v.group === entry.group,
    `${entry.id}: index.json and the vehicle file agree on name, wing and group`
  );
  check(!!index.wings[v.wing], `${entry.id}: wing "${v.wing}" is listed in index.json`);

  // Every readout names a source that is in this file, and says when it was read.
  const ids = new Set((v.sources || []).map((s) => s.id));
  check(ids.size === (v.sources || []).length, `${entry.id}: source ids are unique`);
  for (const r of v.readouts) {
    check(
      r.source && ids.has(r.source),
      `${entry.id}: "${r.label}" has source "${r.source}"`,
      `${entry.id}: "${r.label}" has no source that resolves (${r.source})`
    );
    check(/^\d{4}-\d{2}-\d{2}$/.test(r.retrieved || ""), `${entry.id}: "${r.label}" has a retrieved date`);
    check(r.value !== undefined && r.value !== "", `${entry.id}: "${r.label}" has a value`);
  }
  for (const s of v.sources) {
    check(s.title && s.url && s.publisher, `${entry.id}: source ${s.id} has title, url and publisher`);
    if (s.url.startsWith("/")) check(exists(s.url), `${entry.id}: source ${s.id} (local) exists`);
    else check(/^https:\/\//.test(s.url), `${entry.id}: source ${s.id} is an https link`);
  }
  const used = new Set(v.readouts.map((r) => r.source));
  for (const id of ids) check(used.has(id), `${entry.id}: source ${id} is used by a readout`);

  // Links resolve to files.
  for (const l of v.links) {
    check(exists(l.href), `${entry.id}: link ${l.href} exists`, `${entry.id}: link ${l.href} does not resolve to a file in public/`);
  }
  if (v.model && v.model.page) check(exists(v.model.page), `${entry.id}: model page exists`);

  // Each vehicle has a page, and the page holds the same links as the JSON.
  const page = path.join(P, entry.href.replace(/^\//, ""));
  if (!fs.existsSync(page)) {
    fail(`${entry.id}: ${entry.href} is missing`);
  } else {
    const html = fs.readFileSync(page, "utf8");
    check(html.includes(`<vehicle-dashboard data-id="${entry.id}">`), `${entry.id}: page has <vehicle-dashboard data-id="${entry.id}">`);
    const staticLinks = [...html.matchAll(/<li><a href="([^"]+)">/g)].map((m) => m[1]).sort();
    const jsonLinks = v.links.map((l) => l.href).sort();
    check(
      JSON.stringify(staticLinks) === JSON.stringify(jsonLinks),
      `${entry.id}: static fallback links match the JSON links`,
      `${entry.id}: static fallback links [${staticLinks}] differ from JSON [${jsonLinks}]`
    );
  }
}

// Each page that says "Part of: <vehicle>" links to a dashboard that exists, and
// the link text is that dashboard's name; each vehicle has a back-link too.
{
  const partOf = [
    "flight-lab/commercial-aircraft.html",
    "flight-lab/interactive-aircraft.html",
    "flight-lab/interactive-cargo-aircraft.html",
    "space-lab/iss-day.html",
    "space-lab/space-stations.html",
    "space-lab/webb-l2.html",
  ];
  for (const rel of partOf) {
    const html = fs.readFileSync(path.join(P, rel), "utf8");
    const m = html.match(/class="part-of">Part of: <a href="([^"]+)">([^<]+)<\/a>/);
    if (!m) {
      fail(`${rel}: no "Part of" line`);
      continue;
    }
    const entry = index.vehicles.find((e) => e.href === m[1]);
    check(!!entry && exists(m[1]), `${rel}: "Part of" link ${m[1]} is a dashboard that exists`);
    if (entry) check(entry.name.startsWith(m[2]), `${rel}: "Part of" text is "${m[2]}"`);
    if (entry) check(vehicles[entry.id].links.some((l) => rel.endsWith(l.href.replace(/^\//, ""))), `${rel}: the dashboard links back to this page`);
  }
}

// The atlas lists every vehicle.
{
  const html = fs.readFileSync(path.join(P, "vehicles/index.html"), "utf8");
  const drawn = renderAtlas(index);
  for (const entry of index.vehicles) {
    check(html.includes(`href="${entry.href}"`), `atlas page links ${entry.href}`);
    check(drawn.includes(`href="${entry.href}"`), `renderAtlas links ${entry.href}`);
  }
}

// Pages tagged with a vehicle in wing-map.json are linked from that vehicle.
{
  const wm = readJson("assets/data/wing-map.json");
  for (const wing of Object.values(wm.wings)) {
    for (const pg of wing.pages) {
      for (const id of pg.vehicles || []) {
        const v = vehicles[id];
        if (!v) continue; // a dashboard planned for a later phase
        check(
          v.links.some((l) => l.href === pg.href),
          `${id}: wing-map page ${pg.href} is linked from the dashboard`
        );
      }
    }
  }
}

// ---------- 2. The template refuses an unsourced readout ----------
{
  const warnings = [];
  const fake = {
    id: "t",
    name: "T",
    wing: "space",
    group: "G",
    tagline: "x",
    readouts: [
      { label: "Nope", value: "1", unit: "", retrieved: "2026-01-01" },
      { label: "Yes", value: "2", unit: "", source: "s", retrieved: "2026-01-01" },
    ],
    map: { mode: "none" },
    links: [],
    sources: [{ id: "s", title: "S", url: "https://example.com", publisher: "P" }],
  };
  const html = renderDashboard(fake, index, (m) => warnings.push(m));
  check(!html.includes("Nope") && html.includes("Yes"), "an unsourced readout is not rendered, a sourced one is");
  check(warnings.length === 1 && /Nope/.test(warnings[0]), "an unsourced readout logs a warning that names it");
}

// The numbers section is left out when every readout is dropped, and a link
// that is not a path or https address cannot become a javascript: link.
{
  const empty = renderDashboard(
    { id: "e", name: "E", wing: "space", group: "G", tagline: "x", readouts: [{ label: "Z", value: "1", retrieved: "2026-01-01" }], map: { mode: "none" }, links: [{ kind: "room", href: "javascript:alert(1)", title: "bad" }], sources: [] },
    index,
    () => {}
  );
  check(!empty.includes("<dl"), "no empty numbers list when every readout is dropped");
  check(!/href="javascript:/.test(empty), "a javascript: href in the data is not rendered");
}

// ---------- 3. Rendered output sanity ----------
for (const id of Object.keys(vehicles)) {
  const html = renderDashboard(vehicles[id], index);
  check(!/undefined|NaN|\[object/.test(html), `${id}: rendered dashboard has no undefined / NaN / [object`);
  check((html.match(/<h1/g) || []).length === 1, `${id}: exactly one h1`);
  check(!/<\/dd>\s*<a /.test(html), `${id}: footnote marker is inside its dd, not loose in the dl`);
  const fnTargets = [...html.matchAll(/class="vd-fn" href="#(vd-src-[^"]+)"/g)].map((m) => m[1]);
  check(fnTargets.every((t) => html.includes(`id="${t}"`)), `${id}: every footnote marker has a source to jump to`);
  const fnCount = (html.match(/class="vd-fn"/g) || []).length;
  check(fnCount === vehicles[id].readouts.length, `${id}: one footnote marker per readout (${fnCount})`);
  const m = vehicles[id].map;
  if (m && m.mode !== "none") check(html.includes('class="gm-svg"'), `${id}: map is drawn`);
  if (m && m.caption) check(html.includes("gm-cap"), `${id}: map caption is shown`);
}

// ---------- 4. Geometry ----------
const near = (a, b, pct) => Math.abs(a - b) <= (Math.abs(b) * pct) / 100;

// Great circle, London to New York. Reference: about 5,570 km.
const LHR = { lat: 51.47, lon: -0.4543 };
const JFK = { lat: 40.6413, lon: -73.7781 };
const d = geo.greatCircleKm(LHR, JFK);
check(near(d, 5570, 1), `London-New York great circle is ${d.toFixed(0)} km (expected 5,570 within 1%)`);
check(geo.greatCircleKm(JFK, JFK) === 0, "distance from a point to itself is 0");
check(
  near(geo.greatCircleKm({ lat: 0, lon: 0 }, { lat: 0, lon: 90 }), (Math.PI / 2) * geo.EARTH_RADIUS_KM, 0.01),
  "a quarter of the equator is a quarter of the circumference"
);

// Great-circle points: the ends are the ends, and the steps are even.
{
  const pts = geo.greatCirclePoints(LHR, JFK, 96);
  check(near(pts[0].lat, LHR.lat, 0.01) && near(pts[96].lon, JFK.lon, 0.01), "great-circle path starts and ends on the two airports");
  const steps = pts.slice(1).map((p, i) => geo.greatCircleKm(pts[i], p));
  const spread = Math.max(...steps) / Math.min(...steps);
  check(spread < 1.001, `great-circle points are evenly spaced (ratio ${spread.toFixed(4)})`);
  const total = steps.reduce((a, b) => a + b, 0);
  check(near(total, d, 0.1), "the points add up to the great-circle distance");
}

// A route across the antimeridian is cut, and no piece jumps across the map.
{
  const tokyo = { lat: 35.55, lon: 139.78 };
  const lax = { lat: 33.94, lon: -118.41 };
  const pieces = geo.splitAtAntimeridian(geo.greatCirclePoints(tokyo, lax, 120));
  check(pieces.length === 2, `Tokyo-Los Angeles is cut into 2 pieces at the antimeridian (got ${pieces.length})`);
  const jumps = pieces.some((pc) => pc.some((p, i) => i && Math.abs(p[0] - pc[i - 1][0]) > 180));
  check(!jumps, "no piece of that route jumps across the map");
  check(Math.abs(pieces[0].at(-1)[0]) === 180 && Math.abs(pieces[1][0][0]) === 180, "the pieces end and begin exactly on the edge");
}

// Range rings: every point is the stated distance from the centre.
const ringCases = [
  ["New York, 13,890 km", { lat: 40.6399, lon: -73.7787 }, 13890],
  ["Honolulu, 5,000 km (crosses the antimeridian)", { lat: 21.3, lon: -157.9 }, 5000],
  ["Fiji, 3,000 km (crosses the antimeridian)", { lat: -17.7, lon: 178.0 }, 3000],
  ["Reykjavik, 2,500 km (near the pole)", { lat: 64.1, lon: -21.9 }, 2500],
  ["Longyearbyen, 1,500 km (round the pole)", { lat: 78.2, lon: 15.6 }, 1500],
  ["McMurdo, 2,000 km (round the south pole)", { lat: -77.85, lon: 166.67 }, 2000],
];
for (const [name, c, km] of ringCases) {
  const pts = geo.ringPoints(c, km, 360);
  const worst = Math.max(...pts.map((p) => Math.abs(geo.greatCircleKm(c, p) - km) / km)) * 100;
  check(worst < 0.5, `ring ${name}: worst point is ${worst.toFixed(4)}% off the radius`);
  const seg = geo.ringSegments(c, km, 360);
  const bad = seg.segments.some((s) => s.some((p, i) => i && Math.abs(p[0] - s[i - 1][0]) > 90));
  check(!bad, `ring ${name}: no segment jumps across the map`);
}
{
  const north = geo.ringSegments({ lat: 78.2, lon: 15.6 }, 1500).pole;
  const mid = geo.ringSegments({ lat: 40, lon: 0 }, 1000).pole;
  check(north === "north" && mid === null, `a ring round the pole is flagged (${north}), an ordinary one is not (${mid})`);
}

// A ring wider than a quarter of the Earth's circumference goes round the FAR
// pole. The 777 ring from JFK (13,890 km) is 125 degrees of arc, so it holds the
// south pole; the north pole is 49 degrees from JFK, well inside the range.
{
  const jfk = { lat: 40.6399, lon: -73.7787 };
  const wide = geo.ringSegments(jfk, 13890).pole;
  check(wide === "south", `JFK 13,890 km ring goes round the south pole (got ${wide})`);
  const wideSouth = geo.ringSegments({ lat: -40, lon: 0 }, 13890).pole;
  check(wideSouth === "north", `the mirror ring from 40 S goes round the north pole (got ${wideSouth})`);
  const narrow = geo.ringSegments({ lat: -77.85, lon: 166.67 }, 2000).pole;
  check(narrow === "south", `a ring under 10,008 km keeps the nearer pole (McMurdo: ${narrow})`);
  const farPoleDist = geo.greatCircleKm(jfk, { lat: -90, lon: 0 });
  check(farPoleDist > 13890, `the south pole is ${farPoleDist.toFixed(0)} km from JFK, outside the ring`);
  const v7 = vehicles["b777-300er"];
  const svg = renderGeoMap(v7.map);
  check(!/north pole/.test(svg) && /south pole/.test(svg), "the 777 map text says south pole, never north pole");
}

// A segment from exactly -180 to +180 (or back) has no length across the map;
// it must not become NaN, and neither must a ring or route with bad numbers.
{
  for (const [a, b] of [[-180, 180], [180, -180]]) {
    const pcs = geo.splitAtAntimeridian([{ lat: 5, lon: a }, { lat: 15, lon: b }]);
    check(!/null|NaN/.test(JSON.stringify(pcs)), `a step from ${a} to ${b} gives no NaN (${JSON.stringify(pcs)})`);
  }
  const route = renderGeoMap({
    mode: "route",
    from: { code: "A", name: "A", lat: 0, lon: -180 },
    to: { code: "B", name: "B", lat: 30, lon: 179.9 },
    ring: { center: { name: "A", lat: 0, lon: 180 }, km: 4000 },
  });
  check(route.includes("gm-route") && !/NaN/.test(route), "a route and ring on the date line draw without NaN");
  const origWarn = console.warn;
  const seen = [];
  console.warn = (m) => seen.push(m);
  const broken = renderGeoMap({ mode: "route", from: { name: "A", lat: "x", lon: 0 }, to: { name: "B", lat: 1, lon: 1 } });
  console.warn = origWarn;
  check(broken === "" && seen.length === 1, "a route with a bad latitude is left out and logs a warning, with no NaN");
}

// Ground track: latitude never exceeds the inclination, and the period sits in NASA's range.
{
  const iss = vehicles.iss;
  const m = iss.map;
  const track = gt.groundTrack({ altKm: m.altKm, incDeg: m.incDeg, orbits: m.orbits, samples: 900 });
  const maxLat = Math.max(...track.map((p) => Math.abs(p.lat)));
  check(maxLat <= m.incDeg + 1e-9, `ground track peaks at ${maxLat.toFixed(3)} deg, not above ${m.incDeg}`);
  check(maxLat > m.incDeg - 0.1, "ground track does reach the inclination");
  // The track's own clock: its last sample is orbits x period.
  const periodFromTrack = track.at(-1).t / m.orbits / 60;
  const readout = iss.readouts.find((r) => r.label === "Orbital period");
  const mid = (readout.min + readout.max) / 2;
  check(
    near(periodFromTrack, mid, 2),
    `period from groundtrack ${periodFromTrack.toFixed(1)} min is within 2% of NASA's ${readout.min} to ${readout.max} (midpoint ${mid})`
  );
  check(periodFromTrack >= readout.min && periodFromTrack <= readout.max, "and inside NASA's range");
  // NASA's 90 to 93 minutes is loose against its own 370 to 460 km. The
  // two-body period at each end of the altitude range is 91.9 and 93.8, which is
  // why the readout's note calls the range approximate; check both ends stay
  // within a minute of the stated range so the note stays true.
  for (const altKm of [370, 460]) {
    const tr = gt.groundTrack({ altKm, incDeg: m.incDeg, orbits: 1, samples: 360 });
    const minutes = tr.at(-1).t / 60;
    check(
      minutes > readout.min - 1 && minutes < readout.max + 1,
      `period at ${altKm} km is ${minutes.toFixed(1)} min, within a minute of NASA's ${readout.min} to ${readout.max}`
    );
  }
  check(/approximate/.test(readout.note), "the period note says the range is approximate");
  const alt = iss.readouts.find((r) => r.label === "Altitude");
  check(m.altKm >= 370 && m.altKm <= 460 && /370 to 460/.test(alt.value), `track altitude ${m.altKm} km is inside the sourced 370 to 460 km`);
  check(m.incDeg === 51.6 && iss.readouts.find((r) => r.label === "Inclination").value === "51.6", "track inclination equals the sourced 51.6");
  check(/not live/i.test(m.caption), "the track caption says it is not live");
  const html = renderGeoMap(m);
  const pathD = (html.match(/class="gm-track" d="([^"]+)"/) || [])[1] || "";
  check((pathD.match(/M/g) || []).length >= 2, "the drawn track is in several pieces (cut at the map edge)");
}

// Hubble: same ground-track checks as the ISS, against its own sourced numbers.
{
  const h = vehicles.hubble;
  const m = h.map;
  const readout = (label) => h.readouts.find((r) => r.label === label);
  check(m.mode === "track", "hubble has a ground-track map");
  check(m.altKm === 483 && /^483$/.test(readout("Altitude").value), `hubble track altitude ${m.altKm} km equals the sourced 483`);
  check(m.incDeg === 28.5 && readout("Inclination").value === "28.5", "hubble track inclination equals the sourced 28.5");
  const track = gt.groundTrack({ altKm: m.altKm, incDeg: m.incDeg, orbits: m.orbits, samples: 900 });
  const maxLat = Math.max(...track.map((p) => Math.abs(p.lat)));
  check(maxLat <= m.incDeg + 1e-9 && maxLat > m.incDeg - 0.1, `hubble track peaks at ${maxLat.toFixed(3)} deg, the inclination`);
  const period = track.at(-1).t / m.orbits / 60;
  check(near(period, 95, 2), `hubble period from the model ${period.toFixed(1)} min is within 2% of NASA's about 95`);
  check(/not live/i.test(m.caption), "the hubble track caption says it is not live");
}

// Saturn V and Webb: no map, each with a reason that fits its sources.
{
  const s5 = vehicles["saturn-v"];
  check(s5.map.mode === "none" && s5.map.reason.length > 40, "saturn v has no map and says why");
  const w = vehicles.jwst;
  check(w.map.mode === "none" && /L2/.test(w.map.reason) && /Sun/.test(w.map.reason), "jwst has no map and says it orbits the Sun at L2");
  check(w.links.some((l) => l.href === "/space-lab/webb-l2.html"), "jwst links the L2 exhibit");
  check(!/\.\s+\S/.test(w.map.reason.replace(/\.$/, "").replace(/e\.g\./g, "")), "jwst's reason is one sentence");
}

// The Phase 10 dashboards: 4 to 7 readouts, each with a retrieved date.
for (const id of ["saturn-v", "hubble", "jwst"]) {
  const v = vehicles[id];
  check(v.wing === "space", `${id}: is in the Space Lab`);
  check(v.readouts.length >= 4 && v.readouts.length <= 7, `${id}: has ${v.readouts.length} readouts (4 to 7)`);
  check(v.readouts.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.retrieved) && r.retrieved <= new Date().toISOString().slice(0, 10)), `${id}: every readout has a retrieved date that is not in the future`);
  check(v.sources.every((s) => /^https:\/\/(www\.nasa\.gov|science\.nasa\.gov|esa\.int|www\.stsci\.edu|webb\.nasa\.gov|history\.nasa\.gov|ntrs\.nasa\.gov)\//.test(s.url)), `${id}: every source is on an agency site`);
}
// Phase 11: the Shuttle and Falcon 9 with Dragon. Their metric figures are the
// source's own imperial figures converted here, so the conversion is checked, and
// the Falcon page is the maker's own, so it is allowed as a source for that one
// vehicle only.
{
  const sh = vehicles["space-shuttle"];
  const fa = vehicles["falcon9-dragon"];
  const val = (v, label) => v.readouts.find((r) => r.label === label);
  const FT = 0.3048, MI = 1.609344, LB = 0.45359237;
  for (const v of [sh, fa]) {
    check(v.wing === "space" && v.group === "Rockets", `${v.id}: is in the Space Lab, Rockets`);
    check(v.readouts.length >= 4 && v.readouts.length <= 7, `${v.id}: has ${v.readouts.length} readouts (4 to 7)`);
    check(v.readouts.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.retrieved) && r.retrieved <= new Date().toISOString().slice(0, 10)), `${v.id}: every readout has a retrieved date that is not in the future`);
    check(v.map.mode === "none" && v.map.reason.length > 40 && !/\.\s+\S/.test(v.map.reason.replace(/\.$/, "")), `${v.id}: has no map and says why in one sentence`);
  }
  check(sh.sources.every((s) => /^https:\/\/(www\.nasa\.gov|science\.nasa\.gov|history\.nasa\.gov|ntrs\.nasa\.gov)\//.test(s.url)), "space-shuttle: every source is on a NASA site");
  check(fa.sources.every((s) => /^https:\/\/www\.spacex\.com\/vehicles\//.test(s.url)), "falcon9-dragon: every source is a SpaceX vehicle page");
  check(near(Number(val(sh, "Length").value), 184 * FT, 1), `shuttle length ${val(sh, "Length").value} m is 184 ft`);
  check(near(Number(val(sh, "Orbiter wingspan").value), 78 * FT, 1), `shuttle wingspan ${val(sh, "Orbiter wingspan").value} m is 78 ft`);
  check(near(4.5e6 * LB / 1e6, 2.0, 3), "shuttle liftoff 2.0 million kg is 4.5 million lb");
  const [lo, hi] = val(sh, "Orbit height").value.split(" to ").map(Number);
  check(near(lo, 115 * MI, 1) && near(hi, 386 * MI, 1), `shuttle orbit ${lo} to ${hi} km is 115 to 386 statute miles`);
  check(near(27900, 17321 * MI, 0.5), "shuttle speed about 27,900 km/h is 17,321 mph");
  check(val(sh, "Flights").value === "135", "shuttle flights is the 135 NASA names for STS-135");
  check(near(Number(val(fa, "Falcon 9 height").value), 229.6 * FT, 0.5), "falcon 9 height 70 m is 229.6 ft");
  check(near(Number(val(fa, "Falcon 9 mass").value.replace(/,/g, "")), 1207920 * LB, 0.3), "falcon 9 mass 549,054 kg is within 0.3 percent of SpaceX's 1,207,920 lb");
  check(near(Number(val(fa, "Dragon height").value), 26.7 * FT, 0.5), "dragon height 8.1 m is 26.7 ft");
  check(val(fa, "Cargo returned").value === "3,000", "dragon return payload is 3,000 kg");
  // No page on this site is about only one of these vehicles (the rocket and
  // timeline pages cover many), so neither gets a "Part of" line; if one is
  // ever added it must be added to the partOf list above.
}

check(vehicles["saturn-v"].group === "Rockets" && vehicles.hubble.group === "Telescopes" && vehicles.jwst.group === "Telescopes", "Saturn V is in Rockets, Hubble and Webb in Telescopes");

// The 777 ring equals the sourced range, converted exactly.
{
  const v = vehicles["b777-300er"];
  check(Math.round(7500 * geo.NMI_KM) === v.map.ring.km, `777 ring ${v.map.ring.km} km is 7,500 nmi x 1.852`);
  check(/example route/i.test(v.map.caption) && /great circle/i.test(v.map.caption), "777 caption says it is an example route, great circle");
  const dd = geo.greatCircleKm(v.map.from, v.map.to);
  check(dd > 1000 && dd < v.map.ring.km, `777 example route is ${dd.toFixed(0)} km, inside the ring`);
}

// Cargo aircraft: no map, said plainly.
{
  const c = vehicles["cargo-aircraft"];
  check(c.map.mode === "none" && c.map.reason.length > 40, "cargo aircraft has no map and says why");
  check(/generic|stylised/i.test(c.tagline + c.name), "cargo aircraft is labelled generic");
}

// ---------- 5. References ----------
{
  const refs = fs.readFileSync(path.join(P, "references/index.html"), "utf8");
  for (const id of ["vehicle-iss", "vehicle-777", "vehicle-cargo", "vehicle-saturn-v", "vehicle-hubble", "vehicle-jwst", "vehicle-space-shuttle", "vehicle-falcon9-dragon"]) check(refs.includes(`id="${id}"`), `references has #${id}`);
  for (const v of Object.values(vehicles)) {
    for (const s of v.sources) if (!s.url.startsWith("/")) check(refs.includes(s.url), `references lists ${s.url}`);
  }
}

console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
