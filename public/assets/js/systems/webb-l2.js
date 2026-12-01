// Park a telescope at L2 — the model.
//
// Pure maths, no DOM, the same rule as the other systems modules. The page
// (pages/webb-l2.js) decides what to show; the canvas (experiences/webb-l2.js)
// draws what it is handed; this file works out what happens.
//
// WHAT THE MODEL IS. A SIMPLIFIED model: the planar circular restricted
// three-body problem for the Sun and the Earth. The Sun and the Earth go round
// their common centre of mass on circles, and a third body, so light that it
// pulls on neither of them, moves in their combined pull. Everything is done
// in the frame that turns with the Sun-Earth line, so the Sun and the Earth
// stand still and the third body is the only thing that moves.
//
// WHAT IT LEAVES OUT. The Earth is used alone: the Moon's mass is not added
// to it (adding it would move the Earth-side mass ratio by about 1.2%, and L2
// by about 0.4%, which is far below what this exhibit can show). Orbits are
// circles, in one plane, with no other planets and no sunlight pressure on
// the telescope. The real Webb flies a large halo orbit AROUND L2, not a
// position on it, and its real fuel bill is driven by the push of sunlight on
// its sunshield, which this model does not have. Every number computed here
// is a MODEL OUTPUT; the real mission numbers on the page come from the
// sources listed on the references page and are never computed here.
//
// UNITS. The integration is non-dimensional: lengths in units of the
// Sun-Earth distance, times in units of 1/n (n is the rate at which the
// Sun-Earth line turns), so the Sun and the Earth are always at the same
// two places and the maths has no huge numbers in it. Everything the page
// shows is converted to kilometres, days or centimetres a second by the
// constants below.
//
// INTEGRATOR. Classical fourth-order Runge-Kutta with a fixed step. A fixed
// step is chosen on purpose: the check (tools/webb-l2-check.mjs) halves it
// and asks the answer to move by under 1%, which is only a clean test if the
// step is the one thing that changes.

/* ---------- Constants, each with where it came from ---------- */

// Mean Earth orbit radius, 149.598 million km: NASA Earth Fact Sheet,
// "Semimajor axis (10^6 km) 149.598" (nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html).
// The circular orbit used here has this radius.
export const AU_KM = 149.598e6;

// Sun GM, 132,712 x 10^6 km^3/s^2, and the Sun/Earth mass ratio 332,900:
// NASA Sun Fact Sheet, "Sun/Earth Comparison" (nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html).
export const GM_SUN = 132712e6;
export const MASS_RATIO = 332900;

// The Earth alone, no Moon. See the note at the top.
export const MU = 1 / (1 + MASS_RATIO);

// Turning rate of the Sun-Earth line, from Kepler's third law with the two
// masses added. A check compares this with the Earth fact sheet's sidereal
// orbit period of 365.256 days (the model gives 365.28).
export const GM_TOTAL = GM_SUN * (1 + 1 / MASS_RATIO);
export const N = Math.sqrt(GM_TOTAL / AU_KM ** 3); // radians per second
export const TU_S = 1 / N; // one model time unit, in seconds
export const TU_DAYS = TU_S / 86400;
export const YEAR_ND = 2 * Math.PI; // one turn of the frame, the exhibit's "year"
export const YEAR_DAYS = YEAR_ND * TU_DAYS;
export const V_UNIT_KMS = AU_KM * N; // km/s per unit of non-dimensional speed (the Earth's orbital speed)
export const A_UNIT_MS2 = AU_KM * 1000 * N * N; // m/s^2 per unit of non-dimensional acceleration

// Facts used for drawing and for level 3, each from a page the exhibit cites.
export const MOON_ORBIT_KM = 384400; // NASA Moon Fact Sheet, semimajor axis 0.3844 x 10^6 km
export const EARTH_RADIUS_KM = 6378.137; // NASA Earth Fact Sheet, equatorial radius
export const SUN_RADIUS_KM = 695700; // NASA Sun Fact Sheet, volumetric mean radius
export const HUBBLE_ALT_KM = 560; // NASA Webb Fact Sheet: "Hubble orbits 560 kilometers above the Earth"

// The exhibit's own rules. None of these is a mission value; the page says so.
export const LEAVE_KM = 150000; // level 1: a release has "gone" when it is this far from where it was let go
export const CAPTURE_KM = 100000; // level 1: closer than this to the Earth counts as falling onto it
export const BOX_KM = 100; // level 2: half-width of the square box round L2 the visitor must hold the probe in
export const NUDGE_CMS = 2; // level 2: the size of one thruster nudge
export const KICK_EVERY_DAYS = 21; // level 2: a random disturbance this often (borrowed from the real 21-day planning cadence in Dichmann et al.; it is not a measured disturbance interval, and the sizes are the exhibit's own)
export const KICK_MIN_CMS = 0.5;
export const KICK_MAX_CMS = 1.5;
// Level 1 samples a path this often, model time units (about 0.7 days), so the page can show a running day count.
export const SAMPLE_ND = 0.012;
export const H_RELEASE = 2e-4; // level 1 step, model time units (about 0.012 days)
export const H_HOLD = 2e-3; // level 2 step (about 0.12 days)

const cmsToNd = (cms) => cms / 1e5 / V_UNIT_KMS;
const ndToKm = (x) => x * AU_KM;
export const NUDGE_ND = cmsToNd(NUDGE_CMS);

/* ---------- The equations of motion ---------- */

// The Sun sits at x = -MU and the Earth at x = 1 - MU, on the x axis, with
// the centre of mass at the origin. The frame turns at rate 1 about it.
const X_SUN = -MU;
const X_EARTH = 1 - MU;

// The three pulls on a unit mass, split the way the page shows them: the
// Sun's, the Earth's, and the "turning frame" term, which is the push every
// body feels for being described in a turning frame (the centrifugal push
// outward from the centre, plus the sideways Coriolis push that depends on
// speed). The three add to the net acceleration.
export function pulls(x, y, vx, vy) {
  const dxs = x - X_SUN;
  const dxe = x - X_EARTH;
  const r1 = Math.hypot(dxs, y);
  const r2 = Math.hypot(dxe, y);
  const k1 = (1 - MU) / (r1 * r1 * r1);
  const k2 = MU / (r2 * r2 * r2);
  const sun = [-k1 * dxs, -k1 * y];
  const earth = [-k2 * dxe, -k2 * y];
  const frame = [x + 2 * vy, y - 2 * vx];
  return { sun, earth, frame, net: [sun[0] + earth[0] + frame[0], sun[1] + earth[1] + frame[1]], r1, r2 };
}

function deriv(s, out) {
  const dxs = s[0] - X_SUN;
  const dxe = s[0] - X_EARTH;
  const y = s[1];
  const r1 = Math.hypot(dxs, y);
  const r2 = Math.hypot(dxe, y);
  const k1 = (1 - MU) / (r1 * r1 * r1);
  const k2 = MU / (r2 * r2 * r2);
  out[0] = s[2];
  out[1] = s[3];
  out[2] = 2 * s[3] + s[0] - k1 * dxs - k2 * dxe;
  out[3] = -2 * s[2] + s[1] - (k1 + k2) * y;
}

const K1 = new Float64Array(4);
const K2 = new Float64Array(4);
const K3 = new Float64Array(4);
const K4 = new Float64Array(4);
const TMP = new Float64Array(4);

// One RK4 step, in place.
export function rk4(s, h) {
  deriv(s, K1);
  for (let i = 0; i < 4; i++) TMP[i] = s[i] + 0.5 * h * K1[i];
  deriv(TMP, K2);
  for (let i = 0; i < 4; i++) TMP[i] = s[i] + 0.5 * h * K2[i];
  deriv(TMP, K3);
  for (let i = 0; i < 4; i++) TMP[i] = s[i] + h * K3[i];
  deriv(TMP, K4);
  for (let i = 0; i < 4; i++) s[i] += (h / 6) * (K1[i] + 2 * K2[i] + 2 * K3[i] + K4[i]);
  return s;
}

// The Jacobi constant: the one thing that does not change while a probe
// coasts in this frame (it is the energy in the turning frame). The check
// follows it along a run as a test of the integrator.
export function jacobi(s) {
  const r1 = Math.hypot(s[0] - X_SUN, s[1]);
  const r2 = Math.hypot(s[0] - X_EARTH, s[1]);
  return s[0] * s[0] + s[1] * s[1] + (2 * (1 - MU)) / r1 + (2 * MU) / r2 - (s[2] * s[2] + s[3] * s[3]);
}

/* ---------- The balance points ---------- */

// Where a body at rest in the turning frame feels no net push: the x
// acceleration with everything else zero. A body on the line between or
// beyond the two masses has no sideways push, so the three that lie on the
// line (L1, L2, L3) are the roots of this one function. Bisection, because
// it cannot fail on a bracket with a sign change, and there is no need to
// be quick.
function gLine(x) {
  const dxs = x - X_SUN;
  const dxe = x - X_EARTH;
  return x - ((1 - MU) * dxs) / Math.abs(dxs) ** 3 - (MU * dxe) / Math.abs(dxe) ** 3;
}

function bisect(f, a, b) {
  let fa = f(a);
  if (fa * f(b) > 0) throw new Error("no sign change in bracket");
  for (let i = 0; i < 200; i++) {
    const m = 0.5 * (a + b);
    const fm = f(m);
    if (fa * fm <= 0) b = m;
    else { a = m; fa = fm; }
  }
  return 0.5 * (a + b);
}

let lagrangeCache = null;
export function lagrange() {
  if (lagrangeCache) return lagrangeCache;
  const l1 = bisect(gLine, X_EARTH - 0.05, X_EARTH - 1e-5);
  const l2 = bisect(gLine, X_EARTH + 1e-5, X_EARTH + 0.05);
  const l3 = bisect(gLine, -1.5, X_SUN - 0.5);
  lagrangeCache = {
    l1, l2, l3,
    // Signed distance from the Earth along the Sun-Earth line, km, positive
    // away from the Sun (the same sign convention the level 1 view uses).
    l1Km: ndToKm(l1 - X_EARTH),
    l2Km: ndToKm(l2 - X_EARTH),
    l3Km: ndToKm(l3 - X_EARTH),
  };
  return lagrangeCache;
}

// The textbook approximation for how far L1 and L2 sit from the smaller
// body: the Hill radius of the Earth, a * cbrt(mu / 3). Close, not exact.
export function hillKm() {
  return AU_KM * Math.cbrt(MU / 3);
}

/* ---------- Instability near L2 ---------- */

// Linearise the motion about L2. With A the combined pull of the two masses
// felt along the line, the pull's slope is 1 + 2A along it and 1 - A across
// it, and the four-dimensional system has one growing mode, one decaying
// mode and a pair of steady oscillations. The growing one is why the point
// is a place to hover and not a place to sit.
export function linearAt(xPoint) {
  const r2 = Math.abs(xPoint - X_EARTH);
  const r1 = Math.abs(xPoint - X_SUN);
  const A = (1 - MU) / r1 ** 3 + MU / r2 ** 3;
  const Uxx = 1 + 2 * A;
  const Uyy = 1 - A;
  const B = 4 - Uxx - Uyy;
  const C = Uxx * Uyy;
  const disc = B * B - 4 * C;
  const s2grow = (-B + Math.sqrt(disc)) / 2;
  const s2osc = (-B - Math.sqrt(disc)) / 2;
  return { A, Uxx, Uyy, lambda: Math.sqrt(s2grow), omega: Math.sqrt(-s2osc) };
}

export function l2Linear() {
  return linearAt(lagrange().l2);
}

// How long a small offset from L2 takes to double, in days, from the growth
// rate above. The check compares this against a run of the full equations.
export function doublingDays() {
  return (Math.LN2 / l2Linear().lambda) * TU_DAYS;
}
export function efoldDays() {
  return (1 / l2Linear().lambda) * TU_DAYS;
}

// The left eigenvector of the linearised system for the growing mode:
// u = ell . (dx, dy, dvx, dvy) obeys u' = lambda u exactly, whatever the
// other three modes are doing. The station-keeping helper uses it to see how
// much of the probe's state is the growing part, which is all that needs
// cancelling.
let ellCache = null;
export function unstableCoordinate() {
  if (ellCache) return ellCache;
  const { Uxx, Uyy, lambda } = l2Linear();
  // A * state = state'. Rows of A: dx' = vx, dy' = vy, dvx' = Uxx dx + 2 vy, dvy' = Uyy dy - 2 vx.
  const A = [
    [0, 0, 1, 0],
    [0, 0, 0, 1],
    [Uxx, 0, 0, 2],
    [0, Uyy, -2, 0],
  ];
  // ell A = lambda ell  <=>  (A^T - lambda I) ell^T = 0. Fix ell[3] = 1 and
  // solve the first three rows.
  const M = [0, 1, 2].map((i) => [0, 1, 2].map((j) => A[j][i] - (i === j ? lambda : 0)));
  const rhs = [0, 1, 2].map((i) => -(A[3][i]));
  // 3x3 Gaussian elimination with partial pivoting.
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    [rhs[c], rhs[p]] = [rhs[p], rhs[c]];
    for (let r = c + 1; r < 3; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k < 3; k++) M[r][k] -= f * M[c][k];
      rhs[r] -= f * rhs[c];
    }
  }
  const ell = [0, 0, 0, 1];
  for (let r = 2; r >= 0; r--) {
    let sum = rhs[r];
    for (let k = r + 1; k < 3; k++) sum -= M[r][k] * ell[k];
    ell[r] = sum / M[r][r];
  }
  ellCache = ell;
  return ell;
}

/* ---------- Level 1: let it go and watch ---------- */

// Release a probe at rest in the turning frame, xKm along the Sun-Earth line
// from the Earth (positive away from the Sun) and yKm to the side, and follow
// it. It stops at the first of: coming within CAPTURE_KM of the Earth
// ("falls onto it"), getting LEAVE_KM from where it was let go ("gone"), or
// one model year ("stayed"). The time it took is the "linger time", the
// number the visitor hunts for: it is longest at the balance points.
export function release(xKm, yKm = 0, opts = {}) {
  const h = opts.h ?? H_RELEASE;
  const leaveKm = opts.leaveKm ?? LEAVE_KM;
  const captureKm = opts.captureKm ?? CAPTURE_KM;
  const maxT = opts.maxT ?? YEAR_ND;
  const sampleEvery = opts.sample ?? SAMPLE_ND;
  const s = new Float64Array([X_EARTH + xKm / AU_KM, yKm / AU_KM, 0, 0]);
  const x0 = s[0];
  const y0 = s[1];
  const C0 = jacobi(s);
  const path = [[xKm, yKm]];
  const earthKm = (st) => Math.hypot(st[0] - X_EARTH, st[1]) * AU_KM;
  if (earthKm(s) < captureKm) {
    return { outcome: "earth", days: 0, path, xKm, yKm, jacobiDrift: 0, lingerNd: 0 };
  }
  let t = 0;
  let nextSample = sampleEvery;
  let outcome = "stayed";
  let tEnd = maxT;
  const prev = new Float64Array(4);
  const leaveNd = leaveKm / AU_KM;
  let worstC = 0;
  while (t < maxT) {
    prev.set(s);
    rk4(s, h);
    t += h;
    const dC = Math.abs(jacobi(s) - C0);
    if (dC > worstC) worstC = dC;
    const dEarth = earthKm(s);
    const dMoved = Math.hypot(s[0] - x0, s[1] - y0);
    let frac = null;
    let why = null;
    if (dEarth < captureKm) {
      // Interpolate where the crossing happened inside the step so a halved
      // step gives the same time to a fraction of a step, not to a whole one.
      const dPrev = Math.hypot(prev[0] - X_EARTH, prev[1]) * AU_KM;
      frac = (dPrev - captureKm) / (dPrev - dEarth);
      why = "earth";
    } else if (dMoved > leaveNd) {
      const dPrev = Math.hypot(prev[0] - x0, prev[1] - y0);
      frac = (leaveNd - dPrev) / (dMoved - dPrev);
      why = "left";
    }
    if (why) {
      outcome = why;
      tEnd = t - h + h * Math.min(1, Math.max(0, frac));
      path.push([ndToKm(s[0] - X_EARTH), ndToKm(s[1])]);
      break;
    }
    if (t >= nextSample) {
      path.push([ndToKm(s[0] - X_EARTH), ndToKm(s[1])]);
      nextSample += sampleEvery;
    }
  }
  if (outcome === "stayed") path.push([ndToKm(s[0] - X_EARTH), ndToKm(s[1])]);
  return { outcome, days: tEnd * TU_DAYS, lingerNd: tEnd, path, xKm, yKm, jacobiDrift: worstC / Math.abs(C0) };
}

/* ---------- Level 2: keep it parked ---------- */

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The disturbances. Every KICK_EVERY_DAYS days the probe's velocity is
// changed by a random amount in a random direction, standing in for the
// small errors a real flight team has to live with (a position that is not
// known exactly, a thruster that does not fire exactly as asked, sunlight
// pushing on the shield). The 21 days is borrowed from the real plan: STScI
// says Webb's burns are at least 21 days apart, because the orbit has to be
// tracked for about 19 days before the next burn can be worked out. It is
// not a measured interval between disturbances. The sizes and the seed are
// the exhibit's own, so that a visitor's second try faces the same year as
// their first and the scores can be compared.
export function makeKicks(seed = 7, years = 1) {
  const rnd = mulberry32(seed);
  const kicks = [];
  const every = KICK_EVERY_DAYS / TU_DAYS;
  for (let t = every; t < years * YEAR_ND; t += every) {
    const mag = cmsToNd(KICK_MIN_CMS + (KICK_MAX_CMS - KICK_MIN_CMS) * rnd());
    const ang = rnd() * 2 * Math.PI;
    kicks.push({ t, dvx: mag * Math.cos(ang), dvy: mag * Math.sin(ang), cms: (mag * V_UNIT_KMS) * 1e5 });
  }
  return kicks;
}

// A hold: the probe sits at L2, at rest, and the clock runs. The state is
// kept relative to L2 in km for the page and in model units inside.
export function makeHold(opts = {}) {
  const L = lagrange();
  return {
    h: opts.h ?? H_HOLD,
    seed: opts.seed ?? 7,
    kicks: makeKicks(opts.seed ?? 7),
    nextKick: 0,
    s: new Float64Array([L.l2, 0, 0, 0]),
    xL2: L.l2,
    t: 0,
    nudges: [], // {t, dir}
    dvCms: 0,
    outDay: null, // day the probe left the box, or null
    trail: [[0, 0, 0]],
    lastTrail: 0,
    kickLog: [], // {t, cms}
  };
}

export function holdPosKm(hd) {
  return [ndToKm(hd.s[0] - hd.xL2), ndToKm(hd.s[1])];
}
export function holdSpeedCms(hd) {
  return [hd.s[2] * V_UNIT_KMS * 1e5, hd.s[3] * V_UNIT_KMS * 1e5];
}
export function holdInside(hd) {
  const [x, y] = holdPosKm(hd);
  return Math.abs(x) <= BOX_KM && Math.abs(y) <= BOX_KM;
}
export function holdDay(hd) {
  return hd.t * TU_DAYS;
}

// Directions of a nudge in the turning frame: +x is away from the Sun (the
// way the Earth is as seen from the Sun, and the way the probe is from the
// Earth), +y is the way the Earth is moving round the Sun.
export const DIRS = {
  "+x": [1, 0], "-x": [-1, 0], "+y": [0, 1], "-y": [0, -1],
};

export function nudge(hd, dir) {
  const d = DIRS[dir];
  if (!d || hd.outDay !== null) return false;
  hd.s[2] += d[0] * NUDGE_ND;
  hd.s[3] += d[1] * NUDGE_ND;
  hd.nudges.push({ t: hd.t, dir });
  hd.dvCms += NUDGE_CMS;
  return true;
}

// Advance a hold by dt model time units, applying any disturbance whose time
// falls inside. Stops (and records the day) the moment the probe is outside
// the box; after that it only flies on, so the picture can show where it went.
export function advance(hd, dt, { stopAtExit = false } = {}) {
  const end = hd.t + dt;
  while (hd.t < end - 1e-12) {
    let step = Math.min(hd.h, end - hd.t);
    const k = hd.kicks[hd.nextKick];
    if (k && hd.t + step >= k.t) step = Math.max(1e-9, k.t - hd.t);
    rk4(hd.s, step);
    hd.t += step;
    if (k && hd.t >= k.t - 1e-12) {
      hd.s[2] += k.dvx;
      hd.s[3] += k.dvy;
      hd.kickLog.push({ t: k.t, cms: k.cms });
      hd.nextKick++;
    }
    if (hd.outDay === null && !holdInside(hd)) {
      hd.outDay = hd.t * TU_DAYS;
      if (stopAtExit) break;
    }
    if (hd.t - hd.lastTrail >= 0.01) {
      const [x, y] = holdPosKm(hd);
      hd.trail.push([x, y, hd.t]);
      hd.lastTrail = hd.t;
    }
  }
  return hd;
}

// Where the probe would be after `days` more days if nothing else happened to
// it: no more disturbances, no more nudges. The page draws it as a hollow
// ring so a visitor can see where a drift is heading before it gets there.
// It works on a copy and leaves the real hold alone.
export function holdAhead(hd, days) {
  const c = {
    h: hd.h, kicks: [], nextKick: 0, s: Float64Array.from(hd.s), xL2: hd.xL2, t: hd.t,
    outDay: hd.outDay, trail: [], lastTrail: Infinity, kickLog: [],
  };
  advance(c, days / TU_DAYS);
  return holdPosKm(c);
}

// A whole year with no nudges at all, for the page's "what if nobody does
// anything" picture. Returns the finished hold, which has the trail and the
// day it left the box.
export function unaidedYear(opts = {}) {
  const hd = makeHold(opts);
  advance(hd, YEAR_ND);
  return hd;
}

// How much of the probe's state is the growing mode, in km (position
// units). Zero means nothing is growing; the autopilot spends propellant only
// when this is larger than it can stand.
export function growingMode(hd) {
  const ell = unstableCoordinate();
  const d = [hd.s[0] - hd.xL2, hd.s[1], hd.s[2], hd.s[3]];
  return d[0] * ell[0] + d[1] * ell[1] + d[2] * ell[2] + d[3] * ell[3];
}

// A simple rule that plays the level, so the page can show what a tidy hand
// costs and the check can confirm a hold is possible at all. Every
// DECIDE_DAYS it looks at the growing part of the state and, if it is above
// a threshold, fires whichever of the four nudges shrinks it most. This is
// the exhibit's own rule, not what the Webb flight team do.
export const DECIDE_DAYS = 2;
export function autopilot(opts = {}) {
  const hd = makeHold(opts);
  const ell = unstableCoordinate();
  const thresh = opts.threshold ?? 0.6 * NUDGE_ND * Math.max(Math.abs(ell[2]), Math.abs(ell[3]));
  const dt = DECIDE_DAYS / TU_DAYS;
  const years = opts.years ?? 1;
  while (hd.t < years * YEAR_ND - 1e-9 && hd.outDay === null) {
    advance(hd, dt);
    const u = growingMode(hd);
    if (Math.abs(u) > thresh) {
      let best = null;
      let bestAbs = Math.abs(u);
      for (const k of Object.keys(DIRS)) {
        const d = DIRS[k];
        const v = Math.abs(u + NUDGE_ND * (ell[2] * d[0] + ell[3] * d[1]));
        if (v < bestAbs) { bestAbs = v; best = k; }
      }
      if (best) nudge(hd, best);
    }
  }
  return hd;
}

// A reference figure, not a bound: the cost of cancelling the growing part of
// every disturbance in full, one by one. Each disturbance adds a growing-mode
// amount |ell . kick|, and a nudge can cancel at most NUDGE_ND * max|ell_v| of
// it. A hold can cost less than this, because a disturbance that is small
// enough to leave the probe inside the box, or that comes late in the year,
// need not be cancelled at all (a looser rule that lets the error build up
// before it fires holds the year for less). The page does not show it as a
// limit; the check only uses it as a rough scale for the tidy rule.
export function holdCancelAllCms(seed = 7, years = 1) {
  const ell = unstableCoordinate();
  const vmax = Math.max(Math.abs(ell[2]), Math.abs(ell[3]));
  let total = 0;
  for (const k of makeKicks(seed, years)) total += Math.abs(ell[2] * k.dvx + ell[3] * k.dvy);
  return (total / (vmax * NUDGE_ND)) * NUDGE_CMS; // nudges' worth, in cm/s
}

/* ---------- Level 3: what the shield has to cover ---------- */

// The fraction of the whole sky between two angles from a fixed direction
// (the Sun). Between 85 and 135 degrees this is the "field of regard"; STScI
// gives it as about 39% of the sky, which the check compares.
export function skyFraction(fromDeg, toDeg) {
  const d = Math.PI / 180;
  return (Math.cos(fromDeg * d) - Math.cos(toDeg * d)) / 2;
}

// The angular width of a sphere of radius r seen from distance d.
export function angularDiameterDeg(radiusKm, distKm) {
  return (2 * Math.asin(Math.min(1, radiusKm / distKm)) * 180) / Math.PI;
}

// At the L2 point itself the Sun and the Earth are in exactly opposite
// directions along the line, so the angle between them is zero as seen from
// the telescope looking at the shield. The Moon is within the angle its orbit
// subtends from there. Both are model outputs.
export function moonSpreadDeg() {
  const d = Math.abs(lagrange().l2Km);
  return (Math.asin(MOON_ORBIT_KM / d) * 180) / Math.PI;
}

// How much of the sky the Earth covers from a circular orbit at altKm: the
// cap of half-angle asin(R / (R + alt)).
export function earthSkyFraction(altKm) {
  const half = Math.asin(EARTH_RADIUS_KM / (EARTH_RADIUS_KM + altKm));
  return (1 - Math.cos(half)) / 2;
}
export function earthHalfAngleDeg(altKm) {
  return (Math.asin(EARTH_RADIUS_KM / (EARTH_RADIUS_KM + altKm)) * 180) / Math.PI;
}
export function lowOrbitPeriodMin(altKm) {
  const a = EARTH_RADIUS_KM + altKm;
  return (2 * Math.PI * Math.sqrt(a ** 3 / 398600.4418)) / 60;
}
// Fraction of a low circular orbit spent in the Earth's shadow with the Sun
// in the orbit plane (the longest night).
export function shadowFraction(altKm) {
  return Math.asin(EARTH_RADIUS_KM / (EARTH_RADIUS_KM + altKm)) / Math.PI;
}

// Webb's sourced solar elongation limits (STScI JWST Field of Regard).
export const FOR_MIN_DEG = 85;
export const FOR_MAX_DEG = 135;
export const FOR_SKY_FRACTION_REAL = 0.39;

// The page's real numbers, in one place, each with where it was read. They
// are never used in a computation; they are only printed next to the model's.
export const REAL = {
  l2DistanceKm: 1.5e6, // NASA Webb orbit page: "1.5 million kilometers (1 million miles) away from the Earth"
  launch: "25 December 2021, 12:20 UTC", // NASA Webb fact sheet and launch page
  insertion: "24 January 2022", // NASA Webb blog: "Orbital Insertion Burn a Success, Webb Arrives at L2"
  insertionBurnS: 297,
  insertionBurnMs: 1.6,
  haloMinKm: 250000, // STScI JWST Orbit
  haloMaxKm: 832000,
  haloPeriodMonths: 6,
  skEveryDays: 42, // STScI JWST Orbit: nominal, on average
  skPlannedDays: 21, // Dichmann et al.; Richon et al.
  skFirstCms: [10.49, 8.78, 8.70, 3.18], // Richon et al., Table 6, achieved
  skBudgetMs: 26.5, // Richon et al., 10.5 years
  skBudgetYears: 10.5,
  skPerYearMs: 2.5,
  propellantYears: 20, // Richon et al.: "over 20 years of propellant"; STScI: "more than 20 additional years"
  shieldM: [21.197, 14.162], // NASA Webb sunshield page
  shieldLayers: 5,
  hotK: 383, // NASA Webb sunshield page: maximum modelled temperature on the outermost layer
  coldK: 36, // minimum modelled temperature on the coldest layer
  telescopeUnderK: 50,
  earthSunMaxDeg: 33, // STScI: maximum Earth-Sun angle seen from Webb
};
