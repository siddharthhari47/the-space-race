import { NAV_ITEMS } from "./nav-data.js";
import { recordThisPage, markVisited } from "./visited-dots.js";

function renderItem(item, current) {
  const isCurrent = item.id === current;

  if (item.groups) {
    // A wing is two controls side by side: the name, which is a real link to
    // the wing's hub page, and a "More" button that opens the list of the
    // wing's pages. The list opens on a click or tap only, never on hover, so
    // it cannot appear and vanish under a shaky hand. The groups sit side by
    // side on desktop and stack in one flat list in the phone drawer.
    return `
      <li class="nav-item has-children">
        <div class="nav-split">
          <a class="nav-link" href="${item.href}" ${isCurrent ? 'aria-current="page"' : ""}>${item.label}</a>
          <button
            class="nav-trigger"
            type="button"
            aria-expanded="false"
            aria-controls="menu-${item.id}"
            aria-label="More ${item.label} pages"
          >
            <span class="nav-more-text">All pages</span>
            <span class="chevron" aria-hidden="true"></span>
          </button>
        </div>
        <div class="nav-dropdown nav-mega" id="menu-${item.id}">
          <div class="nav-groups">
            ${item.groups
              .map(
                (group, i) => `
            <div class="nav-group" role="group" aria-labelledby="menu-${item.id}-g${i}">
              <p class="nav-group-label" id="menu-${item.id}-g${i}">${group.label}</p>
              <ul>
                ${group.items.map((child) => `<li><a href="${child.href}">${child.label}</a></li>`).join("")}
              </ul>
            </div>`
              )
              .join("")}
          </div>
        </div>
      </li>`;
  }

  if (item.children) {
    return `
      <li class="nav-item has-children">
        <div class="nav-split">
          <a class="nav-link" href="${item.href}" ${isCurrent ? 'aria-current="page"' : ""}>${item.label}</a>
          <button
            class="nav-trigger"
            type="button"
            aria-expanded="false"
            aria-controls="menu-${item.id}"
            aria-label="More ${item.label} pages"
          >
            <span class="nav-more-text">All pages</span>
            <span class="chevron" aria-hidden="true"></span>
          </button>
        </div>
        <div class="nav-dropdown" id="menu-${item.id}">
          <ul>
            ${item.children
              .map((child) => `<li><a href="${child.href}">${child.label}</a></li>`)
              .join("")}
          </ul>
        </div>
      </li>`;
  }

  return `
    <li class="nav-item">
      <a class="nav-link" href="${item.href}" ${isCurrent ? 'aria-current="page"' : ""}>${item.label}</a>
    </li>`;
}

class SiteHeader extends HTMLElement {
  connectedCallback() {
    const current = this.getAttribute("current") || "";
    // The header draws the logo 32px tall. The full 1280x720 file was 125 KB
    // on every page for that, so the header gets a 114x64 copy (twice the
    // drawn size for dense screens) with a PNG for browsers without WebP. A
    // page that passes its own logo attribute still gets exactly that file.
    const logo = this.getAttribute("logo");
    const logoImg = logo
      ? `<img src="${logo}" alt="The Space Race logo" />`
      : `<picture>
              <source srcset="/assets/images/logo-header.webp" type="image/webp" />
              <img src="/assets/images/logo-header.png" width="114" height="64" alt="The Space Race logo" />
            </picture>`;
    const brandHref = this.getAttribute("brand-href") || "/index.html";

    this.innerHTML = `
      <header class="site-header">
        <div class="nav-inner">
          <a class="brand" href="${brandHref}">
            ${logoImg}
            <span>The Space Race</span>
          </a>
          <button
            class="nav-toggle"
            type="button"
            aria-expanded="false"
            aria-controls="primary-nav"
          >
            <span class="nav-toggle-bars" aria-hidden="true">
              <span class="nav-toggle-bar"></span>
              <span class="nav-toggle-bar"></span>
              <span class="nav-toggle-bar"></span>
            </span>
            <span class="nav-toggle-text">Menu</span>
          </button>
          <nav class="site-nav" id="primary-nav" data-state="closed" aria-label="Primary">
            <button class="nav-close" type="button">Close menu</button>
            <ul class="nav-top">
              ${NAV_ITEMS.map((item) => renderItem(item, current)).join("")}
            </ul>
          </nav>
        </div>
      </header>
      <div class="nav-backdrop" data-state="closed"></div>
    `;

    this._wireUp();

    // After the menu exists: note this page as opened, then dot the menu links
    // to pages opened before. Storage trouble is handled inside; it never
    // reaches here.
    recordThisPage();
    // Only the drop-down pages, not the top-level words: nearly every returning
    // visitor has opened a section, so a dot there would always be on.
    this.querySelectorAll(".nav-dropdown").forEach((menu) => markVisited(menu));
  }

  _wireUp() {
    const toggle = this.querySelector(".nav-toggle");
    const toggleText = this.querySelector(".nav-toggle-text");
    const nav = this.querySelector(".site-nav");
    const backdrop = this.querySelector(".nav-backdrop");
    const closeButton = this.querySelector(".nav-close");
    const triggers = Array.from(this.querySelectorAll(".nav-trigger"));

    const closeMobileNav = () => {
      toggle.setAttribute("aria-expanded", "false");
      toggleText.textContent = "Menu";
      nav.dataset.state = "closed";
      backdrop.dataset.state = "closed";
    };

    const openMobileNav = () => {
      toggle.setAttribute("aria-expanded", "true");
      toggleText.textContent = "Close";
      nav.dataset.state = "open";
      backdrop.dataset.state = "open";
    };

    toggle.addEventListener("click", () => {
      const isOpen = toggle.getAttribute("aria-expanded") === "true";
      isOpen ? closeMobileNav() : openMobileNav();
    });

    backdrop.addEventListener("click", closeMobileNav);
    closeButton.addEventListener("click", () => {
      closeMobileNav();
      toggle.focus();
    });

    // The "More" list is shown by data-open on its <li>, set only here, so
    // nothing opens on hover. aria-expanded on the button says the same thing.
    const setOpen = (trigger, open) => {
      trigger.setAttribute("aria-expanded", String(open));
      trigger.closest(".nav-item").toggleAttribute("data-open", open);
    };
    const closeAll = () => triggers.forEach((t) => setOpen(t, false));

    triggers.forEach((trigger) => {
      trigger.addEventListener("click", () => {
        const isOpen = trigger.getAttribute("aria-expanded") === "true";
        closeAll();
        setOpen(trigger, !isOpen);
      });
    });

    // A tap anywhere else puts an open list away.
    document.addEventListener("click", (event) => {
      if (this.contains(event.target)) return;
      closeAll();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;

      const openTrigger = triggers.find((t) => t.getAttribute("aria-expanded") === "true");
      if (openTrigger) {
        setOpen(openTrigger, false);
        openTrigger.focus();
        return;
      }

      if (nav.dataset.state === "open") {
        closeMobileNav();
        toggle.focus();
      }
    });

    this.addEventListener("focusout", (event) => {
      // Close an open list when focus leaves it, including when Tab moves on
      // to the next wing, so two lists are never open at once.
      const next = event.relatedTarget;
      triggers.forEach((t) => {
        if (t.getAttribute("aria-expanded") !== "true") return;
        if (next && t.closest(".nav-item").contains(next)) return;
        setOpen(t, false);
      });
    });
  }
}

customElements.define("site-header", SiteHeader);
