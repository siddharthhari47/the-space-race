// Park a telescope at L2 — page controller.
//
// A short chain of steps, one visible in the panel at a time:
//
//   predict -> l1 (where does a probe stay?) -> l2 (keep it parked)
//           -> l3 (why one shield) -> done
//
// and then the results section under the exhibit, which scores the three
// predictions and sets the model's numbers beside the real ones.
//
// The three predictions come first and are not shown again until the end.
// Each is something the levels take apart, so a visitor who plays through has
// met the answer by the time the results arrive.
//
// Every number comes from systems/webb-l2.js. This file decides what to show
// and when, turns pointer positions into values with the canvas module's
// mapping, and formats. Where the page prints a number the model worked out
// it says so, and where it prints a real number it names the source, because
// the two are easy to mix up and this is a simplified model of a planar
// Sun-Earth system, not Webb's orbit. The real Webb flies a large halo orbit
// round L2, not a spot on it, and the page says that in plain words.

import { mountWebbL2 } from "../experiences/webb-l2.js";
import { prefersReducedMotion } from "../systems/stage.js";
import * as M from "../systems/webb-l2.js";

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

// A release plays at a pace that reads as a clock: a probe that is gone in a
// few days takes about a second, one that lingers for months takes several,
// so the wait itself tells the visitor which is which.
const runSeconds = (days) => Math.min(6, 1 + days / 25);
// Releases before the gate opens, and after which a way round it is offered.
const MIN_RELEASES = 3;
const GIVE_UP_AFTER = 8;
// Level 1 sliders and the view's limits (thousand km).
const X_MAX = 2000;
const Y_MAX = 1000;
// How close a release has to be to a balance point for the model to mark it
// (the exhibit's own rule).
const NEAR_KM = 100000;
// How long the flash on a nudge or a disturbance lasts, seconds.
const FLASH_S = 0.7;

const s = {
  step: "predict",
  pred: { dist: null, drift: null, shield: null },
  l1: { x: 600000, y: 0, dragging: false, marks: [], run: null, found: { l1: false, l2: false }, shown: false, best: 0 },
  l2: { hold: M.makeHold(), playing: false, speed: 5, attempts: 0, ended: null, bestDv: null, ghost: null, ghostKind: null, flash: null, kickFlash: 0, kicksSeen: 0 },
  l3: { theta: 60, seen: { in: false, near: false, far: false } },
  finished: false,
};

const live = $("[data-live]");
const status = $("[data-status]");
const canvas = $("#wl-canvas");
const stageEl = $(".wl-stage");
const STATUS = { predict: "Predict", l1: "Level 1", l2: "Level 2", l3: "Level 3", done: "Done" };
const say = (text) => { if (live) live.textContent = text; };
const num = (x) => Math.round(x).toLocaleString("en-GB");
const L = M.lagrange();
const yearDays = Math.round(M.YEAR_DAYS);
// One year worked out twice, once with no nudges and once with the tidy rule, for the faint "if you do nothing" path
// and the tidy rule's cost. They are short runs; the page keeps the results.
const UNAIDED = M.unaidedYear();
const TIDY = M.autopilot();

/* ---------- What the canvas draws ---------- */

const toNd = (xKm, yKm) => [1 - M.MU + xKm / M.AU_KM, yKm / M.AU_KM];
const mmps2 = (v) => (Math.hypot(v[0], v[1]) * 1000).toFixed(2);

function arrowsAt(xKm, yKm) {
  const [x, y] = toNd(xKm, yKm);
  const p = M.pulls(x, y, 0, 0);
  const sc = (v) => [v[0] * M.A_UNIT_MS2, v[1] * M.A_UNIT_MS2];
  return { sun: sc(p.sun), earth: sc(p.earth), frame: sc(p.frame), net: sc(p.net) };
}

function canvasState() {
  if (s.step === "l2") return l2State();
  if (s.step === "l3" || (s.step === "done" && s.finished)) return l3State();
  const r = s.l1.run;
  const running = r && !r.done;
  // While a release plays, the arrows ride on the moving probe, so the
  // visitor sees what is pulling it as it goes.
  let where = { xKm: s.l1.x, yKm: s.l1.y };
  let day = 0;
  if (running) {
    const i = Math.min(r.path.length - 1, Math.floor(r.at));
    const j = Math.min(r.path.length - 1, i + 1);
    const f = r.at - i;
    where = { xKm: r.path[i][0] + (r.path[j][0] - r.path[i][0]) * f, yKm: r.path[i][1] + (r.path[j][1] - r.path[i][1]) * f };
    day = Math.min(r.mark.days, r.at * M.SAMPLE_ND * M.TU_DAYS);
  }
  const a = arrowsAt(where.xKm, where.yKm);
  return {
    mode: "l1",
    preview: s.step === "predict",
    probe: where,
    dragging: s.l1.dragging,
    moonKm: M.MOON_ORBIT_KM,
    arrows: a,
    legend: { sun: mmps2(a.sun), earth: mmps2(a.earth), frame: mmps2(a.frame), net: mmps2(a.net) },
    marks: s.l1.marks.filter((m) => !(r && m === r.mark && !r.done)),
    run: running ? { path: r.path, at: r.at, day, fromX: r.mark.xKm, fromY: r.mark.yKm, leaveKm: M.LEAVE_KM } : null,
    found: s.l1.found,
    l1Km: L.l1Km, l2Km: L.l2Km,
  };
}

function l2State() {
  const L2 = s.l2;
  const hd = L2.hold;
  return {
    mode: "l2",
    boxKm: M.BOX_KM,
    pos: M.holdPosKm(hd),
    trail: hd.trail,
    ahead: hd.outDay === null ? M.holdAhead(hd, 10) : null,
    out: hd.outDay !== null,
    yearDays,
    day: Math.min(yearDays, M.holdDay(hd)),
    kicks: hd.kickLog.map((k) => k.t * M.TU_DAYS),
    nudges: hd.nudges.map((n) => n.t * M.TU_DAYS),
    dv: hd.dvCms,
    nudgeCount: hd.nudges.length,
    flash: L2.flash && L2.flash.age > 0 ? L2.flash : null,
    kickFlash: L2.kickFlash > 0 ? L2.kickFlash : 0,
    ghostTrail: L2.ghost,
    ghostKind: L2.ghostKind,
    unaided: UNAIDED.trail,
    speedCms: M.holdSpeedCms(hd),
  };
}

function theta2allowed(t) { return t >= M.FOR_MIN_DEG && t <= M.FOR_MAX_DEG; }

function l3State() {
  const t = s.l3.theta;
  return {
    mode: "l3",
    theta: t,
    allowed: theta2allowed(t),
    forMin: M.FOR_MIN_DEG, forMax: M.FOR_MAX_DEG,
    moonDeg: M.moonSpreadDeg(),
    haloDeg: M.REAL.earthSunMaxDeg,
    skyPct: Math.round(M.skyFraction(M.FOR_MIN_DEG, M.FOR_MAX_DEG) * 1000) / 10,
    leoAltKm: M.HUBBLE_ALT_KM, earthKm: M.EARTH_RADIUS_KM,
    leoHalfDeg: M.earthHalfAngleDeg(M.HUBBLE_ALT_KM),
    leoSkyPct: Math.round(M.earthSkyFraction(M.HUBBLE_ALT_KM) * 100),
    leoMin: Math.round(M.lowOrbitPeriodMin(M.HUBBLE_ALT_KM)),
  };
}

const mount = mountWebbL2(canvas, { getState: canvasState, onFrame: tick });

function describeCanvas() {
  if (!canvas) return;
  let label;
  if (s.step === "l2") {
    const hd = s.l2.hold;
    const [x, y] = M.holdPosKm(hd);
    label = `A box ${M.BOX_KM * 2} kilometres across centred on L2, with the probe ${Math.hypot(x, y).toFixed(1)} kilometres from the centre. ` +
      `Day ${Math.floor(M.holdDay(hd))} of ${yearDays}, ${hd.dvCms.toFixed(0)} centimetres a second of thruster used so far. ${hd.outDay !== null ? "It has left the box." : "It is inside the box."}`;
  } else if (s.step === "l3" || (s.step === "done" && s.finished)) {
    label = `Two top-down sketches. Above, a telescope at L2 pointing ${s.l3.theta} degrees from the Sun, which is ${theta2allowed(s.l3.theta) ? "inside" : "outside"} the allowed 85 to 135 degrees; the Sun, Earth and Moon are all in one narrow wedge behind the shield. ` +
      "Below, a telescope in low orbit with the Earth filling a large cone beneath it.";
  } else {
    const n = s.l1.marks.length;
    label = `The line from the Sun to the Earth in the frame that turns with the Earth, Sun off the left edge. Probe at ${num(s.l1.x / 1000)} thousand km along the line, ${num(s.l1.y / 1000)} thousand km off it. ` +
      `${n} ${n === 1 ? "release" : "releases"} so far. Arrow keys move the probe, Enter lets it go.`;
  }
  canvas.setAttribute("aria-label", label);
}

function redraw() {
  describeCanvas();
  mount.redraw();
}

/* ---------- Steps ---------- */

function reveal(el) {
  el.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion ? "auto" : "smooth" });
}

function show(step, focusSel) {
  s.step = step;
  for (const el of $$(".wl-step")) el.hidden = el.dataset.step !== step;
  if (status) status.textContent = STATUS[step] || "";
  const active = step === "l1" || step === "l2" || step === "l3";
  stageEl?.toggleAttribute("data-drag", step === "l1" || step === "l3");
  stageEl?.toggleAttribute("data-sticky", active);
  if (stageEl) stageEl.dataset.level = step;
  if (canvas) canvas.tabIndex = active ? 0 : -1;
  if (step !== "l2") { s.l2.playing = false; syncPlay(); }
  if (focusSel) {
    const target = $(`[data-step="${step}"] ${focusSel}`);
    if (target) {
      target.focus({ preventScroll: true });
      reveal(target);
    }
  }
  redraw();
}

/* ---------- Predictions ---------- */

for (const btn of $$("[data-q]")) {
  btn.addEventListener("click", () => {
    const q = btn.dataset.q;
    s.pred[q] = btn.dataset.v;
    for (const b of $$(`[data-q="${q}"]`)) b.setAttribute("aria-pressed", String(b === btn));
    const start = $("[data-start]");
    if (start) start.disabled = Object.values(s.pred).some((v) => v === null);
    say(`Your guess: ${btn.textContent.trim()}.`);
  });
}

$("[data-start]")?.addEventListener("click", () => {
  for (const b of $$("[data-q]")) b.disabled = true;
  show("l1", ".wl-q");
  say("Level 1. Drag the probe, or use the sliders or arrow keys, then let go and watch where it goes.");
});

/* ---------- Level 1: let go and watch ---------- */

const round1000 = (v) => Math.round(v / 1000) * 1000;

function setProbe(xKm, yKm, fromSlider = false) {
  s.l1.x = Math.min(X_MAX * 1000, Math.max(-X_MAX * 1000, round1000(xKm)));
  s.l1.y = Math.min(Y_MAX * 1000, Math.max(-Y_MAX * 1000, round1000(yKm)));
  if (!fromSlider) {
    const a = $('lab-control[name="px"]');
    const b = $('lab-control[name="py"]');
    if (a && Number(a.value) !== s.l1.x / 1000) a.value = s.l1.x / 1000;
    if (b && Number(b.value) !== s.l1.y / 1000) b.value = s.l1.y / 1000;
  }
  redraw();
}

function directionWord(mark) {
  const p = mark.path[mark.path.length - 1];
  const dx = p[0] - mark.xKm;
  const dy = p[1] - mark.yKm;
  if (Math.abs(dy) > 2 * Math.abs(dx)) return dy > 0 ? "sideways, up the picture" : "sideways, down the picture";
  return dx > 0 ? "away from the Sun" : "toward the Sun";
}

function finishRun() {
  const r = s.l1.run;
  if (!r || r.done) return;
  r.at = r.path.length - 1;
  r.done = true;
  announceRelease(r.mark);
  updateL1Gate();
  redraw();
}

function releaseNow() {
  finishRun();
  const sim = M.release(s.l1.x, s.l1.y);
  const mark = { xKm: s.l1.x, yKm: s.l1.y, days: sim.days, outcome: sim.outcome, path: sim.path };
  s.l1.marks.push(mark);
  s.l1.run = { mark, path: sim.path, at: 0, done: false };
  if (prefersReducedMotion) finishRun(); else { say("Released."); redraw(); }
}

function announceRelease(m) {
  const el = $("[data-shot]");
  const where = `${num(m.xKm / 1000)} thousand km along, ${num(m.yKm / 1000)} thousand km off`;
  let msg;
  if (m.outcome === "earth") {
    msg = m.days < 0.05
      ? `Let go at ${where}: that is inside ${num(M.CAPTURE_KM)} km of the Earth, which this exhibit counts as already on it.`
      : `Let go at ${where}: it fell toward the Earth and reached ${num(M.CAPTURE_KM)} km of it after ${m.days.toFixed(1)} days (model).`;
  } else if (m.outcome === "left") {
    msg = `Let go at ${where}: it had moved ${num(M.LEAVE_KM)} km away after ${m.days.toFixed(1)} days, heading ${directionWord(m)} (model).`;
  } else {
    msg = `Let go at ${where}: it stayed within ${num(M.LEAVE_KM)} km of there for the whole simulated year (model).`;
  }
  if (m.days > s.l1.best) {
    if (s.l1.marks.length > 1) msg += " That is the longest so far.";
    s.l1.best = m.days;
  }
  if (el) el.textContent = msg;
  say(msg);
  // Mark the model's balance points once a release was close to one.
  const near1 = Math.hypot(m.xKm - L.l1Km, m.yKm) < NEAR_KM;
  const near2 = Math.hypot(m.xKm - L.l2Km, m.yKm) < NEAR_KM;
  if (near1 || near2) {
    s.l1.found.l1 = s.l1.found.l1 || near1;
    s.l1.found.l2 = s.l1.found.l2 || near2;
    explainFound();
  }
}

function explainFound() {
  const why = $("[data-why]");
  if (!why) return;
  const f = s.l1.found;
  const bits = [];
  if (f.l2) bits.push(`L2 at ${num(L.l2Km)} km from the Earth, on the side away from the Sun`);
  if (f.l1) bits.push(`L1 at ${num(-L.l1Km)} km from the Earth, toward the Sun`);
  why.hidden = false;
  why.innerHTML =
    `The model puts the balance points here: <strong>${bits.join(" and ")}</strong> (model output; a release within ${num(NEAR_KM)} km of one makes it show, which is this exhibit's own rule). ` +
    `At each, the Sun's pull, the Earth's pull and the push of the turning frame add to nothing, so the white arrow shrinks to a dot. ` +
    `NASA gives the real distance as 1.5 million km (1 million miles). The textbook shortcut, the Earth's Hill radius, gives ${num(M.hillKm())} km, within 0.4% of the model.`;
}

function updateL1Gate() {
  const done = s.l1.marks.filter((m) => !(s.l1.run && m === s.l1.run.mark && !s.l1.run.done));
  const n = done.length;
  const f = s.l1.found;
  const next = $("[data-to-l2]");
  const showBtn = $("[data-show-points]");
  const need = Math.max(0, MIN_RELEASES - n);
  const hint = $("[data-hint]");
  if (next) {
    const ok = need === 0 && f.l1 && f.l2;
    next.disabled = !ok;
    next.textContent = ok ? "Next: keep it parked"
      : need > 0 ? `Next: keep it parked (${need} more ${need === 1 ? "release" : "releases"} to unlock)`
        : "Next: keep it parked (find both points first)";
  }
  if (showBtn) showBtn.hidden = !(n >= GIVE_UP_AFTER && !(f.l1 && f.l2));
  if (hint) {
    let t = "";
    if (n >= 2 && !(f.l1 && f.l2)) t = "Watch the white arrow, the total pull. Move the probe to where it gets shortest, on the line, either side of the Earth.";
    hint.hidden = !t;
    hint.textContent = t;
  }
}

$("[data-release]")?.addEventListener("click", releaseNow);
$("[data-skip-run]")?.addEventListener("click", finishRun);
$("[data-show-points]")?.addEventListener("click", () => {
  s.l1.found = { l1: true, l2: true };
  s.l1.shown = true;
  explainFound();
  updateL1Gate();
  redraw();
});
$("[data-to-l2]")?.addEventListener("click", () => {
  finishRun();
  s.l1.run = null;
  l2Reset();
  show("l2", ".wl-q");
  say(prefersReducedMotion
    ? "Level 2. Press Advance 7 days to move time on, and use the nudge buttons or arrow keys to keep the probe in the box."
    : "Level 2. Press Play to run a year. Use the nudge buttons or arrow keys to keep the probe in the box.");
});

/* ---------- Level 2: keep it parked ---------- */

function l2Reset() {
  const L2 = s.l2;
  L2.hold = M.makeHold();
  L2.playing = false;
  L2.ended = null;
  L2.flash = null;
  L2.kickFlash = 0;
  L2.kicksSeen = 0;
  L2.ghost = null;
  L2.ghostKind = null;
  syncPlay();
  const sc = $("[data-l2-score]");
  if (sc) { sc.textContent = ""; sc.dataset.state = ""; }
  for (const sel of ["[data-l2-after]", "[data-show-auto]"]) { const el = $(sel); if (el) el.hidden = !(L2.attempts > 0 && sel === "[data-l2-after]") || sel !== "[data-l2-after]"; }
  const auto = $("[data-show-auto]"); if (auto) auto.hidden = true;
  const after = $("[data-l2-after]"); if (after) after.hidden = true;
  const un = $("[data-show-unaided]"); if (un) un.setAttribute("aria-pressed", "false");
  const text = $("[data-l2-model]");
  if (text) {
    text.textContent = `Model: at L2 an error doubles about every ${M.doublingDays().toFixed(0)} days (it grows by a factor of e every ${M.efoldDays().toFixed(0)}). ` +
      `The box is ±${num(M.BOX_KM)} km, the Earth is ${num(L.l2Km)} km away, so the box is about ${(2 * M.BOX_KM / L.l2Km * 100).toFixed(3)}% of the way there. ` +
      `The faint dashed line is where the probe goes if you do nothing. To beat: a simple rule that checks every ${M.DECIDE_DAYS} days holds the year with ${TIDY.dvCms.toFixed(0)} cm/s (model).`;
  }
  updateL2Controls();
}

function syncPlay() {
  const b = $("[data-play]");
  if (!b) return;
  b.textContent = s.l2.playing ? "Pause" : "Play";
  b.setAttribute("aria-pressed", String(s.l2.playing));
  b.disabled = !!s.l2.ended || prefersReducedMotion;
  if (prefersReducedMotion) b.hidden = true;
}

function updateL2Controls() {
  const ended = !!s.l2.ended;
  for (const b of $$("[data-nudge]")) b.disabled = ended;
  for (const sel of ["[data-step7]", "[data-step30]"]) { const b = $(sel); if (b) b.disabled = ended; }
  syncPlay();
}

function stepHold(days) {
  const L2 = s.l2;
  const hd = L2.hold;
  if (L2.ended) return;
  M.advance(hd, days / M.TU_DAYS, { stopAtExit: true });
  if (hd.kickLog.length > L2.kicksSeen) { L2.kicksSeen = hd.kickLog.length; L2.kickFlash = 1; }
  if (hd.outDay !== null) endL2(false);
  else if (M.holdDay(hd) >= M.YEAR_DAYS - 1e-6) endL2(true);
}

function nudgeNow(dir) {
  const L2 = s.l2;
  if (L2.ended) return;
  if (M.nudge(L2.hold, dir)) {
    L2.flash = { dir, age: 1 };
    const t = { "+x": "right, away from the Sun", "-x": "left, toward the Sun", "+y": "up", "-y": "down" }[dir];
    say(`Nudge ${t}. ${L2.hold.dvCms.toFixed(0)} centimetres a second used.`);
    redraw();
  }
}

function endL2(success) {
  const L2 = s.l2;
  const hd = L2.hold;
  L2.ended = success ? "held" : "out";
  L2.playing = false;
  L2.attempts += 1;
  const sc = $("[data-l2-score]");
  if (sc) sc.tabIndex = -1;
  const dv = hd.dvCms;
  if (success && (L2.bestDv === null || dv < L2.bestDv)) L2.bestDv = dv;
  if (sc) {
    sc.dataset.state = success ? "good" : "bad";
    sc.textContent = success
      ? `Held for the whole year. You used ${dv.toFixed(0)} cm/s of thruster in ${hd.nudges.length} nudges (model).`
      : `Out of the box on day ${hd.outDay.toFixed(0)}, after ${hd.nudges.length} ${hd.nudges.length === 1 ? "nudge" : "nudges"} and ${dv.toFixed(0)} cm/s. Try again: the year is the same every time.`;
  }
  const after = $("[data-l2-after]"); if (after) after.hidden = false;
  const auto = $("[data-show-auto]"); if (auto) auto.hidden = false;
  const real = $("[data-l2-real]");
  if (real) {
    real.hidden = false;
    real.innerHTML =
      `For comparison in the model: a simple rule that looks at the growing part of the motion every ${M.DECIDE_DAYS} days holds the box using ${TIDY.dvCms.toFixed(0)} cm/s. ` +
      `<strong>The real Webb is different.</strong> It does not sit on L2. It flies a large halo orbit around it, ${num(M.REAL.haloMinKm)} to ${num(M.REAL.haloMaxKm)} km from the point, taking about six months to go round (STScI). ` +
      `The plan is a station-keeping burn about every 21 days, and STScI says in practice about every 42. The four burns the report lists, February to June 2022 (two slots in between were skipped), were ${M.REAL.skFirstCms.map((v) => v.toFixed(2)).join(", ")} cm/s (NASA/Goddard, AAS 22-611). ` +
      `The budget is ${M.REAL.skBudgetMs} m/s for ${M.REAL.skBudgetYears} years, about ${M.REAL.skPerYearMs} m/s a year. The kicks in this exhibit are much smaller than the real disturbances, so your total is not comparable with that.`;
  }
  const next = $("[data-to-l3]");
  if (next) { next.disabled = false; next.textContent = "Next: one shield"; }
  updateL2Controls();
  say(sc ? sc.textContent : "");
  // Play and the nudge buttons have just been disabled, which would drop the
  // keyboard focus back to the top of the page. Put it on the score instead.
  if (sc) sc.focus({ preventScroll: true });
  redraw();
}

$("[data-play]")?.addEventListener("click", () => {
  if (s.l2.ended || prefersReducedMotion) return;
  s.l2.playing = !s.l2.playing;
  syncPlay();
  say(s.l2.playing ? "Playing." : "Paused.");
});
for (const [sel, n] of [["[data-step7]", 7], ["[data-step30]", 30]]) {
  $(sel)?.addEventListener("click", () => { stepHold(n); say(`Day ${Math.floor(M.holdDay(s.l2.hold))}.`); redraw(); });
}
for (const b of $$("[data-nudge]")) b.addEventListener("click", () => nudgeNow(b.dataset.nudge));
$("[data-retry]")?.addEventListener("click", () => { l2Reset(); redraw(); say("Back to day 0."); });
$("[data-show-unaided]")?.addEventListener("click", (e) => {
  const on = e.currentTarget.getAttribute("aria-pressed") !== "true";
  e.currentTarget.setAttribute("aria-pressed", String(on));
  const hd = on ? M.unaidedYear() : null;
  s.l2.ghost = hd ? hd.trail : null;
  s.l2.ghostKind = on ? "unaided" : null;
  if (hd) say(`With no nudges at all, the same year takes the probe out of the box on day ${hd.outDay.toFixed(0)} (model).`);
  redraw();
});
$("[data-show-auto]")?.addEventListener("click", () => {
  const hd = M.autopilot();
  s.l2.ghost = hd.trail;
  s.l2.ghostKind = "auto";
  say(`A simple rule held the box with ${hd.nudges.length} nudges and ${hd.dvCms.toFixed(0)} centimetres a second (model). Its path is drawn in purple.`);
  redraw();
});
$("[data-to-l3]")?.addEventListener("click", () => {
  s.l2.playing = false;
  show("l3", ".wl-q");
  l3Update();
  say("Level 3. Turn the telescope and find where it is allowed to look.");
});

/* ---------- Level 3: one shield ---------- */

function l3Update() {
  const t = s.l3.theta;
  const seen = s.l3.seen;
  if (theta2allowed(t)) seen.in = true;
  else if (t < M.FOR_MIN_DEG) seen.near = true;
  else seen.far = true;
  const el = $("[data-l3-text]");
  if (el) {
    el.dataset.state = theta2allowed(t) ? "good" : "none";
    el.textContent = theta2allowed(t)
      ? `${t}° from the Sun: allowed. Webb's limit is ${M.FOR_MIN_DEG}° to ${M.FOR_MAX_DEG}° (STScI).`
      : t < M.FOR_MIN_DEG
        ? `${t}° from the Sun: too close. The limit is ${M.FOR_MIN_DEG}° (STScI).`
        : `${t}° from the Sun: too far. The limit is ${M.FOR_MAX_DEG}° (STScI).`;
  }
  const leo = $("[data-l3-leo]");
  if (leo) {
    leo.textContent =
      `Seen from L2 the Moon's whole orbit spans about ±${M.moonSpreadDeg().toFixed(0)}° (model), and the Earth's disc is ${M.angularDiameterDeg(M.EARTH_RADIUS_KM, L.l2Km).toFixed(2)}° wide against the Sun's ${M.angularDiameterDeg(M.SUN_RADIUS_KM, M.AU_KM + L.l2Km).toFixed(2)}°. ` +
      `STScI gives the halo's largest Earth-Sun angle as under ${M.REAL.earthSunMaxDeg}°. ` +
      `From Hubble's ${M.HUBBLE_ALT_KM} km (NASA), the model's Earth fills ${(M.earthSkyFraction(M.HUBBLE_ALT_KM) * 100).toFixed(0)}% of the sky, a lap takes ${M.lowOrbitPeriodMin(M.HUBBLE_ALT_KM).toFixed(0)} minutes, and the Sun is on a different side every lap.`;
  }
  const btn = $("[data-finish]");
  if (btn) {
    const ok = seen.in && seen.near && seen.far;
    btn.disabled = !ok;
    btn.textContent = ok ? "See how you did" : `See how you did (still to try: ${[!seen.in && "inside the limits", !seen.near && "too close to the Sun", !seen.far && "too far from it"].filter(Boolean).join(", ")})`;
  }
  redraw();
}

function setTheta(v, fromSlider = false) {
  s.l3.theta = Math.round(Math.min(180, Math.max(0, v)));
  if (!fromSlider) {
    const c = $('lab-control[name="theta"]');
    if (c && Number(c.value) !== s.l3.theta) c.value = s.l3.theta;
  }
  l3Update();
}

$("[data-finish]")?.addEventListener("click", () => {
  s.finished = true;
  showResults();
  $("[data-done-text]").textContent = "The results are below the exhibit.";
  show("done", ".wl-q");
  say("Done. The results are below the exhibit.");
});

/* ---------- Controls ---------- */

document.addEventListener("lab-input", (e) => {
  const { name, value } = e.detail;
  if (name === "px") setProbe(value * 1000, s.l1.y, true);
  else if (name === "py") setProbe(s.l1.x, value * 1000, true);
  else if (name === "speed2") s.l2.speed = value;
  else if (name === "theta") setTheta(value, true);
});

/* ---------- Frame clock ---------- */

function tick(dt) {
  const d = Math.min(dt, 0.1);
  if (s.step === "l1") {
    const r = s.l1.run;
    if (!r || r.done) return;
    r.at += (d * (r.path.length - 1)) / runSeconds(r.mark.days);
    if (r.at >= r.path.length - 1) finishRun();
  } else if (s.step === "l2") {
    const L2 = s.l2;
    if (L2.flash) { L2.flash.age -= d / FLASH_S; if (L2.flash.age <= 0) L2.flash = null; }
    if (L2.kickFlash > 0) L2.kickFlash = Math.max(0, L2.kickFlash - d / FLASH_S);
    if (L2.playing && !L2.ended) stepHold(d * L2.speed);
  }
}

/* ---------- Pointer and keyboard ----------

   Level 1: a press on the picture puts the probe there, a drag moves it, and
   letting go releases it. Level 3: a press or drag in the top sketch turns the
   telescope. The picture takes its own touches on these two steps and nowhere
   else, so a thumb that lands on it while scrolling past does no harm. */

let drag = null;
const rectXY = (e) => {
  const r = canvas.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};

canvas?.addEventListener("pointerdown", (e) => {
  const [x, y] = rectXY(e);
  if (s.step === "l1" && !(s.l1.run && !s.l1.run.done)) {
    const p = mount.l1At(x, y);
    if (!p) return;
    canvas.setPointerCapture?.(e.pointerId);
    drag = "l1";
    s.l1.dragging = true;
    setProbe(p.xKm, p.yKm);
    e.preventDefault();
  } else if (s.step === "l3" && mount.inL3Top(x, y)) {
    canvas.setPointerCapture?.(e.pointerId);
    drag = "l3";
    setTheta(mount.l3AngleAt(x, y));
    e.preventDefault();
  }
});
canvas?.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const [x, y] = rectXY(e);
  if (drag === "l1") { const p = mount.l1At(x, y); if (p) setProbe(p.xKm, p.yKm); }
  else if (drag === "l3") setTheta(mount.l3AngleAt(x, y));
});
const endDrag = (e) => {
  const was = drag;
  drag = null;
  if (was === "l1") {
    s.l1.dragging = false;
    if (e && e.type === "pointerup") releaseNow();
    else redraw();
  }
};
canvas?.addEventListener("pointerup", endDrag);
canvas?.addEventListener("pointercancel", endDrag);
canvas?.addEventListener("lostpointercapture", () => { if (drag === "l1") { s.l1.dragging = false; drag = null; redraw(); } else drag = null; });

document.addEventListener("keydown", (e) => {
  const t = e.target;
  const inField = t && (t.closest?.("lab-control, input, select, textarea") || t.isContentEditable);
  if (inField || e.ctrlKey || e.metaKey || e.altKey) return;
  const onCanvas = t === canvas;
  const onButton = t && t.closest?.("button, a");
  const key = e.key;
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  if (s.step === "l1" && onCanvas) {
    if (arrows[key]) {
      const big = e.shiftKey ? 100000 : 10000;
      setProbe(s.l1.x + arrows[key][0] * big, s.l1.y + arrows[key][1] * big);
      e.preventDefault();
    } else if (key === "Enter" || key === " ") { releaseNow(); e.preventDefault(); }
  } else if (s.step === "l2" && (onCanvas || onButton) && arrows[key]) {
    const dir = key === "ArrowLeft" ? "-x" : key === "ArrowRight" ? "+x" : key === "ArrowUp" ? "+y" : "-y";
    nudgeNow(dir);
    e.preventDefault();
  } else if (s.step === "l3" && onCanvas && (key === "ArrowLeft" || key === "ArrowRight")) {
    setTheta(s.l3.theta + (key === "ArrowLeft" ? -(e.shiftKey ? 10 : 1) : (e.shiftKey ? 10 : 1)));
    e.preventDefault();
  }
});

/* ---------- Results ---------- */

const COLS = ["Quantity", "Model value", "Real number", "Source"];
function row(cells) {
  return `<tr>${cells.map((c, i) => `<${i === 0 ? "th scope=\"row\"" : "td"} data-label="${COLS[i]}"${i === 1 || i === 2 ? " class=\"num\"" : ""}>${c}</${i === 0 ? "th" : "td"}>`).join("")}</tr>`;
}

function scoreOne(key, truth, said, detail) {
  const el = $(`[data-score="${key}"]`);
  if (!el) return 0;
  const textEl = el.querySelector("[data-score-text]");
  const guess = s.pred[key];
  if (guess === null) {
    el.dataset.state = "";
    textEl.textContent = `You skipped this one. ${detail}`;
    return 0;
  }
  const right = guess === truth;
  el.dataset.state = right ? "good" : "bad";
  textEl.textContent = `You said ${said[guess]}. ${right ? "Right. " : "Not this time. "}${detail}`;
  return right ? 1 : 0;
}

function showResults() {
  const sec = $("#results");
  if (!sec) return;
  sec.hidden = false;
  let score = 0;
  score += scoreOne("dist", "l2", {
    leo: "a few hundred km", moon: "about the Moon's distance", l2: "about 1.5 million km", sun: "about 150 million km",
  }, `NASA gives it as 1.5 million km (1 million miles) from the Earth. The model puts L2 at ${num(L.l2Km)} km, about four times the Moon's distance of ${num(M.MOON_ORBIT_KM)} km. The Sun is 150 million km away, a hundred times farther.`);
  score += scoreOne("drift", "drift", {
    stay: "stay put for ever", drift: "drift away", earth: "fall back to the Earth", sun: "be pulled into the Sun",
  }, `NASA says objects at L1, L2 and L3 slowly drift away unless given small regular thrusts. In the model an error doubles about every ${M.doublingDays().toFixed(0)} days: you saw ${s.l2.attempts > 0 ? "it on level 2" : "the releases on level 1"}. Which way it goes depends on the kick.`);
  score += scoreOne("shield", "same", {
    same: "the Sun, Earth and Moon are on the same side", shadow: "L2 is in the Earth's shadow", faint: "the Earth and Moon are too faint", three: "one shield for each",
  }, "NASA says the sunshield works because the Sun, Earth and Moon all have to be in the same direction from Webb, and that it always sits between them and the telescope. " +
    `In the model the Earth's disc from L2 is ${M.angularDiameterDeg(M.EARTH_RADIUS_KM, L.l2Km).toFixed(2)}° across, narrower than the Sun's ${M.angularDiameterDeg(M.SUN_RADIUS_KM, M.AU_KM + L.l2Km).toFixed(2)}°, so L2 is not in the Earth's shadow.`);
  const sl = $("[data-score-line]");
  if (sl) {
    const answered = Object.values(s.pred).filter((v) => v !== null).length;
    sl.textContent = answered ? `${score} of 3 predictions right.` : "You skipped the predictions.";
  }

  const R = M.REAL;
  const auto = M.autopilot();
  const frac = M.skyFraction(M.FOR_MIN_DEG, M.FOR_MAX_DEG);
  const mine = s.l2.bestDv !== null ? `${s.l2.bestDv.toFixed(0)} cm/s in your best year; ${auto.dvCms.toFixed(0)} cm/s for the tidy rule` : `${auto.dvCms.toFixed(0)} cm/s for the tidy rule`;
  const tbl = $("[data-table]");
  if (tbl) tbl.innerHTML = [
    row(["Distance from Earth to L2", `${num(L.l2Km)} km`, "1.5 million km (1 million miles)", "NASA, Webb's Orbit"]),
    row(["Distance from Earth to L1, toward the Sun", `${num(-L.l1Km)} km`, "1.5 million km", "NASA, Webb's Orbit"]),
    row(["Time for an error at L2 to double", `${M.doublingDays().toFixed(1)} days`, "not given; NASA: drifts away unless small regular thrusts", "NASA, Webb's Orbit"]),
    row(["Launch", "n/a", R.launch, "NASA, Webb fact sheet and launch page"]),
    row(["Arrival at L2", "n/a", `a ${R.insertionBurnS} second burn on ${R.insertion} added about ${R.insertionBurnMs} m/s and put Webb into its halo orbit; about 29 days after launch`, "NASA Webb blog; NASA, Launch"]),
    row(["Size of Webb's orbit round L2", "n/a (the model sits on the point)", `${num(R.haloMinKm)} to ${num(R.haloMaxKm)} km from L2, about ${R.haloPeriodMonths} months a lap`, "STScI, JWST Orbit"]),
    row(["Station-keeping cadence", `disturbance every ${M.KICK_EVERY_DAYS} days (the exhibit's own sizes)`, `planned every ${R.skPlannedDays} days, nominally every ${R.skEveryDays}`, "Dichmann et al., ISSFD 24; STScI, JWST Orbit"]),
    row(["Size of the four burns in 2022", `a nudge is ${M.NUDGE_CMS} cm/s (the exhibit's own)`, `${R.skFirstCms.map((v) => v.toFixed(2)).join(", ")} cm/s (Feb to Jun 2022)`, "NASA/Goddard, AAS 22-611"]),
    row(["Station-keeping delta-v", mine, `budgeted at ${R.skPerYearMs} m/s a year (${R.skBudgetMs} m/s for ${R.skBudgetYears} years), not what Webb has used; not comparable, the exhibit's kicks are smaller`, "NASA/Goddard, AAS 22-611"]),
    row(["Propellant lifetime", "n/a", "more than 20 years", "NASA/Goddard, AAS 22-611; STScI, JWST Propulsion"]),
    row(["Sunshield size and layers", "n/a", `${R.shieldM[0]} m by ${R.shieldM[1]} m, ${R.shieldLayers} layers`, "NASA, Webb's Sunshield"]),
    row(["Sunshield temperatures", "n/a", `hot side up to ${R.hotK} K, cold side down to ${R.coldK} K; telescope under ${R.telescopeUnderK} K`, "NASA, Webb's Sunshield and fact sheet"]),
    row(["Where the telescope may point", `${(frac * 100).toFixed(1)}% of the sky at a time at ${M.FOR_MIN_DEG}° to ${M.FOR_MAX_DEG}° from the Sun`, `${M.FOR_MIN_DEG}° to ${M.FOR_MAX_DEG}° from the Sun; about 39% of the sky a day`, "STScI, JWST Field of Regard"]),
    row(["Angles in the sky behind the shield", `Moon's orbit spans ±${M.moonSpreadDeg().toFixed(0)}° from L2 (a different quantity from the real column)`, `Earth-Sun angle along the halo orbit: under ${R.earthSunMaxDeg}°`, "STScI, JWST Orbit"]),
  ].join("");
}

for (const link of $$('[data-show-results], .wl-step a[href="#results"]')) {
  link.addEventListener("click", () => {
    showResults();
    $("#results h2")?.focus({ preventScroll: true });
  });
}

/* ---------- Restart ---------- */

$("[data-restart]")?.addEventListener("click", () => {
  s.pred = { dist: null, drift: null, shield: null };
  for (const b of $$("[data-q]")) { b.disabled = false; b.setAttribute("aria-pressed", "false"); }
  $("[data-start]").disabled = true;
  s.l1 = { x: 600000, y: 0, dragging: false, marks: [], run: null, found: { l1: false, l2: false }, shown: false, best: 0 };
  s.l2.attempts = 0;
  s.l2.bestDv = null;
  s.l3 = { theta: 60, seen: { in: false, near: false, far: false } };
  s.finished = false;
  const sh = $("[data-shot]");
  if (sh) sh.textContent = "";
  for (const sel of ["[data-why]", "[data-l2-real]"]) { const el = $(sel); if (el) el.hidden = true; }
  for (const [n, v] of [["px", 600], ["py", 0], ["theta", 60]]) { const c = $(`lab-control[name="${n}"]`); if (c) c.value = v; }
  l2Reset();
  updateL1Gate();
  const next = $("[data-to-l3]");
  if (next) { next.disabled = true; next.textContent = "Next: one shield (finish a year first)"; }
  $("#results").hidden = true;
  show("predict", ".wl-q");
});

/* ---------- Start ---------- */

l2Reset();
updateL1Gate();
if (prefersReducedMotion) {
  const sk = $("[data-skip-run]");
  if (sk) sk.hidden = true;
  // No animation to speed up, and a longer jump instead of 52 taps a year.
  const sp = $('lab-control[name="speed2"]');
  if (sp) sp.hidden = true;
} else {
  const b30 = $("[data-step30]");
  if (b30) b30.hidden = true;
}
syncPlay();

window.__webbl2 = {
  state: s, M, mount,
  show, setProbe, releaseNow, finishRun, nudgeNow, stepHold, setTheta, showResults, l2Reset, l3Update, updateL1Gate, explainFound, endL2,
  // Test hook: put the page in a given state without playing the game.
  set(partial) { Object.assign(s, partial); redraw(); },
};

show("predict");
