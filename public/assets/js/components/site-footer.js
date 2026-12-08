class SiteFooter extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `
      <footer class="site-footer">
        <div class="footer-links">
          <a href="/index.html">Home</a>
          <a href="/space-lab/index.html">Space Lab</a>
          <a href="/space-lab/words.html">Space words</a>
          <a href="/flight-lab/index.html">Flight Lab</a>
          <a href="/vehicles/index.html">Vehicles</a>
          <a href="/playground/index.html">Simulators</a>
          <a href="/timeline/index.html">Timeline</a>
          <a href="/blog/index.html">Blog</a>
          <a href="/about/index.html">About</a>
          <a href="/references/index.html">References</a>
          <a href="/engineering-lab/index.html">Engineering Lab</a>
          <a href="https://github.com/siddharthhari47/the-space-race" target="_blank" rel="noopener">Source code on GitHub</a>
        </div>
        <div class="footer-contact">
          <h2>Contact Me</h2>
          <p><a href="mailto:siddharth.hari47@gmail.com">siddharth.hari47@gmail.com</a></p>
          <p><a href="https://wa.me/918939358926" target="_blank" rel="noopener">WhatsApp: +91 89393 58926</a></p>
          <p class="footer-note">No calls, please &mdash; WhatsApp or email only.</p>
        </div>
        <p>Written by Siddharth Hariharan</p>
        <p>&copy; 2026 The Space Race. All rights reserved.</p>
      </footer>
    `;
  }
}

customElements.define("site-footer", SiteFooter);
