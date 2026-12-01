// Every simulator the site plans to have, keyed by id. <simulation-container>
// looks itself up here and lazy-imports `module` only when status is "live".
// Adding a simulator later = one new module file + one entry here + a
// <simulation-container type="..."> tag wherever it should appear.
//
// `page`, when present, is a dedicated URL for this simulator — used by the
// Playground catalogue to link straight to it. Most entries also have a
// `module` and are embeddable anywhere via <simulation-container>; a few
// (like aircraft-explorer) are full standalone pages with no mount()
// module of their own, so they carry only `page`.
//
// `alsoIn`, when present, lists the lab rooms that embed this simulator (each
// one really contains a <simulation-container> for it; tools/nav-check.mjs
// checks that). The Playground page prints it on the card so a visitor who
// found the simulator here knows the room it also lives in.
export const SIMULATOR_REGISTRY = {
  "cubesat-exploded-view": {
    title: "CubeSat Exploded View",
    description: "Pull a 1U CubeSat apart layer by layer and see what's inside.",
    module: "/assets/js/simulators/cubesat-exploded-view.js",
    page: "/playground/cubesat-exploded-view.html",
    status: "live",
    category: "space",
    alsoIn: [{ label: "CubeSats", page: "/space-lab/cubesats.html" }],
  },
  "cubesat-builder": {
    title: "Build a CubeSat",
    description: "Choose a mission, pick components, and see what fits inside the unit budget.",
    module: "/assets/js/simulators/cubesat-builder.js",
    page: "/playground/cubesat-builder.html",
    status: "live",
    category: "space",
    alsoIn: [{ label: "CubeSats", page: "/space-lab/cubesats.html" }],
  },
  "cubesat-mission-planner": {
    title: "CubeSat Mission Planner",
    description: "Plan an orbit, a payload, and a ground station schedule for a small mission.",
    module: "/assets/js/simulators/cubesat-mission-planner.js",
    page: "/playground/cubesat-mission-planner.html",
    status: "live",
    category: "space",
    alsoIn: [{ label: "CubeSats", page: "/space-lab/cubesats.html" }],
  },
  "power-budget-simulator": {
    title: "Power Budget Simulator",
    description: "Balance solar panel area, battery capacity, and payload draw over an orbit.",
    module: "/assets/js/simulators/power-budget-simulator.js",
    page: "/playground/power-budget-simulator.html",
    status: "live",
    category: "engineering",
    alsoIn: [{ label: "CubeSats", page: "/space-lab/cubesats.html" }],
  },
  "communications-simulator": {
    title: "Communications Simulator",
    description: "See how link budget, ground stations, and data rate trade off against each other.",
    module: "/assets/js/simulators/communications-simulator.js",
    page: "/playground/communications-simulator.html",
    status: "live",
    category: "engineering",
    alsoIn: [{ label: "CubeSats", page: "/space-lab/cubesats.html" }],
  },
  "orbit-simulator": {
    title: "Satellite Orbit Simulator",
    description: "Adjust altitude, out to geostationary, and inclination, and watch the orbit and its period change.",
    module: "/assets/js/simulators/orbit-simulator.js",
    page: "/playground/orbit-simulator.html",
    status: "live",
    category: "space",
    alsoIn: [{ label: "CubeSats", page: "/space-lab/cubesats.html" }],
  },
  "aircraft-explorer": {
    title: "Interactive Aircraft Explorer",
    description: "A real 3D model you can rotate and zoom freely — drag to explore a commercial airliner from any angle.",
    page: "/flight-lab/interactive-aircraft.html",
    status: "live",
    category: "flight",
  },
  "helicopter-explorer": {
    title: "Interactive Helicopter Explorer",
    description: "A real 3D helicopter model you can rotate and zoom freely — click through the rotor, swashplate, tail rotor, and more.",
    page: "/flight-lab/interactive-helicopter.html",
    status: "live",
    category: "flight",
  },
  "cargo-explorer": {
    title: "Interactive Cargo Aircraft Explorer",
    description: "A four-engine turboprop freighter you can rotate and take apart — high wing, propellers, rear ramp, and why cargo aircraft look the way they do.",
    page: "/flight-lab/interactive-cargo-aircraft.html",
    status: "live",
    category: "flight",
  },
  "fighter-explorer": {
    title: "Interactive Fighter Aircraft Explorer",
    description: "A real 3D Su-35 you can rotate and zoom freely — click through the intakes, engines, thrust-vectoring nozzles, and control surfaces.",
    page: "/flight-lab/interactive-fighter-aircraft.html",
    status: "live",
    category: "flight",
  },
  "flight-dynamics-simulator": {
    title: "V-n Diagram",
    description:
      "The FAR-23 load-factor envelope, plotted live against wing loading and CLmax. Try the HF-24 Marut preset — a real fighter's numbers, corner speed included.",
    page: "/flight-lab/flight-dynamics.html",
    status: "live",
    category: "flight",
  },
  "rocket-builder": {
    title: "Launch Bench",
    description:
      "Build a two-stage vehicle from real engines and fly it. RK4 ascent through the standard atmosphere, staging, and an orbit computed from the state vector at cutoff.",
    page: "/space-lab/rockets.html",
    status: "live",
    category: "space",
  },
  "wind-tunnel": {
    title: "Wind Tunnel",
    description:
      "A NACA section in a working section you control. Take the angle of attack past the stall and watch the flow separate and the lift collapse.",
    page: "/flight-lab/aerodynamics.html",
    status: "live",
    category: "flight",
  },
  "orbit-field": {
    title: "Orbits, to Scale",
    description:
      "Every orbit drawn at true scale with satellites moving at their real relative rates. Set an altitude and watch speed and period follow.",
    page: "/space-lab/index.html",
    status: "live",
    category: "space",
  },
  "ground-track": {
    title: "Ground Track",
    description:
      "Set an altitude and an inclination and watch where the satellite actually passes overhead — the westward march, the coverage band, and why sun-synchronous orbits fly backwards.",
    page: "/space-lab/satellites.html",
    status: "live",
    category: "space",
  },
  "atmosphere-column": {
    title: "Standard Atmosphere",
    description:
      "Scrub altitude through the ISA and watch temperature, pressure and density come apart — then see indicated airspeed stop matching true airspeed.",
    page: "/flight-lab/atmosphere-and-altitude.html",
    status: "live",
    category: "flight",
  },
  "flight-envelope": {
    title: "Flight Envelope",
    description:
      "Altitude against Mach, with both edges computed from the standard atmosphere. Find the coffin corner where the two limits meet.",
    page: "/flight-lab/index.html",
    status: "live",
    category: "flight",
  },
  "interactive-rocket": {
    title: "Interactive Rocket",
    description: "Explore a launch vehicle stage by stage, from engines to payload fairing.",
    module: "/assets/js/simulators/interactive-rocket.js",
    page: "/playground/interactive-rocket.html",
    status: "live",
    category: "space",
  },
  "docking-simulator": {
    title: "Docking Simulator",
    description: "Line up, close in, and dock two spacecraft together.",
    module: "/assets/js/simulators/docking-simulator.js",
    page: "/playground/docking-simulator.html",
    status: "live",
    category: "space",
    alsoIn: [{ label: "Space Stations", page: "/space-lab/space-stations.html" }],
  },
};
