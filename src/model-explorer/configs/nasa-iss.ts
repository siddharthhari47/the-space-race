import type { ModelExplorerConfig } from "../types";

// NASA 3D Resources model, shown as a plain turn-and-look viewer: no
// hotspots on purpose, so this page adds no claims beyond the vehicle
// dashboard above it. Camera numbers come from the scene bounding box of the
// compressed GLB (the model is not at a round scale), placed at about three
// times its half-diagonal so it fills a square phone canvas without clipping.
export const nasaIss: ModelExplorerConfig = {
  modelUrl: "/models/nasa-iss.glb",
  title: "International Space Station",
  credit: {
    text: "NASA 3D Resources: International Space Station. Free and without copyright.",
    modelUrl: "https://github.com/nasa/NASA-3D-Resources/tree/master/3D%20Models/International%20Space%20Station%20%28ISS%29%20%28B%29",
    modelUrlLabel: "NASA 3D Resources, International Space Station (ISS) (B)",
    author: "NASA",
    licenseLabel: "Public domain (NASA 3D Resources: free and without copyright)",
    licenseUrl: "https://github.com/nasa/NASA-3D-Resources",
  },
  cameraDefault: {
    position: [63.5, 54, 67.5],
    target: [-4, 18, 0],
  },
  controlsLimits: { minDistance: 20, maxDistance: 300 },
  guidedTourDwellMs: 8000,
  cameraFar: 2000,
  // Plain suspended object, no sky or clouds: the models are of craft that
  // fly above the weather, and the page behind it is already dark.
  showEnvironment: false,
  hotspots: [],
};

export default nasaIss;
