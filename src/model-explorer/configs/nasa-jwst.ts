import type { ModelExplorerConfig } from "../types";

// NASA 3D Resources model, shown as a plain turn-and-look viewer: no
// hotspots on purpose, so this page adds no claims beyond the vehicle
// dashboard above it. Camera numbers come from the scene bounding box of the
// compressed GLB (the model is not at a round scale), placed at about three
// times its half-diagonal so it fills a square phone canvas without clipping.
export const nasaJwst: ModelExplorerConfig = {
  modelUrl: "/models/nasa-jwst.glb",
  title: "James Webb Space Telescope",
  credit: {
    text: "NASA 3D Resources: James Webb Space Telescope. Free and without copyright.",
    modelUrl: "https://github.com/nasa/NASA-3D-Resources/tree/master/3D%20Models/James%20Webb%20Space%20Telescope%20%28B%29",
    modelUrlLabel: "NASA 3D Resources, James Webb Space Telescope (B)",
    author: "NASA",
    licenseLabel: "Public domain (NASA 3D Resources: free and without copyright)",
    licenseUrl: "https://github.com/nasa/NASA-3D-Resources",
  },
  cameraDefault: {
    position: [21, 16.1, 22.4],
    target: [0, 2.5, 0],
  },
  controlsLimits: { minDistance: 8, maxDistance: 120 },
  guidedTourDwellMs: 8000,
  cameraFar: 1000,
  // Plain suspended object, no sky or clouds: the models are of craft that
  // fly above the weather, and the page behind it is already dark.
  showEnvironment: false,
  hotspots: [],
};

export default nasaJwst;
