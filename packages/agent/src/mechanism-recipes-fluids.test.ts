import { testRecipes } from "./testing/recipes.js"

testRecipes("mechanisms", [
  { page: "mechanism-piston-engine" },
  { page: "mechanism-centrifugal-pump", arrows: ["Water in", "Water out"] },
  { page: "mechanism-turbofan" },
  { page: "mechanism-refrigerator", arrows: ["Heat out", "Heat in", "Flow up", "Flow down", "Flow back"] },
  { page: "mechanism-piston-pump", arrows: ["Water drawn in", "Crank turns"] },
])
