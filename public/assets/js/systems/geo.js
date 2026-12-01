// Geography on a sphere: distances, great-circle paths and range rings.
//
// DOM-free so it can be checked in Node (tools/vehicles-check.mjs). The map
// component (components/geo-map.js) only turns the numbers made here into SVG.
//
// Everything is spherical. The Earth is an ellipsoid, and over 10,000 km a
// sphere of the mean radius is out by a few tenths of a percent in distance,
// which is far smaller than the width of a line on the map. The dashboards say
// "great circle" and "range ring" and do not claim an airline's routing, which
// would follow winds and airways rather than the shortest line.
//
// Two things make a world map awkward, and most of this file is about them:
//
//   1. The map has an edge. A path that leaves the right side comes back in on
//      the left, and a program that joins the two points with one straight line
//      draws a stripe across the whole map. splitAtAntimeridian cuts the path
//      where it crosses longitude 180 and starts a new piece on the other side.
//
//   2. A circle around a point near a pole can go round the pole. Seen on a flat
//      map that is not a closed loop at all: it runs from the left edge to the
//      right edge, wavering in latitude. ringSegments detects that case and
//      returns it as one edge-to-edge line, together with which pole it holds.
//
// One limit, for whoever adds a path later: splitAtAntimeridian reads a
// longitude step of more than 180 degrees as "crossed the edge". A path that
// passes within a degree or two of a pole really does swing about 180 degrees
// in longitude between two samples without crossing anything, and would be cut
// at the edge with an invented latitude. The ISS track tops out at 51.6 N and
// the 777 route is far from a pole, so none of the current data does this, but
// a polar route would need denser samples near the pole before it is trusted.

// Mean radius, NASA Planetary Fact Sheet: Earth (6371.000 km), the same sheet
// the A day on the ISS exhibit cites for its constants.
export const EARTH_RADIUS_KM = 6371.0;

// One nautical mile is exactly 1.852 km by international agreement, so a range
// given in nautical miles converts without any rounding choice.
export const NMI_KM = 1.852;

const DEG = Math.PI / 180;

/** Bring a longitude into [-180, 180). */
export const wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;

/** Great-circle distance in km (haversine). Points are { lat, lon } in degrees. */
export function greatCircleKm(a, b) {
  const p1 = a.lat * DEG;
  const p2 = b.lat * DEG;
  const dp = p2 - p1;
  const dl = (b.lon - a.lon) * DEG;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

const toVec = (p) => {
  const lat = p.lat * DEG;
  const lon = p.lon * DEG;
  return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
};

const fromVec = (v) => ({
  lat: Math.asin(Math.max(-1, Math.min(1, v[2]))) / DEG,
  lon: Math.atan2(v[1], v[0]) / DEG,
});

/**
 * Points along the shortest path between a and b, ends included. Spherical
 * interpolation of the two unit vectors, so the points are evenly spaced along
 * the path rather than evenly spaced in longitude (which would bunch them up
 * near the poles).
 */
export function greatCirclePoints(a, b, n = 96) {
  const va = toVec(a);
  const vb = toVec(b);
  const dot = Math.max(-1, Math.min(1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  const omega = Math.acos(dot);
  // Identical or exactly opposite points have no single shortest path.
  if (omega < 1e-9 || Math.abs(Math.PI - omega) < 1e-9) return [{ ...a }, { ...b }];
  const out = [];
  for (let k = 0; k <= n; k++) {
    const f = k / n;
    const s1 = Math.sin((1 - f) * omega) / Math.sin(omega);
    const s2 = Math.sin(f * omega) / Math.sin(omega);
    out.push(fromVec([s1 * va[0] + s2 * vb[0], s1 * va[1] + s2 * vb[1], s1 * va[2] + s2 * vb[2]]));
  }
  return out;
}

/** The point reached by going distKm from p on a fixed compass bearing (degrees). */
export function destination(p, bearingDeg, distKm) {
  const d = distKm / EARTH_RADIUS_KM;
  const th = bearingDeg * DEG;
  const p1 = p.lat * DEG;
  const l1 = p.lon * DEG;
  const sinP2 = Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(th);
  const p2 = Math.asin(Math.max(-1, Math.min(1, sinP2)));
  const l2 = l1 + Math.atan2(Math.sin(th) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * sinP2);
  return { lat: p2 / DEG, lon: wrapLon(l2 / DEG) };
}

/** Every point exactly radiusKm from center, n of them, in bearing order. */
export function ringPoints(center, radiusKm, n = 360) {
  const out = [];
  for (let k = 0; k < n; k++) out.push(destination(center, (360 * k) / n, radiusKm));
  return out;
}

/**
 * Cut a path wherever it jumps across the map edge. `points` is a list of
 * { lat, lon } with longitudes already in [-180, 180]; the result is a list of
 * pieces, each a list of [lon, lat] that never jumps. The crossing latitude is
 * interpolated so the two pieces end and begin exactly on the edge instead of
 * stopping one sample short of it.
 */
export function splitAtAntimeridian(points) {
  const pieces = [];
  let cur = [];
  for (let i = 0; i < points.length; i++) {
    const b = points[i];
    if (i > 0) {
      const a = points[i - 1];
      const d = b.lon - a.lon;
      if (Math.abs(d) > 180) {
        // Express b on a's side of the edge, then find where the segment meets it.
        const lonB = b.lon + (d > 0 ? -360 : 360);
        // a sits exactly on the edge and b is the same meridian seen from the
        // other side (-180 then 180, or the reverse). The segment has no length
        // across the map, so the "crossing" is a itself, and dividing by the
        // zero distance below would give NaN, which would end up in an SVG path.
        const onEdge = lonB === a.lon;
        const edge = onEdge ? a.lon : lonB > 180 ? 180 : -180;
        const t = onEdge ? 0 : (edge - a.lon) / (lonB - a.lon);
        const latX = a.lat + t * (b.lat - a.lat);
        cur.push([edge, latX]);
        pieces.push(cur);
        cur = [[-edge, latX]];
      }
    }
    cur.push([b.lon, b.lat]);
  }
  if (cur.length) pieces.push(cur);
  return pieces.filter((p) => p.length > 1);
}

/**
 * A range ring as lines ready to draw.
 *
 * Returns { segments, pole }. `segments` is a list of [lon, lat] pieces. `pole`
 * is "north", "south" or null: the pole the ring goes round, if it does. When
 * the ring goes round a pole it is a single piece running from longitude -180
 * to 180 (the whole bottom or top cap of the map is inside it); otherwise it is
 * an ordinary closed loop, cut in two if it crosses the map edge.
 */
export function ringSegments(center, radiusKm, n = 360) {
  const pts = ringPoints(center, radiusKm, n);

  // Does the loop go round a pole? Add up the signed longitude steps: a loop
  // that does not enclose a pole returns to its starting longitude (sum 0), one
  // that does has gone once round (sum +-360).
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += wrapLon(b.lon - a.lon);
  }

  if (Math.abs(sum) > 180) {
    const sorted = pts.slice().sort((p, q) => p.lon - q.lon);
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    // Close the line to both map edges by continuing each end across the seam.
    const lat0 = interpolateLat(last, { lat: first.lat, lon: first.lon + 360 }, 180);
    const line = [[-180, lat0], ...sorted.map((p) => [p.lon, p.lat]), [180, lat0]];
    // Which pole is inside. For a radius under a quarter of the way round the
    // Earth (90 degrees of arc, 10,008 km) it is the pole in the centre's own
    // hemisphere. Past that, the ring is the same curve as a smaller circle
    // round the centre's antipode, and it is the far pole that sits inside. The
    // 777 ring from JFK (13,890 km, 125 degrees of arc) is that case: it goes
    // round the south pole, and the north pole is outside it.
    const nearer = center.lat >= 0 ? "north" : "south";
    const farther = nearer === "north" ? "south" : "north";
    const pole = radiusKm / EARTH_RADIUS_KM > Math.PI / 2 ? farther : nearer;
    return { segments: [line], pole };
  }

  // A closed loop: repeat the first point so the last piece meets it.
  return { segments: splitAtAntimeridian([...pts, pts[0]]), pole: null };
}

function interpolateLat(a, b, lon) {
  const t = (lon - a.lon) / (b.lon - a.lon);
  return a.lat + t * (b.lat - a.lat);
}

/** Equirectangular projection into a w x h box, longitude -180..180 across, latitude 90..-90 down. */
export const project = (lon, lat, w = 720, h = 360) => [((lon + 180) / 360) * w, ((90 - lat) / 180) * h];
