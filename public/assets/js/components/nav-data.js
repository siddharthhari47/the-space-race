// Single source of truth for the site's navigation tree.
// Consumed by <site-header> to render both the desktop mega-menu and the
// mobile off-canvas accordion from the same data. All hrefs are root-relative
// so the same data works no matter how deep the current page lives.
//
// Shape of an item:
//   { id, label, href }                         a plain link
//   { id, label, href, overview, groups }       a wing: one "Wing map" link on
//                                               top, then the wing's pages in
//                                               short labelled groups
//   { id, label, href, children }               a flat dropdown (nothing uses
//                                               this today; kept so a small
//                                               section does not need groups)
// Every page of a wing is listed in its groups, and the same pages are drawn
// on the wing map (assets/data/wing-map.json). tools/nav-check.mjs fails if the
// two lists disagree or if a page has no way in.

// No "Home" entry: the brand logo on the left of the header already links
// to /index.html (see site-header.js's brandHref), so a Home item was a
// second control doing the same job. Removing it also stops the nav from
// opening with the one destination every visitor can already find.
export const NAV_ITEMS = [
  {
    id: "space-lab",
    label: "Space Lab",
    href: "/space-lab/index.html",
    overview: { label: "Wing map", href: "/space-lab/index.html" },
    groups: [
      {
        label: "Rooms",
        items: [
          { label: "Rockets", href: "/space-lab/rockets.html" },
          { label: "Satellites", href: "/space-lab/satellites.html" },
          { label: "CubeSats", href: "/space-lab/cubesats.html" },
          { label: "Spacecraft", href: "/space-lab/spacecraft.html" },
          { label: "Space Stations", href: "/space-lab/space-stations.html" },
          { label: "Planetary Missions", href: "/space-lab/planetary-missions.html" },
        ],
      },
      {
        label: "Try it",
        items: [
          { label: "Hit the window to Mars", href: "/space-lab/mars-window.html" },
          { label: "The Solar System to scale", href: "/space-lab/solar-system-scale.html" },
          { label: "Find a planet", href: "/space-lab/find-a-planet.html" },
          { label: "Bring it home", href: "/space-lab/reentry.html" },
          { label: "A day on the ISS", href: "/space-lab/iss-day.html" },
          { label: "Park a telescope at L2", href: "/space-lab/webb-l2.html" },
        ],
      },
      // Vehicle dashboards are not on the wing map (the map is the wing's own
      // pages); the group is here so a vehicle is one click from the wing menu.
      // "All vehicles" opens the atlas of both wings. It used to be a sixth
      // top-level item as well, which put every dashboard in the menu twice.
      {
        label: "Vehicles",
        items: [
          { label: "All vehicles", href: "/vehicles/index.html" },
          { label: "International Space Station", href: "/vehicles/iss.html" },
          { label: "Saturn V", href: "/vehicles/saturn-v.html" },
          { label: "Hubble Space Telescope", href: "/vehicles/hubble.html" },
          { label: "James Webb Space Telescope", href: "/vehicles/jwst.html" },
        ],
      },
    ],
  },
  {
    id: "flight-lab",
    label: "Flight Lab",
    href: "/flight-lab/index.html",
    overview: { label: "Wing map", href: "/flight-lab/index.html" },
    groups: [
      {
        label: "Rooms",
        items: [
          { label: "Aerodynamics", href: "/flight-lab/aerodynamics.html" },
          { label: "Atmosphere & Altitude", href: "/flight-lab/atmosphere-and-altitude.html" },
          { label: "Flight Dynamics", href: "/flight-lab/flight-dynamics.html" },
          { label: "Aircraft Systems", href: "/flight-lab/aircraft-systems.html" },
          { label: "Commercial Aircraft", href: "/flight-lab/commercial-aircraft.html" },
          { label: "Military Aircraft", href: "/flight-lab/military-aircraft.html" },
          { label: "Private Aviation", href: "/flight-lab/private-aviation.html" },
          { label: "Helicopter Aerodynamics", href: "/flight-lab/helicopter-aerodynamics.html" },
          { label: "What Makes a Fighter Different", href: "/flight-lab/fighter-aircraft.html" },
        ],
      },
      // The four 3D explorers used to be left out of the menu so each would not
      // become a separate top-level tile. As one labelled group inside the wing
      // they cost one block in the dropdown and every model is in one place.
      {
        label: "3D aircraft",
        items: [
          { label: "Airliner, in 3D", href: "/flight-lab/interactive-aircraft.html" },
          { label: "Freighter, in 3D", href: "/flight-lab/interactive-cargo-aircraft.html" },
          { label: "Helicopter, in 3D", href: "/flight-lab/interactive-helicopter.html" },
          { label: "Fighter, in 3D", href: "/flight-lab/interactive-fighter-aircraft.html" },
        ],
      },
      {
        label: "Missions",
        items: [
          { label: "Loading & Balance", href: "/flight-lab/loading-and-balance.html" },
          { label: "You have one runway", href: "/flight-lab/runway.html" },
          { label: "Cargo mission", href: "/flight-lab/cargo-mission.html" },
          { label: "Departure window", href: "/flight-lab/departure-window.html" },
        ],
      },
      {
        label: "Vehicles",
        items: [
          { label: "All vehicles", href: "/vehicles/index.html" },
          { label: "Boeing 777-300ER", href: "/vehicles/b777-300er.html" },
          { label: "Cargo aircraft", href: "/vehicles/cargo-aircraft.html" },
        ],
      },
    ],
  },
  // The Playground URL is unchanged; only the label says what the page is.
  // The page lists the simulators that have their own address, and it says on
  // each card where a simulator is also built into a lab room.
  { id: "playground", label: "Simulators", href: "/playground/index.html" },
  // Timeline is deliberately NOT a top-level nav entry. It's reached from the
  // homepage's "View full timeline" link and from contextual links on the lab
  // and blog pages, which is where it actually fits the reading flow. Please
  // don't "fix" this by adding it back: the page is intentionally a
  // destination you arrive at from a story, not a primary section.
  { id: "blog", label: "Blog", href: "/blog/index.html" },
  { id: "about", label: "About", href: "/about/index.html" },
  // Engineering Lab is not in this menu any more. It is a small index page
  // whose topics are mostly still coming-soon, so it did not earn one of the
  // five places on the top bar. It is linked from the footer on every page
  // instead (site-footer.js), next to About and References.
];
