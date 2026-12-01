// Does the "Park a telescope at L2" exhibit compute what its model says?
//
// The module under test (public/assets/js/systems/webb-l2.js) integrates the
// planar Sun-Earth restricted three-body problem in the frame that turns with
// the Sun-Earth line. This file does these things to it:
//
//   1. Solves for L1 and L2 a second way (the same balance written in the
//      inertial frame, with Newton's method) and compares both with the Hill
//      approximation and with the roughly 1.5 million km NASA gives.
//   2. Integrates a release a second way entirely: in the inertial frame, with
//      the Sun and Earth moved along their circles by hand, and turns the
//      answer into the rotating frame at the end.
//   3. Follows the Jacobi constant along a coasting run.
//   4. Halves the step and asks every answer to move by under 1 percent.
//   5. Checks that a probe let go exactly at L2 stays far longer than one
//      let go 1 percent away, and that the growth rate of a small offset
//      matches the eigenvalue found separately by a numeric Jacobian.
//   6. Checks the station-keeping helpers: the delta-v adds up, a tidy rule
//      can hold the box for the year, doing nothing cannot.
//   7. Checks the field-of-regard and low-orbit geometry against the sourced
//      39 percent and against hand-worked angles.
//
// Run: node tools/webb-l2-check.mjs

import { readFileSync } from "node:fs";
import * as W from "../public/assets/js/systems/webb-l2.js";

let failures = 0;
function ok(label, cond, detail = "") {
  if (!cond) failures++;
  console.log(`${cond ? "ok  " : "FAIL"}  ${label}${detail ? "  " + detail : ""}`);
}
function near(label, got, want, tol, unit = "") {
  const pass = Number.isFinite(got) && Math.abs(got - want) <= tol;
  ok(label, pass, `got ${got.toPrecision(7)} ${unit} want ${want.toPrecision(7)} +/- ${tol}`);
}
const rel = (a, b) => Math.abs(a - b) / Math.abs(b);

/* ---------- Constants typed in again from the sources ---------- */

const AU = 149.598e6; // NASA Earth fact sheet
const GM_S = 132712e6; // NASA Sun fact sheet
const RATIO = 332900; // NASA Sun fact sheet
const GM_E = GM_S / RATIO;

/* ---------- 1. The balance points, a second way ---------- */

{
  // Inertial-frame statement of "no net push": a body on the line, at x from
  // the centre of mass, moves on a circle at the frame's rate n, so the
  // centripetal acceleration it needs, n^2 x, must equal what the two bodies
  // supply. Written with signs so one function covers both sides of the Earth.
  const n2 = (GM_S + GM_E) / AU ** 3;
  const dS = (GM_E / (GM_S + GM_E)) * AU; // the Sun's distance from the centre of mass
  const xE = AU - dS; // the Earth's
  const f = (x) => n2 * x - (GM_S * Math.sign(x + dS)) / (x + dS) ** 2 - (GM_E * Math.sign(x - xE)) / (x - xE) ** 2;
  function newton(x) {
    for (let i = 0; i < 80; i++) {
      const h = 1;
      const d = (f(x + h) - f(x - h)) / (2 * h);
      const step = f(x) / d;
      x -= step;
      if (Math.abs(step) < 1e-3) break;
    }
    return x;
  }
  const l1 = newton(xE - 1.5e6);
  const l2 = newton(xE + 1.5e6);
  const L = W.lagrange();
  near("L1 from the module matches Newton in the inertial statement (km from Earth)", L.l1Km, l1 - xE, 5, "km");
  near("L2 from the module matches Newton in the inertial statement (km from Earth)", L.l2Km, l2 - xE, 5, "km");
  const hill = AU * Math.cbrt(1 / (RATIO + 1) / 3);
  ok("L2 within 1% of the Hill approximation (mu/3)^(1/3)", rel(L.l2Km, hill) < 0.01, `${L.l2Km.toFixed(0)} vs ${hill.toFixed(0)} km`);
  ok("L1 within 1% of the Hill approximation", rel(-L.l1Km, hill) < 0.01, `${(-L.l1Km).toFixed(0)} vs ${hill.toFixed(0)} km`);
  ok("L2 within 2% of NASA's 1.5 million km", rel(L.l2Km, W.REAL.l2DistanceKm) < 0.02, `${L.l2Km.toFixed(0)} km`);
  ok("L1 is on the Sun side and L2 on the far side", L.l1Km < 0 && L.l2Km > 0);
  ok("L2 is farther from Earth than L1", L.l2Km > -L.l1Km);
  for (const [name, x] of [["L1", L.l1], ["L2", L.l2]]) {
    const p = W.pulls(x, 0, 0, 0);
    ok(`${name}: the three pulls cancel`, Math.hypot(...p.net) < 1e-9, `|net| ${Math.hypot(...p.net).toExponential(2)}`);
  }
  near("model year in days vs the sourced sidereal year 365.256", W.YEAR_DAYS, 365.256, 0.1, "d");
}

/* ---------- 2. A whole release in the inertial frame ---------- */

{
  // Same physics, different coordinates: the Sun and the Earth are put on
  // their circles by cos and sin of n t, the probe feels only their two
  // gravitational pulls, and the answer is turned back into the rotating
  // frame at the end. No Coriolis or centrifugal term is written anywhere,
  // so a mistake in those in the module would show.
  const n = Math.sqrt((GM_S + GM_E) / AU ** 3);
  const dS = (GM_E / (GM_S + GM_E)) * AU;
  const dE = AU - dS;
  function inertial(xKm, yKm, days, dt) {
    const x0 = dE + xKm;
    let s = [x0, yKm, -n * yKm, n * x0]; // at rest in the turning frame: v = n cross r
    const f = (s, t) => {
      const c = Math.cos(n * t), sn = Math.sin(n * t);
      const sx = -dS * c, sy = -dS * sn;
      const ex = dE * c, ey = dE * sn;
      const r1 = Math.hypot(s[0] - sx, s[1] - sy), r2 = Math.hypot(s[0] - ex, s[1] - ey);
      return [
        s[2], s[3],
        (-GM_S * (s[0] - sx)) / r1 ** 3 + (-GM_E * (s[0] - ex)) / r2 ** 3,
        (-GM_S * (s[1] - sy)) / r1 ** 3 + (-GM_E * (s[1] - ey)) / r2 ** 3,
      ];
    };
    let t = 0;
    const T = days * 86400;
    while (t < T - 1e-6) {
      const h = Math.min(dt, T - t);
      const k1 = f(s, t);
      const k2 = f(s.map((v, i) => v + 0.5 * h * k1[i]), t + h / 2);
      const k3 = f(s.map((v, i) => v + 0.5 * h * k2[i]), t + h / 2);
      const k4 = f(s.map((v, i) => v + h * k3[i]), t + h);
      s = s.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
      t += h;
    }
    const c = Math.cos(n * T), sn = Math.sin(n * T);
    return [s[0] * c + s[1] * sn - dE, -s[0] * sn + s[1] * c]; // km from the Earth, turning frame
  }
  const L = W.lagrange();
  const x0 = L.l2Km - 40000;
  const mine = inertial(x0, 0, 25, 600);
  const s = new Float64Array([1 - W.MU + x0 / W.AU_KM, 0, 0, 0]);
  let t = 0;
  const T = (25 * 86400) / W.TU_S;
  while (t < T - 1e-12) { const step = Math.min(W.H_RELEASE, T - t); W.rk4(s, step); t += step; }
  const theirs = [(s[0] - (1 - W.MU)) * W.AU_KM, s[1] * W.AU_KM];
  const dist = Math.hypot(theirs[0] - mine[0], theirs[1] - mine[1]);
  const moved = Math.hypot(mine[0] - x0, mine[1]);
  ok("a 25 day drift is large enough to test (more than 30,000 km)", moved > 3e4, `${moved.toFixed(0)} km`);
  ok("the inertial-frame integration agrees with the turning-frame one to 0.1% of the drift", dist < 0.001 * moved, `${dist.toFixed(1)} km apart over ${moved.toFixed(0)} km`);
}

/* ---------- 3. Jacobi constant ---------- */

{
  const L = W.lagrange();
  let w = 0;
  for (const x of [L.l2Km - 30000, L.l2Km + 60000, L.l1Km + 20000, 400000, -700000]) {
    const r = W.release(x, 15000, { maxT: 3, leaveKm: 1e9 });
    w = Math.max(w, r.jacobiDrift);
  }
  ok("Jacobi constant stays within 1e-9 of itself over a coasting run", w < 1e-9, `worst ${w.toExponential(2)}`);
  const s = new Float64Array([1 - W.MU + 0.012, 0.004, 0.002, -0.001]);
  const c0 = W.jacobi(s);
  for (let i = 0; i < 10000; i++) W.rk4(s, 2e-4);
  const d = Math.abs(W.jacobi(s) - c0) / Math.abs(c0);
  ok("Jacobi constant holds with a starting velocity too", d < 1e-9, d.toExponential(2));
}

/* ---------- 4. Halving the step ---------- */

{
  const L = W.lagrange();
  const starts = [[L.l2Km + 20000, 0], [L.l2Km - 30000, 0], [L.l1Km + 15000, 0], [800000, 50000], [L.l2Km + 20000, 90000], [-600000, 0]];
  let worst = 0, flips = 0;
  for (const [x, y] of starts) {
    const a = W.release(x, y, { h: W.H_RELEASE });
    const b = W.release(x, y, { h: W.H_RELEASE / 2 });
    if (a.outcome !== b.outcome) flips++;
    worst = Math.max(worst, rel(a.days, b.days));
  }
  ok("halving the level 1 step never changes an outcome", flips === 0, `${flips} flips`);
  ok("halving the level 1 step moves the time by less than 1%", worst < 0.01, `worst ${(worst * 100).toFixed(5)}%`);

  // The day of leaving the box is read at a step's end, so it is only as fine
  // as the step; the positions below are the better evidence for the step.
  const a = W.makeHold(), b = W.makeHold({ h: W.H_HOLD / 2 });
  W.advance(a, W.YEAR_ND, { stopAtExit: true });
  W.advance(b, W.YEAR_ND, { stopAtExit: true });
  ok("halving the level 2 step moves the day the probe leaves the box by less than 1%", a.outDay !== null && rel(a.outDay, b.outDay) < 0.01, `${a.outDay} vs ${b.outDay}`);
  {
    // Position after 150 days at h, h/2 and 2h: a half step and a double step
    // must agree to a small fraction of the 100 km box.
    const at150 = (h) => { const q = W.makeHold({ h }); W.advance(q, 150 / W.TU_DAYS); return W.holdPosKm(q); };
    const p1 = at150(W.H_HOLD), p2 = at150(W.H_HOLD / 2), p3 = at150(W.H_HOLD * 2);
    const d12 = Math.hypot(p1[0] - p2[0], p1[1] - p2[1]);
    const d13 = Math.hypot(p1[0] - p3[0], p1[1] - p3[1]);
    ok("the level 2 day-150 position agrees to under 0.01 km when the step is halved or doubled", d12 < 0.01 && d13 < 0.01, `halved ${d12.toExponential(1)} km, doubled ${d13.toExponential(1)} km`);
  }
  const A = W.makeHold(), B = W.makeHold({ h: W.H_HOLD / 2 });
  W.advance(A, 100 / W.TU_DAYS);
  W.advance(B, 100 / W.TU_DAYS);
  const pa = W.holdPosKm(A), pb = W.holdPosKm(B);
  const mag = Math.hypot(...pa);
  ok("halving the level 2 step moves the 100 day position by less than 1%", Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) < 0.01 * mag, `${mag.toFixed(2)} km`);
}

/* ---------- 5. Exactly at L2 versus 1% away; growth rate ---------- */

{
  const L = W.lagrange();
  const exact = W.release(L.l2Km, 0);
  const off = W.release(L.l2Km * 1.01, 0);
  ok("a probe let go exactly at L2 stays the whole year", exact.outcome === "stayed", `${exact.days.toFixed(1)} d`);
  ok("a probe 1% from L2 is gone in under 120 days", off.outcome === "left" && off.days < 120, `${off.days.toFixed(1)} d`);
  ok("exactly at L2 stays at least three times longer than 1% away", exact.days > 3 * off.days);

  // The growth rate, found without the module's linear formula: numeric
  // Jacobian of the module's pulls, its matrix exponential by Taylor series,
  // then power iteration for the largest real growth.
  const f = (s) => { const p = W.pulls(s[0], s[1], s[2], s[3]); return [s[2], s[3], p.net[0], p.net[1]]; };
  const base = [L.l2, 0, 0, 0];
  const J = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
  for (let j = 0; j < 4; j++) {
    const e = 1e-6;
    const p = base.slice(), m = base.slice();
    p[j] += e; m[j] -= e;
    const fp = f(p), fm = f(m);
    for (let i = 0; i < 4; i++) J[i][j] = (fp[i] - fm[i]) / (2 * e);
  }
  const dt = 0.05;
  const mul = (A, B) => A.map((r, i) => B[0].map((_, j) => r.reduce((s, _x, k) => s + A[i][k] * B[k][j], 0)));
  let E = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  let term = E.map((r) => r.slice());
  const Jd = J.map((r) => r.map((v) => v * dt));
  for (let k = 1; k < 30; k++) {
    term = mul(term, Jd).map((r) => r.map((v) => v / k));
    E = E.map((r, i) => r.map((v, j) => v + term[i][j]));
  }
  let v = [1, 0.3, -0.2, 0.7];
  let lam = 0;
  for (let i = 0; i < 400; i++) {
    const w = E.map((r) => r.reduce((s, a, k) => s + a * v[k], 0));
    const nrm = Math.hypot(...w);
    lam = Math.log(nrm / Math.hypot(...v)) / dt;
    v = w.map((x) => x / nrm);
  }
  near("growth rate of the linear model matches the numeric Jacobian's largest eigenvalue", W.l2Linear().lambda, lam, 1e-6);
  const dbl = W.doublingDays();
  ok("doubling time is in the linear-stability range for a point this far out (10 to 25 days)", dbl > 10 && dbl < 25, `${dbl.toFixed(2)} d, e-folding ${W.efoldDays().toFixed(2)} d`);

  // The full equations agree: the growing-mode coordinate of a small offset
  // multiplies by e^(lambda t), whatever the other modes are doing.
  const ell = W.unstableCoordinate();
  const eps = 1e-9;
  const s = new Float64Array([L.l2 + eps, 0.3 * eps, 0.1 * eps, -0.2 * eps]);
  const u = (st) => ell[0] * (st[0] - L.l2) + ell[1] * st[1] + ell[2] * st[2] + ell[3] * st[3];
  const u0 = u(s);
  const T = 1.0;
  for (let i = 0; i < T / 2e-4; i++) W.rk4(s, 2e-4);
  const measured = Math.log(u(s) / u0) / T;
  near("the full equations grow the unstable coordinate at the linear rate", measured, W.l2Linear().lambda, 1e-3);

  // Straight off a run: after the transient, one doubling time doubles the offset.
  const s2 = new Float64Array([L.l2 + 1e-9, 0, 0, 0]);
  const dblNd = W.doublingDays() / W.TU_DAYS;
  const nSteps = Math.round(dblNd / 2e-4);
  const pos = [];
  for (let k = 0; k <= 8; k++) {
    pos.push(Math.hypot(s2[0] - L.l2, s2[1]));
    for (let i = 0; i < nSteps; i++) W.rk4(s2, dblNd / nSteps);
  }
  const ratio = pos[8] / pos[7];
  ok("after the transient, one model doubling time doubles the offset (1.8 to 2.2)", ratio > 1.8 && ratio < 2.2, `ratio ${ratio.toFixed(3)}`);
}

/* ---------- 6. Station keeping ---------- */

{
  const kicks = W.makeKicks(7);
  const gaps = kicks.slice(1).map((k, i) => (k.t - kicks[i].t) * W.TU_DAYS);
  ok("disturbances come every 21 days", gaps.every((g) => Math.abs(g - 21) < 1e-6) && Math.abs(kicks[0].t * W.TU_DAYS - 21) < 1e-6, `${kicks.length} in a year`);
  const lo = Math.min(...kicks.map((k) => k.cms)), hi = Math.max(...kicks.map((k) => k.cms));
  ok("every disturbance is between 0.5 and 1.5 cm/s", lo >= 0.5 - 1e-9 && hi <= 1.5 + 1e-9, `${lo.toFixed(2)} to ${hi.toFixed(2)}`);
  ok("the same seed gives the same year", JSON.stringify(W.makeKicks(7)) === JSON.stringify(kicks));

  const none = W.makeHold();
  W.advance(none, W.YEAR_ND, { stopAtExit: true });
  ok("doing nothing leaves the box before the year is out", none.outDay !== null && none.outDay < 365, `day ${none.outDay && none.outDay.toFixed(1)}`);

  const ap = W.autopilot();
  ok("the tidy rule holds the box for the whole year", ap.outDay === null && ap.t >= W.YEAR_ND - 1e-6, `${ap.nudges.length} nudges`);
  near("delta-v total equals the number of nudges times the nudge size", ap.dvCms, ap.nudges.length * W.NUDGE_CMS, 1e-9, "cm/s");
  let dv = 0;
  for (const nd of ap.nudges) { const d = W.DIRS[nd.dir]; dv += Math.hypot(d[0], d[1]) * W.NUDGE_CMS; }
  near("delta-v recomputed from the nudge log", dv, ap.dvCms, 1e-9, "cm/s");
  // A reference scale, not a bound: cancelling every disturbance in full. A
  // looser rule can hold the year for less (that is why the page does not call
  // it a floor), so this only checks the tidy rule is the right size.
  const cancelAll = W.holdCancelAllCms();
  ok("the tidy rule costs about as much as cancelling every disturbance (0.3 to 3 times)",
    ap.dvCms > 0.3 * cancelAll && ap.dvCms < 3 * cancelAll + 2 * W.NUDGE_CMS, `rule ${ap.dvCms.toFixed(1)} cm/s, cancel-all ${cancelAll.toFixed(1)} cm/s`);
  // Sweep the rule's threshold: every run that holds the year is a valid hold,
  // and a looser one may cost less than cancel-all. The sweep only has to show
  // the cost is a smooth scale and some setting holds.
  {
    const base = 0.6 * W.NUDGE_ND * Math.max(Math.abs(W.unstableCoordinate()[2]), Math.abs(W.unstableCoordinate()[3]));
    let held = 0;
    for (const f of [0.5, 0.8, 1, 1.3, 2]) {
      const r = W.autopilot({ threshold: base * f });
      if (r.outDay === null) { held++; near("sweep run: delta-v equals nudges times nudge size", r.dvCms, r.nudges.length * W.NUDGE_CMS, 1e-9, "cm/s"); }
    }
    ok("at least three of five rule thresholds hold the year", held >= 3, `${held} of 5`);
  }
  const perYear = ap.dvCms / 100;
  ok("the exhibit's tidy yearly delta-v is below Webb's real 2.5 m/s a year (its disturbances are smaller, and the page says so)", perYear < W.REAL.skPerYearMs, `${perYear.toFixed(2)} m/s`);
  ok("nudges are refused after the box is left", W.nudge(none, "+x") === false);
}

/* ---------- 7. Geometry ---------- */

{
  near("85 to 135 degrees covers about 39% of the sky (STScI)", W.skyFraction(85, 135), W.FOR_SKY_FRACTION_REAL, 0.01);
  near("0 to 180 covers all of it", W.skyFraction(0, 180), 1, 1e-12);
  near("0 to 90 covers half", W.skyFraction(0, 90), 0.5, 1e-12);
  const moon = W.moonSpreadDeg();
  near("the Moon's orbit seen from L2 spans about 14.9 degrees", moon, (Math.asin(384400 / W.lagrange().l2Km) * 180) / Math.PI, 1e-9, "deg");
  ok("that spread is inside the 33 degree Earth-Sun angle limit STScI gives for the halo", moon < W.REAL.earthSunMaxDeg);
  near("Earth's angular radius from 560 km", W.earthHalfAngleDeg(560), (Math.asin(6378.137 / (6378.137 + 560)) * 180) / Math.PI, 1e-9, "deg");
  ok("the Earth fills 20 to 35 percent of the sky from 560 km, not half", W.earthSkyFraction(560) > 0.2 && W.earthSkyFraction(560) < 0.35, `${(W.earthSkyFraction(560) * 100).toFixed(1)}%`);
  ok("the model orbit at 560 km takes about 96 minutes", Math.abs(W.lowOrbitPeriodMin(560) - 95.7) < 1, `${W.lowOrbitPeriodMin(560).toFixed(1)} min`);
  ok("the Sun seen from L2 is about half a degree across", Math.abs(W.angularDiameterDeg(W.SUN_RADIUS_KM, W.AU_KM + W.lagrange().l2Km) - 0.53) < 0.02);
}

/* ---------- Honesty on the page ---------- */

{
  let html = "", page = "";
  const src = readFileSync(new URL("../public/assets/js/systems/webb-l2.js", import.meta.url), "utf8");
  try {
    html = readFileSync(new URL("../public/space-lab/webb-l2.html", import.meta.url), "utf8");
    page = readFileSync(new URL("../public/assets/js/pages/webb-l2.js", import.meta.url), "utf8");
  } catch { /* page not written yet */ }
  if (html) {
    ok("the page says it is a simplified model and links the references", /Simplified model/.test(html) && /references\/index\.html#webb-l2/.test(html));
    ok("the page says the real Webb flies a halo orbit, not on the point", /halo/i.test(html + page));
  }
  ok("the module says Earth alone, no Moon, in its own header", /Earth is used alone/.test(src));
  // The wide-screen band: the stage stretches to the panel, the canvas must not
  // feed its own height back into it (contain: size) and sticks so a tall row
  // does not leave the plot below the fold. Only the CSS text is checked here;
  // how it looks at 881 to 1900 px still needs eyes.
  const css = readFileSync(new URL("../public/assets/css/webb-l2.css", import.meta.url), "utf8");
  ok("the wide stage uses contain: size and a sticky capped canvas", /\.wl-stage \{[^}]*contain:\s*size/.test(css) && /\.wl-stage canvas \{[^}]*position:\s*sticky[^}]*height:\s*min\(100%/.test(css));
}

if (failures) {
  console.log(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll Webb L2 checks passed.");
