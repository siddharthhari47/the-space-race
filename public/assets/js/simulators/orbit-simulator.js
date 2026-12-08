const EARTH_RADIUS_KM = 6371;
const MU_EARTH = 398600.4418; // km^3/s^2, matches the orbit field on the Space Lab page
const MIN_ALT_KM = 200;
const GEO_ALT_KM = 35786; // geostationary altitude, cited on the References page
const DEFAULT_ALT_KM = 408;

// The slider has to cover 200 km to 35,786 km, a factor of 180. On a linear
// scale everything a satellite actually does in low orbit would sit in the
// first 5% of the track, so the slider position is logarithmic and the
// altitude is derived from it. The top of the slider is exactly
// geostationary rather than whatever the step size lands on.
const SLIDER_MAX = 1000;
const LOG_SPAN = Math.log(GEO_ALT_KM / MIN_ALT_KM);

function altitudeFromSlider(position) {
  if (position >= SLIDER_MAX) return GEO_ALT_KM;
  const raw = MIN_ALT_KM * Math.exp((position / SLIDER_MAX) * LOG_SPAN);
  // Whole kilometres below 1,000 km, tens above it, where a kilometre
  // means nothing on this scale.
  return raw < 1000 ? Math.round(raw) : Math.round(raw / 10) * 10;
}

function sliderFromAltitude(altitude) {
  return Math.round((Math.log(altitude / MIN_ALT_KM) / LOG_SPAN) * SLIDER_MAX);
}

function formatPeriod(seconds) {
  const minutes = seconds / 60;
  return minutes < 180 ? `${minutes.toFixed(1)} min` : `${minutes.toFixed(1)} min (${(minutes / 60).toFixed(1)} h)`;
}
const TIME_SCALE = 675; // visual speed-up factor so a real ~90 min LEO orbit takes ~8s on screen
const EARTH_PX = 50;
const MIN_ORBIT_PX = 75;
const MAX_ORBIT_PX = 170;
const CENTER = 200;

function computePeriodSeconds(altitudeKm) {
  const semiMajorAxis = EARTH_RADIUS_KM + altitudeKm;
  return 2 * Math.PI * Math.sqrt(semiMajorAxis ** 3 / MU_EARTH);
}

export function mount(container) {
  container.innerHTML = `
    <style>
      .sim-orbit { font-size: 1.05rem; }
      .sim-hint { color: var(--text, #e8ecf5); margin: 0 0 1rem; }
      .sim-reset{min-height:44px;padding:0.5rem 1.1rem;font:inherit;font-weight:600;border-radius:8px;border:1px solid var(--accent, #5eead4);background:transparent;color:var(--accent, #5eead4);cursor:pointer;margin-top:1rem}
      .orbit-svg { width: 100%; max-width: 320px; display: block; margin: 0 auto 1rem; }
      .orbit-earth { fill: #1e3a5f; stroke: var(--accent, #5eead4); stroke-width: 1.5; }
      .orbit-ellipse { fill: none; stroke: var(--border, #202a4a); stroke-width: 1.5; stroke-dasharray: 4 4; }
      .orbit-sat { fill: var(--accent-2, #fb923c); }
      .orbit-field { display: block; margin-bottom: 1rem; }
      .orbit-field span { display: block; color: var(--text, #e8ecf5); font-size: 1.05rem; margin-bottom: 0.4rem; }
      .orbit-field span strong { color: var(--accent, #5eead4); }
      .orbit-field input[type="range"] { width: 100%; accent-color: var(--accent, #5eead4); }
      .orbit-readout { margin-top: 1rem; padding-top: 0.8rem; border-top: 1px solid var(--border, #202a4a); }
      .orbit-row { display: flex; justify-content: space-between; color: var(--text, #e8ecf5); font-size: 1.05rem; margin-bottom: 0.3rem; }
      .orbit-row strong { color: var(--text, #e8ecf5); }
      .orbit-caption { color: var(--text, #e8ecf5); font-size: 0.95rem; margin: 0.8rem 0 0; }
      .orbit-field input[type="range"] { min-height: 44px; }
    </style>
    <div class="sim-orbit">
      <p class="sim-hint">Move the sliders. The numbers below change as you move them.</p>
      <svg viewBox="0 0 400 400" class="orbit-svg" aria-hidden="true">
        <circle cx="200" cy="200" r="${EARTH_PX}" class="orbit-earth"></circle>
        <ellipse cx="200" cy="200" class="orbit-ellipse" data-orbit-path></ellipse>
        <circle r="5" class="orbit-sat" data-orbit-sat></circle>
      </svg>
      <label class="orbit-field">
        <span>Height above Earth (altitude): <strong data-out="altitude">${DEFAULT_ALT_KM}</strong> km</span>
        <input type="range" min="0" max="${SLIDER_MAX}" step="1" value="${sliderFromAltitude(DEFAULT_ALT_KM)}" data-field="altitude" aria-label="Altitude" aria-valuetext="${DEFAULT_ALT_KM} km" />
      </label>
      <label class="orbit-field">
        <span>Tilt of the orbit (inclination): <strong data-out="inclination">51.6</strong>°</span>
        <input type="range" min="0" max="180" step="0.1" value="51.6" data-field="inclination" />
      </label>
      <div class="orbit-readout">
        <div class="orbit-row"><span>Time for one lap (orbital period)</span><strong data-out="period"></strong></div>
        <div class="orbit-row"><span>Places it can pass over (latitude)</span><strong data-out="coverage"></strong></div>
      </div>
      <p class="orbit-caption">Defaults match the International Space Station's real orbit. The altitude slider is logarithmic and ends at geostationary, 35,786 km. A simplified 2D projection, not to scale.</p>
      <button type="button" class="sim-reset" data-reset>Reset to start values</button>
    </div>
  `;

  const altitudeInput = container.querySelector('[data-field="altitude"]');
  const inclinationInput = container.querySelector('[data-field="inclination"]');
  const orbitPath = container.querySelector("[data-orbit-path]");
  const satDot = container.querySelector("[data-orbit-sat]");

  let rx = 0;
  let ry = 0;
  let periodSeconds = computePeriodSeconds(DEFAULT_ALT_KM);
  // The slider cannot hit 408 exactly, so the default is held here until
  // the visitor first moves it.
  let altitude = DEFAULT_ALT_KM;
  let theta = 0;
  let lastFrameTime = null;
  let rafId = null;

  function recomputeOrbit() {
    const inclination = Number(inclinationInput.value);

    container.querySelector('[data-out="altitude"]').textContent = altitude.toLocaleString("en-US");
    altitudeInput.setAttribute("aria-valuetext", `${altitude.toLocaleString("en-US")} km`);
    container.querySelector('[data-out="inclination"]').textContent = inclination.toFixed(1);

    rx = MIN_ORBIT_PX + (Math.log(altitude / MIN_ALT_KM) / LOG_SPAN) * (MAX_ORBIT_PX - MIN_ORBIT_PX);
    ry = rx * Math.abs(Math.cos((inclination * Math.PI) / 180));
    orbitPath.setAttribute("rx", rx.toFixed(1));
    orbitPath.setAttribute("ry", ry.toFixed(1));

    periodSeconds = computePeriodSeconds(altitude);
    container.querySelector('[data-out="period"]').textContent = formatPeriod(periodSeconds);

    const maxLat = inclination <= 90 ? inclination : 180 - inclination;
    container.querySelector('[data-out="coverage"]').textContent = `up to ±${maxLat.toFixed(1)}° latitude`;
    if (reduceMotion) placeDot();
  }

  function frame(timestamp) {
    if (lastFrameTime === null) lastFrameTime = timestamp;
    const deltaSeconds = (timestamp - lastFrameTime) / 1000;
    lastFrameTime = timestamp;

    const angularVelocity = (2 * Math.PI * TIME_SCALE) / periodSeconds;
    theta += angularVelocity * deltaSeconds;

    placeDot();

    rafId = requestAnimationFrame(frame);
  }

  // With "reduce motion" on, the satellite does not circle. It sits at one
  // point on the orbit and moves only when a slider changes the ellipse.
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function placeDot() {
    const x = CENTER + rx * Math.cos(theta);
    const y = CENTER + ry * Math.sin(theta);
    satDot.setAttribute("cx", x.toFixed(1));
    satDot.setAttribute("cy", y.toFixed(1));
  }

  altitudeInput.addEventListener("input", () => {
    altitude = altitudeFromSlider(Number(altitudeInput.value));
    recomputeOrbit();
  });
  inclinationInput.addEventListener("input", recomputeOrbit);

  container.querySelector('[data-reset]').addEventListener('click', () => {
    altitude = DEFAULT_ALT_KM;
    altitudeInput.value = String(sliderFromAltitude(DEFAULT_ALT_KM));
    inclinationInput.value = '51.6';
    recomputeOrbit();
  });

  recomputeOrbit();
  if (reduceMotion) placeDot();
  else rafId = requestAnimationFrame(frame);

  container._cancelOrbitFrame = () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
  };
}

export function unmount(container) {
  if (container && container._cancelOrbitFrame) {
    container._cancelOrbitFrame();
  }
}
