import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import ExplorerShell from "./ExplorerShell";
import type { ModelExplorerConfig } from "./types";

// Every config module gets bundled into this one entry (they're pure
// metadata — a handful of KB each even at several future models), keyed
// by filename. Adding a new model to the framework is exactly: a new GLB
// in public/models/, a new file here, and a `data-model="<name>"`
// attribute on a mount page — this file never changes.
const configModules = import.meta.glob<{ default: ModelExplorerConfig }>("./configs/*.ts", {
  eager: true,
});

// Part names always visible, markers big enough to tap. style.css hides
// each name until hover, which leaves a visitor who never hovers with
// unlabelled dots. Done here so every explorer page and embed gets it,
// not only the pages that remember to inject it themselves.
if (!document.getElementById("explorer-labels-open")) {
  const open = document.createElement("style");
  open.id = "explorer-labels-open";
  open.textContent =
    ".explorer-hotspot-label{opacity:1!important;font-size:1rem!important;color:#fff!important}" +
    ".explorer-hotspot-marker{width:44px!important;height:44px!important}" +
    ".explorer-hotspot-dot{width:14px!important;height:14px!important}";
  document.head.appendChild(open);
}

// Separate element (and id) on purpose: some pages and the embed script
// inject "explorer-labels-open" themselves before this bundle runs, which
// would make the guard above skip everything, including these rules.
if (!document.getElementById("explorer-labels-phone")) {
  const phone = document.createElement("style");
  phone.id = "explorer-labels-phone";
  phone.textContent =
    /* Every marker shows its number, matched by numbers on the Parts
       buttons. Names that would land on another name or marker are hidden
       by the collision pass in HotspotMarkers. */
    ".explorer-hotspot-label.is-clashing{visibility:hidden}" +
    ".explorer-hotspot-dot{display:none!important}" +
    ".explorer-hotspot-num{display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;background:#05070f;color:#fff;font:700 1rem/1 var(--font-body,sans-serif)}" +
    ".explorer-hotspot-marker[aria-expanded=true] .explorer-hotspot-num{background:var(--accent,#5eead4);color:#05070f}" +
    ".explorer-part-num{display:inline-block;min-width:1.6em;font-weight:700}" +
    /* Phones: no floating names at all (they pile up); the selected part
       keeps its name. */
    "@media (max-width:720px){" +
    ".explorer-canvas-region{aspect-ratio:1/1}" +
    ".explorer-hotspot{position:relative}" +
    /* Smaller markers on phones so close parts (rotor, swashplate, engine)
       overlap less; the numbered Parts buttons below the canvas are the
       main way to pick a part here, and they keep their 44 px size. */
    ".explorer-hotspot-marker{width:30px!important;height:30px!important}" +
    ".explorer-hotspot-num{width:22px;height:22px;font-size:0.8rem}" +
    ".explorer-hotspot-label{display:none}" +
    ".explorer-hotspot.is-selected .explorer-hotspot-label{display:block;position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:2px;z-index:5}" +
    "}";
  document.head.appendChild(phone);
}

function resolveConfig(key: string): ModelExplorerConfig | undefined {
  return configModules[`./configs/${key}.ts`]?.default;
}

function mount() {
  const container = document.getElementById("model-explorer-root");
  if (!container) return;

  const modelKey = container.dataset.model;
  if (!modelKey) {
    console.error("model-explorer-root is missing a data-model attribute");
    return;
  }

  const config = resolveConfig(modelKey);
  if (!config) {
    console.error(`No model-explorer config found for "${modelKey}"`);
    return;
  }

  createRoot(container).render(
    <StrictMode>
      <ExplorerShell config={config} />
    </StrictMode>
  );
}

// Used by model-viewer-embed.js: a theory page can have several small
// embedded viewers (one per part being discussed), each mounted lazily by
// that custom element once it nears the viewport — this function is the
// mount() equivalent for one of those, taking the target element directly
// rather than looking it up by a fixed id, since there can be more than
// one on a page.
//
// Attached to `window` rather than used as an ES module export: Vite's
// regular (non-lib) build mode doesn't guarantee named exports survive on
// an entry chunk for external consumption (confirmed live — the built
// bundle's export list was empty even though this function is exported
// here). Every other bridge between the static site and this React island
// already goes through the DOM (a mount div's data-* attributes), not
// module imports, so a window global is consistent with that pattern
// rather than a workaround bolted on.
//
// `options` changes this one embed only, never the config the full explorer
// pages read: `noHotspots` shows the model plain (no markers, Parts list or
// tour), and `cameraScale` multiplies the default camera's distance from its
// target (below 1 moves in) so a vehicle page can fill its small canvas.
function mountEmbedded(
  container: HTMLElement,
  modelKey: string,
  focusHotspotId?: string,
  options?: { noHotspots?: boolean; cameraScale?: number }
) {
  const base = resolveConfig(modelKey);
  if (!base) {
    console.error(`No model-explorer config found for "${modelKey}"`);
    return;
  }
  let config = base;
  if (options?.noHotspots) config = { ...config, hotspots: [] };
  const k = options?.cameraScale;
  if (k && k > 0 && k !== 1) {
    const { position: p, target: t } = base.cameraDefault;
    config = {
      ...config,
      cameraDefault: {
        target: t,
        position: [t[0] + (p[0] - t[0]) * k, t[1] + (p[1] - t[1]) * k, t[2] + (p[2] - t[2]) * k],
      },
    };
  }

  createRoot(container).render(
    <StrictMode>
      <ExplorerShell config={config} mode="embedded" focusHotspotId={focusHotspotId} />
    </StrictMode>
  );
}

declare global {
  interface Window {
    mountModelExplorerEmbedded: typeof mountEmbedded;
  }
}
window.mountModelExplorerEmbedded = mountEmbedded;

mount();
