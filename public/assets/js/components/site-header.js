import { NAV_ITEMS } from "./nav-data.js";
import { recordThisPage, markVisited } from "./visited-dots.js";

function renderItem(item, current) {
  const isCurrent = item.id === current;

  if (item.groups) {
    // A wing: the map link first, then the wing's pages in labelled groups.
    // The groups sit side by side on desktop and stack in the mobile accordion
    // (style.css); the trigger, aria-expanded and Escape handling are the same
    // as for a flat dropdown, so keyboard behaviour does not change.
    return `
      <li class="nav-item has-children">
        <button
          class="nav-trigger"
          type="button"
          aria-expanded="false"
          aria-controls="menu-${item.id}"
          ${isCurrent ? 'aria-current="true"' : ""}
        >
          ${item.label}
          <span class="chevron" aria-hidden="true"></span>
        </button>
        <div class="nav-dropdown nav-mega" id="menu-${item.id}">
          <a class="nav-wing-map" href="${item.overview.href}">${item.overview.label}<span aria-hidden="true"> &rarr;</span></a>
          <div class="nav-groups">
            ${item.groups
              .map(
                (group, i) => {
              // In the phone drawer only the group holding the page you are on
              // starts open, so on any other page every group heading shows at
              // once instead of the first group's nine links pushing the rest
              // off the screen.
              const open = group.items.some((child) => child.href.split("#")[0] === location.pathname);
              return `
            <div class="nav-group" role="group" aria-labelledby="menu-${item.id}-g${i}"${open ? " data-open" : ""}>
              <p class="nav-group-label" id="menu-${item.id}-g${i}">${group.label}</p>
              <ul>
                ${group.items.map((child) => `<li><a href="${child.href}">${child.label}</a></li>`).join("")}
              </ul>
            </div>`;
              }
              )
              .join("")}
          </div>
        </div>
      </li>`;
  }

  if (item.children) {
    return `
      <li class="nav-item has-children">
        <button
          class="nav-trigger"
          type="button"
          aria-expanded="false"
          aria-controls="menu-${item.id}"
          ${isCurrent ? 'aria-current="true"' : ""}
        >
          ${item.label}
          <span class="chevron" aria-hidden="true"></span>
        </button>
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
      <a href="${item.href}" ${isCurrent ? 'aria-current="page"' : ""}>${item.label}</a>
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
            aria-label="Toggle navigation"
          >
            <span class="nav-toggle-bar"></span>
            <span class="nav-toggle-bar"></span>
            <span class="nav-toggle-bar"></span>
          </button>
          <nav class="site-nav" id="primary-nav" data-state="closed" aria-label="Primary">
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
    const nav = this.querySelector(".site-nav");
    const backdrop = this.querySelector(".nav-backdrop");
    const triggers = Array.from(this.querySelectorAll(".nav-trigger"));

    const closeMobileNav = () => {
      toggle.setAttribute("aria-expanded", "false");
      nav.dataset.state = "closed";
      backdrop.dataset.state = "closed";
    };

    const openMobileNav = () => {
      toggle.setAttribute("aria-expanded", "true");
      nav.dataset.state = "open";
      backdrop.dataset.state = "open";
    };

    toggle.addEventListener("click", () => {
      const isOpen = toggle.getAttribute("aria-expanded") === "true";
      isOpen ? closeMobileNav() : openMobileNav();
    });

    backdrop.addEventListener("click", closeMobileNav);

    triggers.forEach((trigger) => {
      trigger.addEventListener("click", () => {
        const isOpen = trigger.getAttribute("aria-expanded") === "true";
        triggers.forEach((t) => t.setAttribute("aria-expanded", "false"));
        trigger.setAttribute("aria-expanded", isOpen ? "false" : "true");
      });
    });

    // In the phone drawer a wing's groups are a second accordion level, so a
    // long wing does not push its later groups a screen down. On desktop every
    // group is visible and its label is plain text: a disabled button there
    // would be read out as a dimmed control for each heading, so the button is
    // only put in when the drawer is showing. 900 px is the same breakpoint the
    // drawer CSS uses (style.css, max-width: 900px).
    const phone = window.matchMedia("(max-width: 900px)");
    const labels = Array.from(this.querySelectorAll(".nav-group-label"));
    labels.forEach((label) => {
      label.dataset.text = label.textContent.trim();
    });
    const syncGroupLabels = () => {
      labels.forEach((label) => {
        const group = label.closest(".nav-group");
        label.textContent = "";
        if (phone.matches) {
          const button = document.createElement("button");
          button.className = "nav-group-toggle";
          button.type = "button";
          button.setAttribute("aria-expanded", String(group.hasAttribute("data-open")));
          button.textContent = label.dataset.text;
          label.append(button);
        } else {
          label.textContent = label.dataset.text;
        }
      });
    };
    syncGroupLabels();
    phone.addEventListener("change", syncGroupLabels);
    this.addEventListener("click", (event) => {
      const button = event.target.closest && event.target.closest(".nav-group-toggle");
      if (!button) return;
      const group = button.closest(".nav-group");
      const open = group.hasAttribute("data-open");
      group.toggleAttribute("data-open", !open);
      button.setAttribute("aria-expanded", String(!open));
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;

      if (nav.dataset.state === "open") {
        closeMobileNav();
        toggle.focus();
        return;
      }

      const openTrigger = triggers.find((t) => t.getAttribute("aria-expanded") === "true");
      if (openTrigger) {
        openTrigger.setAttribute("aria-expanded", "false");
        openTrigger.focus();
      }
    });

    this.addEventListener("focusout", (event) => {
      // Close an open menu when focus leaves it, including when Tab moves on
      // to the next menu's trigger, so two wing menus are never open at once.
      const next = event.relatedTarget;
      triggers.forEach((t) => {
        if (t.getAttribute("aria-expanded") !== "true") return;
        if (next && t.closest(".nav-item").contains(next)) return;
        t.setAttribute("aria-expanded", "false");
      });
    });
  }
}

customElements.define("site-header", SiteHeader);
