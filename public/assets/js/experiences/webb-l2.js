// Park a telescope at L2 — canvas.
//
// Three pictures share one canvas, one for each level:
//
//   "l1"  the Sun-Earth line in the frame that turns with it, zoomed out to
//         about two million km either side of the Earth. The Sun is off the
//         left edge and everything here is drawn to one linear scale, so the
//         Earth itself is a speck (drawn as a few pixels, and labelled so),
//         and the visitor's probe, the marks of their releases, the pull
//         arrows and, once found, the model's L1 and L2 sit on it
//   "l2"  a box a few hundred km across centred on L2, with the probe, its
//         trail, the day's disturbances and a strip along the bottom for the
//         year, the nudges used and the delta-v spent
//   "l3"  two top-down sketches, one above the other: the telescope at L2
//         with the Sun, Earth and Moon all inside one narrow wedge on the
//         shield side and the directions it can point, and a telescope in
//         low orbit with the Earth filling a big cone beneath it
//
// As in the other exhibits, the canvas draws what it is handed and owns no
// rules. Where the probe goes, whether a nudge is allowed, whether an
// aiming angle is inside the field of regard: all of that is worked out by
// systems/webb-l2.js and the page, and passed in. What this module does own is
// the picture and the mapping between a pixel and a value (a place on the
// Sun-Earth line, an aiming angle), which the page needs to turn a finger
// into something.
//
// WHAT IS TO SCALE. Level 1 is to one linear scale in both directions, with
// the Earth's dot and the Moon's circle's radius (384,400 km) the only things
// whose size is stated and not drawn exactly. Level 2 is to one scale in both
// directions, and says that the Earth is 1.5 million km off the left edge.
// Level 3 is a sketch of directions: the angles are the model's or STScI's,
// the distances are not to scale, and the page says so.

import { Stage } from "../systems/stage.js";

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

// The view on level 1: this many km either side of the Earth, left to right.
export const L1_HALF_KM = 2200000;

export const COLOR = {
  earth: "#4f93d6",
  label: "rgba(205, 214, 230, 0.88)",
  dim: "rgba(150, 168, 196, 0.72)",
  axis: "rgba(150, 168, 196, 0.38)",
  grid: "rgba(150, 168, 196, 0.16)",
  tag: "rgba(255, 210, 122, 0.85)",
  sun: "#ffd27a",
  frame: "#c7a6ff",
  net: "#f4f7ff",
  short: "#ff8f8f",
  middle: "#ffd27a",
  long: "#7cf0be",
  moon: "rgba(200, 208, 222, 0.8)",
  shield: "#e4b95a",
  box: "rgba(124, 240, 190, 0.8)",
  out: "#ff8f8f",
  panel: "rgba(8, 12, 24, 0.96)",
};

export function lingerColor(days) {
  return days < 20 ? COLOR.short : days < 90 ? COLOR.middle : COLOR.long;
}

export function mountWebbL2(canvas, options = {}) {
  const getState = options.getState;
  const onFrame = options.onFrame || (() => {});

  let W = 0;
  let H = 0;
  let fontPx = 11;
  let narrow = false;

  // What the last frame mapped, kept so the page can hit-test.
  const hit = {
    l1: { ok: false, cx: 0, cy: 0, k: 1 },
    l3: { ok: false, cx: 0, cy: 0, top: 0, bottom: 0 },
  };

  function layout(s) {
    W = s.width;
    H = s.height;
    narrow = W < 520;
    fontPx = 14; // CSS px, never below 14 on any screen (the canvas is drawn 1:1)
  }

  /* ---------- Labels ----------

     The same scheme as the other exhibits: boxes already placed this frame,
     and a new label that would land on one steps a line up or down. The
     harness estimates every label's box from its monospace width and fails
     on any overlap or clipping. */
  let placed = [];
  const hits = (b, pad = 0) => placed.some((p) =>
    b.left - pad < p.right && p.left < b.right + pad && b.top - pad < p.bottom && p.top < b.bottom + pad);

  function labelBox(ctx, str, x, y, align, base, size) {
    const w = ctx.measureText(str).width;
    const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    const top = base === "middle" ? y - size / 2 : base === "top" ? y : y - size;
    return { left, right: left + w, top, bottom: top + size, w };
  }

  function text(ctx, str, x, y, {
    color = COLOR.label, align = "left", base = "middle", size = fontPx, avoid = true, maxW = W - 8,
  } = {}) {
    ctx.font = `500 ${size}px "JetBrains Mono", monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = base;
    // A list is tried longest first; the first that fits within maxW is drawn.
    if (Array.isArray(str)) str = str.find((c) => ctx.measureText(c).width <= maxW) || str[str.length - 1];
    const w = ctx.measureText(str).width;
    const offset = align === "center" ? w / 2 : align === "right" ? w : 0;
    let left = x - offset;
    if (left + w > W - 4) left = W - 4 - w;
    if (left < 4) left = 4;
    x = left + offset;
    const top = base === "middle" ? y - size / 2 : base === "top" ? y : y - size;
    if (top < 2) y += 2 - top;
    if (top + size > H - 2) y -= top + size - (H - 2);
    if (avoid) {
      const step = size + 2;
      for (const n of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
        const yy = y + n * step;
        const b = labelBox(ctx, str, x, yy, align, base, size);
        if (b.top < 2 || b.bottom > H - 2) continue;
        if (!hits(b)) { y = yy; break; }
      }
    }
    placed.push(labelBox(ctx, str, x, y, align, base, size));
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(6, 9, 18, 0.88)";
    ctx.strokeText(str, x, y);
    ctx.restore();
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    return true;
  }

  const modelTag = (ctx, y = 10) => text(ctx, "MODEL OUTPUT", W - 10, y, { color: COLOR.tag, align: "right", avoid: false });

  const km = (v) => Math.round(v).toLocaleString("en-GB");

  function arrow(ctx, x0, y0, x1, y1, color, width = 2, head = 6) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 1.2) return;
    const ux = dx / len;
    const uy = dy / len;
    const h = Math.min(head, len * 0.6);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1 - ux * h * 0.6, y1 - uy * h * 0.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - ux * h - uy * h * 0.5, y1 - uy * h + ux * h * 0.5);
    ctx.lineTo(x1 - ux * h + uy * h * 0.5, y1 - uy * h - ux * h * 0.5);
    ctx.closePath();
    ctx.fill();
  }

  /* =================== LEVEL 1: the Sun-Earth line =================== */

  function drawLevel1(ctx, st) {
    const k = (W - 24) / (2 * L1_HALF_KM); // px per km, both ways
    if (!(k > 0)) return;
    const Cx = W / 2;
    const Cy = H / 2 - (narrow ? 6 : 0);
    hit.l1 = { ok: true, cx: Cx, cy: Cy, k };
    const P = (x, y) => [Cx + x * k, Cy - y * k];

    // The Sun-Earth line, and a 500,000 km grid so the scale can be read.
    ctx.lineWidth = 1;
    ctx.strokeStyle = COLOR.grid;
    for (let g = -2000000; g <= 2000000; g += 500000) {
      const [gx] = P(g, 0);
      ctx.beginPath(); ctx.moveTo(gx, 4); ctx.lineTo(gx, H - 4); ctx.stroke();
    }
    for (let g = -1500000; g <= 1500000; g += 500000) {
      const [, gy] = P(0, g);
      ctx.beginPath(); ctx.moveTo(4, gy); ctx.lineTo(W - 4, gy); ctx.stroke();
    }
    ctx.strokeStyle = COLOR.axis;
    ctx.beginPath(); ctx.moveTo(4, Cy); ctx.lineTo(W - 4, Cy); ctx.stroke();

    // The Moon's orbit, a dashed circle of 384,400 km radius (NASA Moon fact
    // sheet), with no Moon on it: in this frame the Moon circles once a month.
    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = COLOR.moon;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(Cx, Cy, st.moonKm * k, 0, TAU);
    ctx.stroke();
    ctx.restore();

    // The Earth: a few pixels, much bigger than its true size, which is under a pixel here.
    ctx.fillStyle = COLOR.earth;
    ctx.beginPath(); ctx.arc(Cx, Cy, 3.2, 0, TAU); ctx.fill();

    // Marks of earlier releases. Faint paths for the last three, a dot for each.
    const marks = st.marks || [];
    for (const m of marks.slice(-3)) {
      if (!m.path || m.path.length < 2) continue;
      ctx.strokeStyle = lingerColor(m.days);
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      m.path.forEach((p, i) => { const [x, y] = P(p[0], p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (const m of marks) {
      const [x, y] = P(m.xKm, m.yKm);
      ctx.fillStyle = lingerColor(m.days);
      ctx.beginPath(); ctx.arc(x, y, m.days >= 90 ? 4 : 3, 0, TAU); ctx.fill();
      ctx.strokeStyle = "rgba(6, 9, 18, 0.9)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // The model's balance points, once the visitor has got close.
    const reveal = [["L1", st.found && st.found.l1, st.l1Km], ["L2", st.found && st.found.l2, st.l2Km]];
    for (const [name, on, x] of reveal) {
      if (!on) continue;
      const [px, py] = P(x, 0);
      ctx.strokeStyle = COLOR.sun;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(px, py - 9); ctx.lineTo(px, py + 9); ctx.moveTo(px - 4, py); ctx.lineTo(px + 4, py); ctx.stroke();
      text(ctx, `${name} ${km(Math.abs(x))} km`, px, py + (name === "L1" ? 20 : -20), { color: COLOR.sun, align: "center" });
    }

    // The run in progress. The circle round the release point is the "gone"
    // line (150,000 km, the exhibit's own rule): a run ends when the probe
    // crosses it, so a short wait for the white dot to reach it, or a long
    // crawl that never does, is the whole result.
    if (st.run && st.run.path.length) {
      const [fx, fy] = P(st.run.fromX, st.run.fromY);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = COLOR.short;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(fx, fy, st.run.leaveKm * k, 0, TAU); ctx.stroke();
      ctx.restore();
      const path = st.run.path;
      const upto = Math.min(path.length - 1, Math.floor(st.run.at));
      ctx.strokeStyle = COLOR.net;
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (let i = 0; i <= upto; i++) { const [x, y] = P(path[i][0], path[i][1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      const f = st.run.at - upto;
      if (upto < path.length - 1) {
        const a = path[upto];
        const b = path[upto + 1];
        const [x, y] = P(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      const last = upto < path.length - 1
        ? [path[upto][0] + (path[upto + 1][0] - path[upto][0]) * f, path[upto][1] + (path[upto + 1][1] - path[upto][1]) * f]
        : path[path.length - 1];
      const [lx, ly] = P(last[0], last[1]);
      ctx.fillStyle = COLOR.net;
      ctx.beginPath(); ctx.arc(lx, ly, 4.5, 0, TAU); ctx.fill();
      text(ctx, `day ${Math.floor(st.run.day)}`, lx + 10, ly + 14, { color: COLOR.net });
      text(ctx, "gone at 150,000 km", fx, fy - st.run.leaveKm * k - 10, { color: COLOR.short, align: "center" });
    }

    // The probe the visitor is placing, and the arrows that act on it. The
    // preview before the questions shows the line only.
    if (st.probe && !st.preview) {
      const [px, py] = P(st.probe.xKm, st.probe.yKm);
      if (st.arrows) {
        // Arrow lengths go as the square root of the strength: the Sun's pull
        // and the turning-frame term are about thirty times the Earth's here,
        // and on a linear scale the Earth's arrow would be a dot.
        const Lmax = narrow ? 52 : 70;
        const ref = 6e-3; // m/s^2, about the Sun's pull at the Earth's distance
        const one = (v, color, w) => {
          const mag = Math.hypot(v[0], v[1]);
          if (mag < 1e-12) return;
          const len = Lmax * Math.sqrt(mag / ref);
          arrow(ctx, px, py, px + (v[0] / mag) * len, py - (v[1] / mag) * len, color, w);
        };
        one(st.arrows.sun, COLOR.sun, 2);
        one(st.arrows.frame, COLOR.frame, 2);
        one(st.arrows.earth, COLOR.earth, 2);
        one(st.arrows.net, COLOR.net, 3);
      }
      ctx.strokeStyle = st.dragging ? COLOR.net : "rgba(244, 247, 255, 0.85)";
      ctx.lineWidth = st.dragging ? 2.5 : 1.8;
      ctx.beginPath(); ctx.arc(px, py, st.dragging ? 10 : 8, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, 1.6, 0, TAU); ctx.fillStyle = COLOR.net; ctx.fill();
    }

    // Edges and names. The Sun is off the left edge.
    text(ctx, "← to the Sun", 8, 14, { color: COLOR.sun, avoid: false });
    text(ctx, "Earth, not to size", Cx, Cy + st.moonKm * k + 16, { align: "center" });
    text(ctx, "Moon's orbit", Cx, Cy - st.moonKm * k - 8, { color: COLOR.moon, align: "center" });
    modelTag(ctx, 10);

    // Scale bar and the arrow key, bottom of the picture.
    const bar = 1000000 * k;
    const by = H - 12;
    ctx.strokeStyle = COLOR.label;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(W - 10 - bar, by); ctx.lineTo(W - 10, by); ctx.moveTo(W - 10 - bar, by - 3); ctx.lineTo(W - 10 - bar, by + 3); ctx.moveTo(W - 10, by - 3); ctx.lineTo(W - 10, by + 3); ctx.stroke();
    text(ctx, "1 million km", W - 10, by - 10, { align: "right", color: COLOR.dim, avoid: false });

    if (st.preview) text(ctx, "Level 1 preview: the Sun-Earth line", Cx, 30, { align: "center", color: COLOR.dim });
    if (st.legend && !st.preview) {
      const rows = [[COLOR.sun, `Sun ${st.legend.sun}`], [COLOR.earth, `Earth ${st.legend.earth}`], [COLOR.frame, `Turning frame ${st.legend.frame}`], [COLOR.net, `Net ${st.legend.net}`]];
      let y = H - 12 - rows.length * (fontPx + 3) + 2;
      for (const [c, label] of rows) {
        ctx.fillStyle = c;
        ctx.fillRect(8, y - 3, 8, 3);
        text(ctx, label, 20, y, { color: COLOR.label, avoid: false });
        y += fontPx + 3;
      }
      // The scale label shares this corner, so the note shortens on a phone.
      text(ctx, ["pulls in mm/s², arrow length ∝ √strength", "pulls in mm/s²"], 8, y + 1, { color: COLOR.dim, avoid: false, maxW: W - 130 });
    }
  }

  /* =================== LEVEL 2: keep it in the box =================== */

  function drawLevel2(ctx, st) {
    const stripH = narrow ? 52 : 60;
    const ph = H - stripH;
    const side = Math.min(W - 16, ph - 8);
    const Cx = W / 2;
    const Cy = 6 + ph / 2 - 2;
    let zoom = st.boxKm * 1.7;
    const px = st.pos[0];
    const py = st.pos[1];
    zoom = Math.max(zoom, Math.min(Math.abs(px), 1e7) * 1.15, Math.min(Math.abs(py), 1e7) * 1.15);
    const k = side / 2 / zoom;
    const P = (x, y) => [Cx + x * k, Cy - y * k];
    // A path that has long since left the box can be tens of millions of km
    // out. The clip below hides it, but the numbers still go to the canvas, so
    // pull them back to a few screens' distance: the visible part is unchanged.
    const lim = side * 4;
    const PC = (x, y) => { const [a, b] = P(x, y); return [Math.max(Cx - lim, Math.min(Cx + lim, a)), Math.max(Cy - lim, Math.min(Cy + lim, b))]; };

    ctx.save();
    ctx.beginPath(); ctx.rect(Cx - side / 2 - 4, Cy - side / 2 - 4, side + 8, side + 8); ctx.clip();

    // A light grid so drift reads as drift.
    ctx.strokeStyle = COLOR.grid;
    ctx.lineWidth = 1;
    const gridKm = zoom > 400 ? (zoom > 1500 ? 1000 : 200) : 50;
    for (let g = -Math.floor(zoom / gridKm) * gridKm; g <= zoom; g += gridKm) {
      const [gx, gy] = P(g, g);
      ctx.beginPath(); ctx.moveTo(gx, Cy - side / 2); ctx.lineTo(gx, Cy + side / 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(Cx - side / 2, gy); ctx.lineTo(Cx + side / 2, gy); ctx.stroke();
    }

    // The box.
    const bw = st.boxKm * k;
    ctx.strokeStyle = st.out ? COLOR.out : COLOR.box;
    ctx.lineWidth = 2;
    ctx.strokeRect(Cx - bw, Cy - bw, bw * 2, bw * 2);
    ctx.fillStyle = st.out ? "rgba(255, 143, 143, 0.06)" : "rgba(124, 240, 190, 0.06)";
    ctx.fillRect(Cx - bw, Cy - bw, bw * 2, bw * 2);

    // L2.
    ctx.strokeStyle = COLOR.sun;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(Cx - 7, Cy); ctx.lineTo(Cx + 7, Cy); ctx.moveTo(Cx, Cy - 7); ctx.lineTo(Cx, Cy + 7); ctx.stroke();

    // The path with no nudges at all, faint and dashed from the first day, so
    // the run has something to be better than. Once the tidy rule's path or the
    // no-nudges button is chosen, that one is drawn in its place.
    if (!st.ghostTrail && st.unaided && st.unaided.length > 1) {
      ctx.save();
      ctx.setLineDash([2, 4]);
      ctx.strokeStyle = "rgba(255, 143, 143, 0.55)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      st.unaided.forEach((p, i) => { const [x, y] = PC(p[0], p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.stroke();
      ctx.restore();
    }

    // The autopilot's path, for comparison, once it has been shown.
    if (st.ghostTrail && st.ghostTrail.length > 1) {
      ctx.strokeStyle = "rgba(199, 166, 255, 0.5)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      st.ghostTrail.forEach((p, i) => { const [x, y] = PC(p[0], p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.stroke();
    }

    // Trail.
    const trail = st.trail || [];
    if (trail.length > 1) {
      ctx.strokeStyle = "rgba(244, 247, 255, 0.55)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      trail.forEach((p, i) => { const [x, y] = PC(p[0], p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.stroke();
    }

    // Where it will be in ten days if nothing more happens.
    if (st.ahead) {
      const [ax, ay] = P(st.ahead[0], st.ahead[1]);
      const [bx, by] = P(px, py);
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = COLOR.middle;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ax, ay); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = COLOR.middle;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(ax, ay, 4, 0, TAU); ctx.stroke();
    }

    // The probe, and a flash on the nudge that has just fired.
    const [qx, qy] = P(px, py);
    if (st.flash) {
      const d = { "+x": [1, 0], "-x": [-1, 0], "+y": [0, 1], "-y": [0, -1] }[st.flash.dir];
      ctx.strokeStyle = COLOR.long;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(qx - d[0] * 14 * st.flash.age, qy + d[1] * 14 * st.flash.age); ctx.stroke();
    }
    if (st.kickFlash) {
      ctx.strokeStyle = COLOR.short;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(qx, qy, 6 + 12 * (1 - st.kickFlash), 0, TAU); ctx.stroke();
    }
    // Its velocity, as an arrow (sqrt scale, so a few cm/s is still visible).
    if (st.speedCms && !st.out) {
      const sp = Math.hypot(st.speedCms[0], st.speedCms[1]);
      if (sp > 0.02) {
        const len = Math.min(40, 10 * Math.sqrt(sp));
        arrow(ctx, qx, qy, qx + (st.speedCms[0] / sp) * len, qy - (st.speedCms[1] / sp) * len, COLOR.frame, 1.8, 5);
      }
    }
    ctx.fillStyle = st.out ? COLOR.out : COLOR.net;
    ctx.beginPath(); ctx.arc(qx, qy, 4.5, 0, TAU); ctx.fill();
    ctx.restore();

    // Labels.
    text(ctx, "L2", Cx + 10, Cy - 12, { color: COLOR.sun });
    if (!st.ghostTrail && st.unaided) text(ctx, "if you do nothing", 8, 42, { color: COLOR.short });
    if (st.speedCms && !st.out) text(ctx, "purple arrow: its speed", 8, 56, { color: COLOR.frame });
    // Inside the box's top-left corner: on a phone the space above the box is
    // taken by the two legend lines, and the overlap nudge would push the label
    // down onto the box's own edge.
    text(ctx, `box ±${km(st.boxKm)} km`, Cx - bw + 6, Cy - bw + 12, { color: st.out ? COLOR.out : COLOR.box });
    text(ctx, "← Earth and Sun, 1.5 million km off", 8, 14, { color: COLOR.dim });
    if (st.ahead) text(ctx, "in 10 days, if left", Math.min(W - 8, Math.max(8, P(st.ahead[0], st.ahead[1])[0] + 8)), P(st.ahead[0], st.ahead[1])[1] + 14, { color: COLOR.middle });
    modelTag(ctx, 28);

    // The year strip: a bar for the year, a tick for every disturbance and
    // every nudge, and the running totals.
    const sy = H - stripH + 14;
    const sx0 = 12;
    const sx1 = W - 12;
    const u = (d) => sx0 + (sx1 - sx0) * Math.min(1, Math.max(0, d / st.yearDays));
    ctx.fillStyle = "rgba(150, 168, 196, 0.2)";
    ctx.fillRect(sx0, sy, sx1 - sx0, 6);
    ctx.fillStyle = st.out ? COLOR.out : COLOR.box;
    ctx.fillRect(sx0, sy, u(st.day) - sx0, 6);
    for (const d of st.kicks || []) {
      ctx.strokeStyle = COLOR.short;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(u(d), sy - 4); ctx.lineTo(u(d), sy); ctx.stroke();
    }
    for (const n of st.nudges || []) {
      ctx.strokeStyle = COLOR.long;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(u(n), sy + 6); ctx.lineTo(u(n), sy + 11); ctx.stroke();
    }
    text(ctx, `day ${Math.floor(st.day)} of ${st.yearDays}`, 12, sy + 24, { avoid: false });
    text(ctx, `used ${st.dv.toFixed(0)} cm/s, ${st.nudgeCount} ${st.nudgeCount === 1 ? "nudge" : "nudges"}`, W - 12, sy + 24, { align: "right", avoid: false });
  }

  /* =================== LEVEL 3: what the shield has to cover =================== */

  function drawLevel3(ctx, st) {
    const split = Math.round(H * 0.6);
    hit.l3 = { ok: true, cx: 0, cy: 0, top: 0, bottom: split };

    /* ----- top: the telescope at L2 ----- */
    const cy = split / 2 + 4;
    const cx = Math.round(W * 0.6);
    hit.l3.cx = cx;
    hit.l3.cy = cy;
    const reach = Math.min(cx - 28, cy - 14, 120);
    const sunX = 22;

    // The one wedge, on the shield side: where the Sun, Earth and Moon can be.
    const wedge = (half, fill, stroke, dash) => {
      ctx.save();
      if (dash) ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx - Math.cos(half * DEG) * (cx - sunX - 8), cy - Math.sin(half * DEG) * (cx - sunX - 8));
      ctx.lineTo(cx - Math.cos(half * DEG) * (cx - sunX - 8), cy + Math.sin(half * DEG) * (cx - sunX - 8));
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.restore();
    };
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, split); ctx.clip();
    wedge(st.haloDeg, null, "rgba(124, 240, 190, 0.55)", true);
    wedge(st.moonDeg, "rgba(255, 210, 122, 0.13)", "rgba(255, 210, 122, 0.5)", false);

    // The allowed directions: STScI's 85 to 135 degrees from the Sun, on both sides of the line.
    for (const sgn of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      const a0 = st.forMin * DEG;
      const a1 = st.forMax * DEG;
      for (let a = a0; a <= a1 + 1e-9; a += (a1 - a0) / 24) ctx.lineTo(cx - Math.cos(a) * reach, cy - sgn * Math.sin(a) * reach);
      ctx.closePath();
      ctx.fillStyle = "rgba(124, 240, 190, 0.14)";
      ctx.fill();
      ctx.strokeStyle = "rgba(124, 240, 190, 0.5)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.restore();

    // The Sun, Earth and Moon, all on one side: directions only, not distances.
    ctx.fillStyle = COLOR.sun;
    ctx.beginPath(); ctx.arc(sunX, cy, 8, 0, TAU); ctx.fill();
    ctx.fillStyle = COLOR.earth;
    ctx.beginPath(); ctx.arc(sunX + 34, cy, 4.5, 0, TAU); ctx.fill();
    ctx.fillStyle = COLOR.moon;
    const mx = sunX + 34;
    ctx.beginPath(); ctx.arc(mx + 12, cy - 6, 2.2, 0, TAU); ctx.fill();

    // The shield: a bar across the Sun-ward side of the telescope.
    ctx.strokeStyle = COLOR.shield;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx - 14, cy - 17); ctx.lineTo(cx - 14, cy + 17); ctx.stroke();
    ctx.strokeStyle = "rgba(228, 185, 90, 0.45)";
    ctx.lineWidth = 1;
    for (const o of [-4, -8]) { ctx.beginPath(); ctx.moveTo(cx - 14 + o, cy - 15); ctx.lineTo(cx - 14 + o, cy + 15); ctx.stroke(); }

    // The telescope and where it is pointing.
    const a = st.theta * DEG;
    const tx = cx - Math.cos(a) * reach;
    const ty = cy - Math.sin(a) * reach;
    ctx.strokeStyle = st.allowed ? COLOR.long : COLOR.out;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.fillStyle = st.allowed ? COLOR.long : COLOR.out;
    ctx.beginPath(); ctx.arc(tx, ty, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = COLOR.net;
    ctx.fillRect(cx - 4, cy - 4, 8, 8);

    text(ctx, "Sun", sunX, cy - 16, { color: COLOR.sun, align: "left", avoid: false });
    text(ctx, "Earth", sunX + 34, cy + 14, { color: COLOR.earth, align: "left" });
    text(ctx, `Moon ±${st.moonDeg.toFixed(0)}°`, sunX + 20, cy - 28, { color: COLOR.moon, align: "left" });
    text(ctx, "shield", cx - 14, cy + 30, { color: COLOR.shield, align: "center" });
    text(ctx, `${st.theta.toFixed(0)}° from the Sun`, Math.min(W - 8, tx + 8), Math.max(ty + (ty < cy ? -10 : 10), 28), { color: st.allowed ? COLOR.long : COLOR.out });
    text(ctx, `halo: up to ${st.haloDeg}°`, sunX + 100, Math.min(cy + 38, split - 24), { color: COLOR.long });
    text(ctx, `Webb at L2, ${st.skyPct}% of the sky at a time`, 8, split - 8, { color: COLOR.label, avoid: false });
    modelTag(ctx, 10);

    /* ----- bottom: a telescope in low orbit ----- */
    const oy0 = split + 2;
    const oh = H - oy0;
    ctx.strokeStyle = COLOR.grid;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, split); ctx.lineTo(W, split); ctx.stroke();
    // True ratio of the Earth's radius to the orbit's.
    const ratio = 1 / (1 + st.leoAltKm / st.earthKm);
    // The whole Earth has to fit under the satellite: the orbit's radius plus
    // the Earth's, and the margin at the top, must be no more than the half.
    const orbR = Math.min((oh - 30) / (1 + ratio), W * 0.28);
    const eR = orbR * ratio;
    const ex = Math.round(W * 0.62);
    const ecy = oy0 + 18 + orbR; // the satellite sits at the top of its orbit
    const satX = ex;
    const satY = ecy - orbR;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, oy0, W, oh); ctx.clip();
    // Sky Earth blocks: the cone from the satellite out to the Earth's edge.
    const half = st.leoHalfDeg * DEG;
    ctx.beginPath();
    ctx.moveTo(satX, satY);
    ctx.lineTo(satX - Math.sin(half) * orbR * 2, satY + Math.cos(half) * orbR * 2);
    ctx.lineTo(satX + Math.sin(half) * orbR * 2, satY + Math.cos(half) * orbR * 2);
    ctx.closePath();
    ctx.fillStyle = "rgba(255, 143, 143, 0.14)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 143, 143, 0.6)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#0f2b47";
    ctx.beginPath(); ctx.arc(satX, ecy, eR, 0, TAU); ctx.fill();
    ctx.strokeStyle = COLOR.earth;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = COLOR.net;
    ctx.fillRect(satX - 3, satY - 3, 6, 6);
    ctx.fillStyle = COLOR.sun;
    ctx.beginPath(); ctx.arc(22, oy0 + oh / 2, 8, 0, TAU); ctx.fill();
    ctx.strokeStyle = "rgba(255, 210, 122, 0.4)";
    ctx.lineWidth = 1;
    for (const o of [-14, 0, 14]) { ctx.beginPath(); ctx.moveTo(34, oy0 + oh / 2 + o); ctx.lineTo(satX - eR - 4, oy0 + oh / 2 + o); ctx.stroke(); }
    text(ctx, "Sun", 22, oy0 + oh / 2 - 16, { color: COLOR.sun, avoid: false });
    text(ctx, `Low orbit: Earth blocks ${st.leoSkyPct}% of the sky`, 8, oy0 + oh - 8, { avoid: false });
    text(ctx, `${st.leoMin} min a lap`, W - 8, oy0 + 10, { color: COLOR.dim, align: "right", avoid: false });
  }

  /* ---------- Frame ---------- */

  function draw(ctx) {
    placed = [];
    const st = getState ? getState() : null;
    if (!st) return;
    if (st.mode === "l1") drawLevel1(ctx, st);
    else if (st.mode === "l2") drawLevel2(ctx, st);
    else if (st.mode === "l3") drawLevel3(ctx, st);
  }

  let stage = null;
  stage = new Stage(canvas, {
    draw,
    update: (dt) => onFrame(dt),
    onResize: layout,
  });
  layout(stage);
  stage.start();

  return {
    stage,
    redraw: () => stage.renderOnce(),
    // Level 1: pixel to a place on the Sun-Earth line (km from the Earth, positive away from the Sun).
    l1At(x, y) {
      const m = hit.l1;
      if (!m.ok) return null;
      return { xKm: (x - m.cx) / m.k, yKm: -(y - m.cy) / m.k };
    },
    // Level 3: a press in the top sketch gives an angle from the Sun, 0 to 180.
    inL3Top: (x, y) => hit.l3.ok && y <= hit.l3.bottom,
    l3AngleAt(x, y) {
      const m = hit.l3;
      if (!m.ok) return null;
      const dx = m.cx - x; // positive toward the Sun
      const dy = Math.abs(y - m.cy);
      return Math.min(180, Math.max(0, Math.atan2(dy, dx) / DEG));
    },
  };
}
