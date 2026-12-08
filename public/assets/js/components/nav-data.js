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
      // Each wing has two reading groups, then "Play and try" (Flight Lab then
      // adds "3D models"). The reading groups are named for their topic, and
      // differ between the wings, because eight links was the most one list could
      // hold before it stopped being easy to scan. The wing pages
      // (assets/data/wing-map.json) use the same names in the same order, and
      // tools/nav-check.mjs fails if they drift apart or if a group goes past 8
      // links. Reading groups are mostly for reading (Rockets, in the second
      // one, has a launch to fly); "Play and try" has controls. Each group is ordered from simplest to hardest. Vehicles is
      // on the top bar, not here.
      {
        label: "Earth, sky and Moon",
        items: [
          { label: "Space words", href: "/space-lab/words.html" },
          { label: "Where does space begin?", href: "/space-lab/where-space-begins.html" },
          { label: "What is a shooting star?", href: "/space-lab/shooting-stars.html" },
          { label: "What are the northern lights?", href: "/space-lab/northern-lights.html" },
          { label: "Why do astronauts float?", href: "/space-lab/why-astronauts-float.html" },
          { label: "Why does the Moon change shape?", href: "/space-lab/moon-phases.html" },
          { label: "Why is the sky blue, and space black?", href: "/space-lab/sky-colour.html" },
          { label: "Why do we have seasons?", href: "/space-lab/seasons.html" },
        ],
      },
      {
        label: "Rockets and spacecraft",
        items: [
          { label: "How rockets work", href: "/space-lab/how-rockets-work.html" },
          { label: "Apollo 11 in plain words", href: "/space-lab/apollo-11-story.html" },
          { label: "Spacecraft", href: "/space-lab/spacecraft.html" },
          { label: "Space Stations", href: "/space-lab/space-stations.html" },
          { label: "See the space station", href: "/space-lab/spot-the-station.html" },
          { label: "What do astronauts eat?", href: "/space-lab/space-food.html" },
          { label: "Planetary Missions", href: "/space-lab/planetary-missions.html" },
          { label: "Rockets", href: "/space-lab/rockets.html" },
        ],
      },
      {
        label: "Play and try",
        items: [
          { label: "The Solar System to scale", href: "/space-lab/solar-system-scale.html" },
          { label: "Hit the window to Mars", href: "/space-lab/mars-window.html" },
          { label: "A day on the ISS", href: "/space-lab/iss-day.html" },
          { label: "Bring it home", href: "/space-lab/reentry.html" },
          { label: "Find a planet", href: "/space-lab/find-a-planet.html" },
          { label: "Park a telescope at L2", href: "/space-lab/webb-l2.html" },
          { label: "Satellites", href: "/space-lab/satellites.html" },
          { label: "CubeSats", href: "/space-lab/cubesats.html" },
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
        label: "Flying in plain words",
        items: [
          { label: "How a plane stays up", href: "/flight-lab/how-planes-fly.html" },
          { label: "Why do planes take off into the wind?", href: "/flight-lab/into-the-wind.html" },
          { label: "Why do planes leave white trails?", href: "/flight-lab/white-trails.html" },
          { label: "Why do your ears pop on a plane?", href: "/flight-lab/ears-pop.html" },
          { label: "Why do planes get bumpy?", href: "/flight-lab/turbulence.html" },
          { label: "What is a plane's black box?", href: "/flight-lab/black-box.html" },
          { label: "How can a plane land in fog?", href: "/flight-lab/landing-in-fog.html" },
          { label: "How do pilots find their way?", href: "/flight-lab/find-the-way.html" },
        ],
      },
      {
        label: "Kinds of aircraft",
        items: [
          { label: "Commercial Aircraft", href: "/flight-lab/commercial-aircraft.html" },
          { label: "Private Aviation", href: "/flight-lab/private-aviation.html" },
          { label: "Military Aircraft", href: "/flight-lab/military-aircraft.html" },
          { label: "What Makes a Fighter Different", href: "/flight-lab/fighter-aircraft.html" },
          { label: "Helicopter Aerodynamics", href: "/flight-lab/helicopter-aerodynamics.html" },
          { label: "Aircraft Systems", href: "/flight-lab/aircraft-systems.html" },
        ],
      },
      {
        label: "Play and try",
        items: [
          { label: "Aerodynamics", href: "/flight-lab/aerodynamics.html" },
          { label: "Atmosphere & Altitude", href: "/flight-lab/atmosphere-and-altitude.html" },
          { label: "Flight Dynamics", href: "/flight-lab/flight-dynamics.html" },
          { label: "Loading & Balance", href: "/flight-lab/loading-and-balance.html" },
          { label: "You have one runway", href: "/flight-lab/runway.html" },
          { label: "Cargo mission", href: "/flight-lab/cargo-mission.html" },
          { label: "Departure window", href: "/flight-lab/departure-window.html" },
        ],
      },
      {
        label: "3D models",
        items: [
          { label: "Airliner, in 3D", href: "/flight-lab/interactive-aircraft.html" },
          { label: "Freighter, in 3D", href: "/flight-lab/interactive-cargo-aircraft.html" },
          { label: "Helicopter, in 3D", href: "/flight-lab/interactive-helicopter.html" },
          { label: "Fighter, in 3D", href: "/flight-lab/interactive-fighter-aircraft.html" },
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
