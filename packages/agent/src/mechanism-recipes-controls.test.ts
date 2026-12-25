import { testRecipes } from "./testing/recipes.js"

testRecipes("mechanisms", [
  { page: "mechanism-brake", arrows: ["Inner squeeze", "Outer squeeze", "Fluid in"] },
  { page: "mechanism-door-lock", arrows: ["Plug turn"] },
  { page: "mechanism-escapement", arrows: ["Wheel steps", "Pendulum swings"] },
  { page: "mechanism-steering", arrows: ["Wheel turns", "Rack slides"] },
  { page: "mechanism-scissor-jack", arrows: ["Screw turns", "Saddle lifts"] },
])
