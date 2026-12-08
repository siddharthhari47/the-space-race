# Reduced motion in the two 3D layers (review, 9 Dec 2026)

Read only. Nothing in `src/` was edited for this. Phase 51 said to treat both
folders as unguarded until someone read them; having read them, that was too
pessimistic. Apollo is well guarded. The model explorer has four guards and one
real gap. Line numbers are as of 9 December.

"Respects it" below means the code reads `prefers-reduced-motion: reduce` and
does something different. The site-wide CSS rule in `public/assets/css/style.css`
line 64 already shrinks every CSS animation and transition to 0.001 ms and
stops scroll smoothing, so DOM-side motion (the loading spinner, marker hover
effects) is covered there. It cannot reach into a canvas, which is why the
list below is about JS.

## src/model-explorer

| Motion | Where | Respects it? |
| --- | --- | --- |
| Camera fly-to between hotspots and back to the default view (a 1400 ms tween driven by `useFrame`) | `useCameraFlyTo.ts:43-51` (tween at 53-87) | Yes. Under reduce the camera is placed at the end point at once and `onComplete` fires straight away. |
| Guided tour (timer that advances hotspot to hotspot) | `useGuidedTour.ts:85-97` | Partly. The 1400 ms flight allowance is dropped to 0, so the tour does not wait for a flight that no longer happens. The dwell timer still auto-advances. That is acceptable: the tour only starts when the visitor presses Start, there is a Pause button (`ExplorerShell.tsx:131-138`), and each stop is now an instant cut, not a camera move. |
| Spinning parts (tail rotor, main rotor) driven by `spinNodes` | `Model.tsx:107-119` | Yes. `useFrame` returns early when reduce is set. The read is once per mount, see "Not handled anywhere" below. |
| Idle auto-rotate (the whole model turns slowly until you touch it, then resumes 4 s after you let go) | `AutoRotateControls.tsx:23` (state starts `true`), `:41` (`autoRotate` prop), `:48-52` (resume timer) | **No. This is the gap.** Nothing reads the media query. A reduce user gets a model that turns by itself from the first frame, and it resumes after every touch. |
| Orbit damping (the model keeps coasting for a moment after a drag) | `AutoRotateControls.tsx:33-34` (`enableDamping`, `dampingFactor`) | No, but it only follows the visitor's own drag and settles in under a second. Low priority. |
| Hotspot label collision pass (every 500 ms) | `HotspotMarkers.tsx:85` | Not motion. It toggles a class so labels do not overlap. Nothing moves. |
| Procedural clouds, gradient sky, lighting | `Clouds.tsx`, `GradientSky.tsx`, `Scene.tsx` | Static. No `useFrame`, no time input. Nothing to guard. |
| Canvas render loop | `ExplorerShell.tsx:145` (`<Canvas>`, default `frameloop`) | Runs continuously, but with only a static scene it redraws identical frames. Not a motion issue; a possible battery saving (see fixes). |
| Scroll-driven motion, smooth scroll, video, autoplay | none | None found in this folder (`grep` for scroll, behavior, video, play, autoPlay, setInterval, requestAnimationFrame). |

Proposed fixes:

1. Auto-rotate. In `AutoRotateControls.tsx` read the media query once
   (`useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, [])`,
   the same form `Model.tsx:107` uses) and pass
   `autoRotate={!reduceMotion && !suspended && autoRotate}`. Skip the resume
   `setTimeout` in `onEnd` when `reduceMotion` is true. Four lines, no
   behaviour change for anyone else.
2. Damping (optional). `enableDamping={!reduceMotion}` in the same file, so the
   model stops where the drag stops.
3. Guided tour (optional, a judgement call). If Sid wants reduce users never to
   see a self-advancing sequence, make `play()` in `useGuidedTour.ts` step once
   and wait for Next, instead of arming the dwell timer when `reduceMotion` is
   set. As it stands it is defensible.

## src/apollo

The Apollo layer reads the preference once, at module load
(`scene.js:150-152`, exported as `prefersReducedMotion`), and the whole animation
loop is built around it.

| Motion | Where | Respects it? |
| --- | --- | --- |
| The `requestAnimationFrame` render loop (`tick`) | `scene.js:1415-1459` (tick), `:1455-1459` (`start()` returns early on reduce), `:1543` (initial `start()` gated), `:1468-1470` (tab becomes visible: restart gated) | Yes. Under reduce the loop never starts. One frame is drawn synchronously at load (`:1539-1543` comment says so) and one more per scroll event. |
| Scroll-driven camera and scene (scroll position maps to mission progress, eased toward the target every frame: `state.progress` approaches `state.target` at `Math.pow(0.0022, dt)`) | `scene.js:1450-1456` (the easing), `:741-766` (`syncScroll`) | Yes. With no loop, `syncScroll` sets `state.progress = state.target` and calls `renderFrame(0)` (`:762-766`), so the scene follows the scrollbar exactly, with no easing. The camera still sweeps as the visitor scrolls, but that is 1:1 with their own input, which is the normal reading of the guideline. |
| Launch clock (the countdown runs by itself in real time from T-60 s) | `scene.js:489-515` (`tickLaunchClock`), called only from `tick` at `:1432-1438` | Yes. It lives in `tick`, which never runs under reduce, so the count sits at T-60 until the visitor scrolls. |
| Earth spin, cloud drift | `scene.js:60` and `:70` (rates), advanced at `:1126-1127` by `dt` | Yes. Both advance by `dt`, and `renderFrame(0)` passes 0. |
| Rocket plume (shader time `uTime`, layer rotation) | `plume.js:655-687`, fed `elapsed` from `scene.js:1325` | Yes. `state.elapsed` only grows by `dt` (`:1125`), so it is frozen. |
| Starfield, flare, countdown DOM | `starfield.update` at `scene.js:~1400`; `flare.js:160-185`; `countdown.js:214-222` | Yes by construction. All three are functions of scroll progress and frame state, not of time. |
| Guided tour / camera fly-to | none in this folder | There is no tour or tween. `tour.js` is the Saturn V close-up camera move, which is scroll-driven (see row 2). `journey.js` and `spline.js` are pure maths. |
| Video, autoplay | none in `src/apollo` | The NASA moonwalk film is in `public/index.html:701`: `controls`, `preload="none"`, no `autoplay`. It only plays when pressed. |
| `main.js` (boot) | `main.js:75` | Sets `data-apollo-state="still"` instead of `"ready"` under reduce, which lets the page CSS pick its own still treatment. |
| Timers | none | No `setTimeout`, `setInterval` or `scrollTo` anywhere in `src/apollo/*.js`. |

Gaps:

1. **The preference is read once and never listened to** (`scene.js:150-152`).
   A visitor who switches Reduce Motion on or off in their OS while the page is
   open gets the old behaviour until they reload. Low priority, because most
   people set it once. Fix, if wanted: `matchMedia(...).addEventListener("change", ...)`
   that calls `stop()` or `start()` and updates a `let` flag instead of the
   `const`.
2. **`window.__apollo.start()` is exposed for debugging** (`scene.js:~1690`).
   It is guarded by the same check, so a script cannot start the loop under
   reduce. No fix needed; noted so nobody adds a way round it.
3. **Scroll sweep.** Some reduce users also dislike full-viewport scroll-linked
   camera moves even when they are 1:1. There is no switch for that and the
   interlude and landing sections are the heart of the page. Only worth doing
   if Sid hears a complaint. The option would be a "still" mode that jumps
   between the shot list's keyframes instead of interpolating them.

## Summary

- Model explorer: 1 real gap (auto-rotate), 1 optional (damping), 1 judgement
  call (the tour's dwell timer). Four motions already guarded.
- Apollo: no real gap. The loop, launch clock, spin, clouds and plume are all
  stopped under reduce, and the scene follows scroll without easing. One
  low-priority item (no live listener for a mid-session change).
