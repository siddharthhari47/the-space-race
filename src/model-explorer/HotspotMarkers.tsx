import { useEffect } from "react";
import { Html } from "@react-three/drei";
import type { HotspotConfig } from "./types";

interface HotspotMarkersProps {
  hotspots: HotspotConfig[];
  selectedId: string | null;
  focusIndex: number;
  onSelect: (hotspot: HotspotConfig, index: number) => void;
  registerRef: (index: number, el: HTMLButtonElement | null) => void;
}

// Markers are fixed-pixel-size screen overlays (no distanceFactor), so
// click targets stay a consistent size regardless of camera distance —
// matching how .diagram-pin behaves in the 2D expandable-diagram
// component. Shipping without occlusion (drei's Html `occlude` prop):
// raycasting every marker against the model's meshes each frame is a real
// cost on the "mid-range laptop" performance target, and these models'
// forms are broadly convex enough that an occasional marker showing
// through the far side of the fuselage is a minor cosmetic issue.
//
// Part names are NOT shown permanently. An earlier version rendered every
// label all the time, which meant eleven of them on a fighter and
// eighteen on an airliner competing for the same few hundred pixels; it
// read as clutter over the model rather than as information about it.
// (A screen-space collision pass was tried in between, hiding labels that
// overlapped a nearer one. It worked, but it solved a problem that only
// existed because the labels were always on in the first place.)
//
// On narrow screens (under 720px, see main.tsx) the floating names are
// hidden for every marker except the selected one, and each marker shows
// its number instead. Eleven names on a 375px-wide model overlapped into
// a jumble. The numbers match the numbered "Parts" buttons under the
// canvas, which carry the full names in large type.
//
// Now a name appears when you point at a marker or select one, so the
// default view is just the model and its markers, and the text shows up
// exactly when you've expressed interest in a specific part. All of that
// is CSS — see .explorer-hotspot-label in style.css — which keeps this
// component free of any per-frame work.
export default function HotspotMarkers({
  hotspots,
  selectedId,
  focusIndex,
  onSelect,
  registerRef,
}: HotspotMarkersProps) {
  // Label collision pass. Twice a second, walk the labels in priority order
  // (selected part first, then list order) and hide any label that would
  // sit on top of a marker or on a label already kept. This is on a timer
  // rather than per frame so it costs nothing while the camera is still.
  // Hidden names are never lost: every marker carries a number that matches
  // the numbered Parts list under the canvas, and keeps its aria-label.
  useEffect(() => {
    const overlaps = (a: DOMRect, b: DOMRect) =>
      a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const pass = () => {
      const roots = Array.from(
        document.querySelectorAll<HTMLElement>(".explorer-hotspot")
      );
      const order = roots
        .map((root, i) => ({ root, i }))
        .sort((x, y) => {
          const xs = x.root.classList.contains("is-selected") ? 0 : 1;
          const ys = y.root.classList.contains("is-selected") ? 0 : 1;
          return xs - ys || x.i - y.i;
        });
      const markers = roots.map((r) =>
        r.querySelector(".explorer-hotspot-num")?.getBoundingClientRect()
      );
      const kept: DOMRect[] = [];
      for (const { root, i } of order) {
        const label = root.querySelector<HTMLElement>(".explorer-hotspot-label");
        if (!label) continue;
        const rect = label.getBoundingClientRect();
        const selected = root.classList.contains("is-selected");
        const clash =
          !selected &&
          (kept.some((k) => overlaps(rect, k)) ||
            markers.some((m, j) => j !== i && m && overlaps(rect, m)));
        label.classList.toggle("is-clashing", clash);
        if (!clash && rect.width > 0) kept.push(rect);
      }
    };
    const id = window.setInterval(pass, 500);
    pass();
    return () => window.clearInterval(id);
  }, [hotspots]);

  return (
    <>
      {hotspots.map((hotspot, index) => {
        const position = hotspot.bind === "position" ? hotspot.position : hotspot.cameraTarget;
        const isSelected = selectedId === hotspot.id;

        return (
          <Html key={hotspot.id} position={position} center zIndexRange={[20, 0]} occlude={false}>
            <div className={isSelected ? "explorer-hotspot is-selected" : "explorer-hotspot"}>
              <button
                ref={(el) => registerRef(index, el)}
                type="button"
                className="explorer-hotspot-marker"
                aria-expanded={isSelected}
                aria-label={hotspot.label}
                tabIndex={index === focusIndex ? 0 : -1}
                onClick={() => onSelect(hotspot, index)}
              >
                <span className="explorer-hotspot-dot" />
                <span className="explorer-hotspot-num" aria-hidden="true">
                  {index + 1}
                </span>
              </button>
              <span className="explorer-hotspot-label" aria-hidden="true">
                {hotspot.label}
              </span>
            </div>
          </Html>
        );
      })}
    </>
  );
}
