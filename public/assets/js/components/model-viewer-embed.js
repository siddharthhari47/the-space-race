// A small, inline 3D viewer for theory pages — the "see it for yourself"
// widget that sits mid-paragraph next to an explanation, as opposed to
// the full dedicated exhibit pages (flight-lab/interactive-aircraft.html,
// interactive-helicopter.html) which mount the same underlying framework
// through a plain #model-explorer-root div instead of this element.
//
// <model-viewer-embed data-model="merlin-mk2-helicopter" data-focus="main-rotor"></model-viewer-embed>
//
// data-model must match a config filename under src/model-explorer/configs/
// (minus .ts). data-focus is optional — a hotspot id to pre-select on load.
// Nothing loads until this element is near the viewport: the ~330KB gzipped
// model-explorer bundle and that model's GLB both stay unfetched on any page
// that doesn't actually scroll to one of these, and a page with several
// embeds only pays for the bundle once (the browser caches the module).
// Part names are always visible and the markers are big enough to tap.
// style.css hides each name until hover, so a visitor who never hovers
// would see only unlabelled dots.
if (!document.getElementById("explorer-labels-open")) {
  const open = document.createElement("style");
  open.id = "explorer-labels-open";
  open.textContent =
    ".explorer-hotspot-label{opacity:1!important;font-size:1rem!important;color:#fff!important}" +
    ".explorer-hotspot-marker{width:44px!important;height:44px!important}" +
    ".explorer-hotspot-dot{width:14px!important;height:14px!important}";
  document.head.appendChild(open);
}

class ModelViewerEmbed extends HTMLElement {
  connectedCallback() {
    this.classList.add("model-viewer-embed");
    if (!this.hasAttribute("role")) this.setAttribute("role", "img");
    if (!this.hasAttribute("aria-label")) {
      this.setAttribute(
        "aria-label",
        "Interactive 3D model. Drag to rotate, scroll or pinch to zoom, click a marker to explore a part."
      );
    }
    // A still picture of the model (data-poster, with data-alt describing it)
    // stands in until the 3D one has loaded and stays if it cannot load.
    this.innerHTML = this._stillHtml("Loading 3D model�");
    if (this.dataset.poster) this.style.setProperty("--poster-url", `url("${this.dataset.poster}")`);

    // Say how to use it, in plain words, right under the model. A page that
    // writes its own sentence sets data-hint="none".
    if (!this._hint && this.dataset.hint !== "none") {
      this._hint = document.createElement("p");
      this._hint.className = "model-viewer-hint";
      this._hint.textContent = "Drag to turn the model. Tap a glowing circle to learn about that part.";
      this.insertAdjacentElement("afterend", this._hint);
    }

    this._observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          this._observer.disconnect();
          this._mount();
        }
      },
      { rootMargin: "400px" }
    );
    this._observer.observe(this);
  }

  _stillHtml(message) {
    const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    const img = this.dataset.poster
      ? `<img class="model-viewer-embed-still" src="${esc(this.dataset.poster)}" alt="${esc(this.dataset.alt || "")}" width="800" height="450" loading="lazy" />`
      : "";
    return `<div class="model-viewer-embed-placeholder">${img}<span class="model-viewer-embed-msg">${message}</span></div>`;
  }

  disconnectedCallback() {
    this._observer?.disconnect();
    this._hint?.remove();
    this._hint = null;
  }

  async _mount() {
    const modelKey = this.dataset.model;
    if (!modelKey) {
      this.innerHTML = `<div class="model-viewer-embed-placeholder">Missing data-model attribute.</div>`;
      return;
    }

    // No WebGL (old phone, blocked, or a software-only browser): keep the still.
    try {
      const probe = document.createElement("canvas");
      if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) throw new Error("no WebGL");
    } catch {
      this.innerHTML = this._stillHtml("This device cannot show the 3D model, so here is a picture instead.");
      return;
    }

    try {
      // Named ES exports from this entry aren't reliable (see main.tsx's
      // comment) — importing it still runs its top-level code, which is
      // what actually attaches window.mountModelExplorerEmbedded.
      await import("/assets/js/dist/model-explorer.js");
      if (typeof window.mountModelExplorerEmbedded !== "function") {
        throw new Error("window.mountModelExplorerEmbedded was not attached");
      }
      this.innerHTML = "";
      // data-hotspots="none" shows the model plain; data-zoom="0.6" moves the
      // starting camera in to 60% of its distance. Both affect this embed only.
      window.mountModelExplorerEmbedded(this, modelKey, this.dataset.focus || undefined, {
        noHotspots: this.dataset.hotspots === "none",
        cameraScale: parseFloat(this.dataset.zoom) || undefined,
      });
    } catch (error) {
      console.error(`model-viewer-embed: failed to load "${modelKey}"`, error);
      this.innerHTML = this._stillHtml("The 3D model could not load, so here is a picture instead.");
    }
  }
}

customElements.define("model-viewer-embed", ModelViewerEmbed);
