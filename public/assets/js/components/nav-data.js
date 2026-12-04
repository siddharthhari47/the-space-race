// Single source of truth for the site's navigation tree.
// Consumed by <site-header> to render both the desktop mega-menu and the
// mobile off-canvas accordion from the same data. All hrefs are root-relative
// so the same data works no matter how deep the current page lives.
//
// Shape of an item:
//   { id, label, href }                         a plain link
//   { id, label, href, groups }                 a wing: the label is a link to the
//                                               wing's hub, and a "More" button
//                                               opens the wing's pages in short
//                                               labelled groups
//   { id, label, href, children }               a flat dropdown (nothing uses
//                                               this today; kept so a small
//                                               section does not need groups)
// Every page of a wing is listed in its groups, and the same pages are drawn
// on the wing map (assets/data/wing-map.json). tools/nav-check.mjs fails if the
// two lists disagree or if a page has no way in.

// No "Home" entry: the brand logo on the left of the header already links
// to /index.html (see site-header.js's brandHref).
export const NAV_ITEMS = [
  {
    id: "space-lab",
    label: "Space Lab",
    href: "/space-lab/index.html",
    groups: [
      {
        label: "Read about it",
        items: [
          { label: "Rockets", href: "/space-lab/rockets.html" },
          { label: "Satellites", href: "/space-lab/satellites.html" },
          { label: "CubeSats", href: "/space-lab/cubesats.html" },
          { label: "Spacecraft", href: "/space-lab/spacecraft.html" },
          { label: "Space Stations", href: "/space-lab/space-stations.html" },
          { label: "Planetary Missions", href: "/space-lab/planetary-missions.html" },
          { label: "How rockets work", href: "/space-lab/how-rockets-work.html" },
          { label: "Where does space begin?", href: "/space-lab/where-space-begins.html" },
          { label: "Apollo 11 in plain words", href: "/space-lab/apollo-11-story.html" },
          { label: "Space words", href: "/space-lab/words.html" },
        ],
      },
      {
        label: "Try it yourself",
        items: [
          { label: "Hit the window to Mars", href: "/space-lab/mars-window.html" },
          { label: "The Solar System to scale", href: "/space-lab/solar-system-scale.html" },
          { label: "Find a planet", href: "/space-lab/find-a-planet.html" },
          { label: "Bring it home", href: "/space-lab/reentry.html" },
          { label: "A day on the ISS", href: "/space-lab/iss-day.html" },
          { label: "See the space station", href: "/space-lab/spot-the-station.html" },
          { label: "Park a telescope at L2", href: "/space-lab/webb-l2.html" },
        ],
      },
    ],
  },
  {
    id: "flight-lab",
    label: "Flight Lab",
    href: "/flight-lab/index.html",
    groups: [
      {
        label: "Read about it",
        items: [
          { label: "How a plane stays up", href: "/flight-lab/how-planes-fly.html" },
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
        label: "Look around in 3D",
        items: [
          { label: "Airliner, in 3D", href: "/flight-lab/interactive-aircraft.html" },
          { label: "Freighter, in 3D", href: "/flight-lab/interactive-cargo-aircraft.html" },
          { label: "Helicopter, in 3D", href: "/flight-lab/interactive-helicopter.html" },
          { label: "Fighter, in 3D", href: "/flight-lab/interactive-fighter-aircraft.html" },
        ],
      },
      {
        label: "Play a mission",
        items: [
          { label: "Loading & Balance", href: "/flight-lab/loading-and-balance.html" },
          { label: "You have one runway", href: "/flight-lab/runway.html" },
          { label: "Cargo mission", href: "/flight-lab/cargo-mission.html" },
          { label: "Departure window", href: "/flight-lab/departure-window.html" },
        ],
      },
    ],
  },
  // Every top-bar word is a real link to a page. A wing also has a labelled
  // "More" button beside its name that opens the list of its pages, so nobody
  // has to find a drop-down before they can reach the section.
  { id: "vehicles", label: "Vehicles", href: "/vehicles/index.html" },
  // The Playground URL is unchanged; only the label says what the page is.
  { id: "playground", label: "Simulators", href: "/playground/index.html" },
  // Timeline went back onto the bar on 1 Dec 2026: a visitor who cannot find
  // it from the top of the page has no other plain way to it.
  { id: "timeline", label: "Timeline", href: "/timeline/index.html" },
  { id: "blog", label: "Blog", href: "/blog/index.html" },
  { id: "about", label: "About", href: "/about/index.html" },
  // Engineering Lab is not on the bar; it is linked from the footer and from
  // the homepage "Start here" cards.
];
