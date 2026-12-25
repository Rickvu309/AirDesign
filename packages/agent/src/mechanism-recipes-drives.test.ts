import { testRecipes } from "./testing/recipes.js"

testRecipes("mechanisms", [
  { page: "mechanism-differential", arrows: ["Inner wheel speed", "Outer wheel speed"] },
  { page: "mechanism-gearbox", arrows: ["Power path"] },
  { page: "mechanism-bearing", arrows: ["Shaft turn"] },
  { page: "mechanism-cam", arrows: ["Camshaft turns"] },
  {
    page: "mechanism-universal-joint",
    arrows: ["Input spin", "Output spin"],
    across: ["Input turns", "Output speeds"],
  },
])
