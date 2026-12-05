import type { ModelExplorerConfig } from "../types";

// NASA 3D Resources model, shown as a plain turn-and-look viewer: no
// hotspots on purpose, so this page adds no claims beyond the vehicle
// dashboard above it. Camera numbers come from the scene bounding box of the
// compressed GLB (the model is not at a round scale), placed at about three
// times its half-diagonal so it fills a square phone canvas without clipping.
export const nasaSaturnV: ModelExplorerConfig = {
  modelUrl: "/models/nasa-saturn-v.glb",
  title: "Saturn V",
  credit: {
    text: "NASA 3D Resources: Saturn V. Free and without copyright.",
    modelUrl: "https://github.com/nasa/NASA-3D-Resources/tree/master/3D%20Models/Saturn%20V",
    modelUrlLabel: "NASA 3D Resources, Saturn V",
    author: "NASA",
    licenseLabel: "Public domain (NASA 3D Resources: free and without copyright)",
    licenseUrl: "https://github.com/nasa/NASA-3D-Resources",
  },
  cameraDefault: {
    position: [14.4, 8.7, 18.1],
    target: [0, 6.4, 0.7],
  },
  controlsLimits: { minDistance: 6, maxDistance: 80 },
  guidedTourDwellMs: 8000,
  cameraFar: 1000,
  // Plain suspended object, no sky or clouds: the models are of craft that
  // fly above the weather, and the page behind it is already dark.
  showEnvironment: false,
  hotspots: [],
};

export default nasaSaturnV;
