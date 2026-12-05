import type { ModelExplorerConfig } from "../types";

// NASA 3D Resources model, shown as a plain turn-and-look viewer: no
// hotspots on purpose, so this page adds no claims beyond the vehicle
// dashboard above it. Camera numbers come from the scene bounding box of the
// compressed GLB (the model is not at a round scale), placed at about three
// times its half-diagonal so it fills a square phone canvas without clipping.
export const nasaSpaceShuttle: ModelExplorerConfig = {
  modelUrl: "/models/nasa-space-shuttle.glb",
  title: "Space Shuttle",
  credit: {
    text: "NASA 3D Resources: Space Shuttle. Free and without copyright.",
    modelUrl: "https://github.com/nasa/NASA-3D-Resources/tree/master/3D%20Models/Space%20Shuttle%20%28A%29",
    modelUrlLabel: "NASA 3D Resources, Space Shuttle (A)",
    author: "NASA",
    licenseLabel: "Public domain (NASA 3D Resources: free and without copyright)",
    licenseUrl: "https://github.com/nasa/NASA-3D-Resources",
  },
  cameraDefault: {
    position: [28.5, 17.1, 52.6],
    target: [0, 0.4, 7.9],
  },
  controlsLimits: { minDistance: 10, maxDistance: 200 },
  guidedTourDwellMs: 8000,
  cameraFar: 2000,
  // Plain suspended object, no sky or clouds: the models are of craft that
  // fly above the weather, and the page behind it is already dark.
  showEnvironment: false,
  hotspots: [],
};

export default nasaSpaceShuttle;
