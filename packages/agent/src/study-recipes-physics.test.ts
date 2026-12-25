import { expect } from "vitest"

import { partOf, testRecipes } from "./testing/recipes.js"

testRecipes("study", [
  { page: "study-motor", arrows: ["Current in", "Current out"] },
  { page: "study-transformer", across: ["Primary winding", "Secondary winding"] },
  { page: "study-optics" },
  {
    page: "study-lens",
    least: 4,
    arrows: ["Object", "Image", "Parallel ray", "Central ray", "Focal ray"],
    also: {
      "places the image where the thin lens equation puts it": (drawing) => {
        expect(partOf(drawing, "Image").shape.points![0]![0]).toBeCloseTo(50, 6)
      },
    },
  },
  { page: "study-circuit", least: 4, arrows: ["Current out", "Current through switch", "Current back"] },
  {
    page: "study-sound",
    least: 4,
    arrows: ["Wave travels", "Particles vibrate"],
    across: ["Cone pushes", "The wave carries"],
  },
  { page: "study-atom", least: 4, arrows: ["Outer electron leaves"] },
  { page: "study-salt", least: 4 },
])
