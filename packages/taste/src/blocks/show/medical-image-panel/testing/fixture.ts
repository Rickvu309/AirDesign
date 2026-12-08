import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const medicalImagePanel = {
  sample: {
    size: "Scale shown for b.",
    views: [
      {
        picture: samplePictures["orbital-oblique.png"],
        clearance: "cleared",
        plane: "Left oblique",
        modality: "Computed tomography",
        sequence: "Three-dimensional bone rendering",
        side: "L",
        arrow: "0.487, 0.494, 0.387, 0.494\n0.838, 0.21, 0.838, 0.382",
        mark: "the red landmarks",
      },
      {
        picture: samplePictures["orbital-axial.png"],
        clearance: "cleared",
        plane: "Axial",
        modality: "Computed tomography",
        sequence: "1 mm slice thickness, bone window",
        side: "R",
        arrow: "0.688, 0.052, 0.688, 0.219\n0.047, 0.812, 0.147, 0.812\n0.953, 0.864, 0.853, 0.864",
        mark: "the red landmarks",
        pixelSpacing: "0.21819580061056604",
        sourceWidth: "830",
        barLength: "30",
      },
    ],
  },
  parts: ["picture-mask", "marker-number", "caption", "callout"],
} satisfies Fixture
