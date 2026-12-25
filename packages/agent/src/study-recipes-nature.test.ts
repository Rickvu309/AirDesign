import { expect } from "vitest"

import { sideOf, testRecipes } from "./testing/recipes.js"

testRecipes("study", [
  { page: "study-animal-cell" },
  { page: "study-plant-cell", least: 4 },
  { page: "study-flower", arrows: ["Pollen path"], across: ["Anther produces", "Stigma receives"] },
  {
    page: "study-leaf",
    least: 4,
    arrows: ["Sunlight", "Carbon dioxide in", "Oxygen and water out"],
    also: {
      "is labelled as judged: vein and cuticle on the left, the stoma and gases on the right": (drawing) => {
        const sides = ["Waxy cuticle", "Vein", "Lower epidermis", "CO2 in"].map((label) => sideOf(drawing, label))
        expect(sides).toEqual(["left", "left", "right", "right"])
      },
    },
  },
  {
    page: "study-chloroplast",
    least: 4,
    arrows: ["Calvin cycle", "Sunlight", "ATP and NADPH", "Carbon dioxide in", "Sugar to starch"],
  },
  {
    page: "study-dna",
    least: 4,
    arrows: ["Strand 1 direction", "Strand 2 direction"],
    also: {
      "pairs every base with its partner": ({ props }) => {
        const count = (base: string) => props.parts.filter(({ material }) => material === base).length
        const [adenine, thymine, guanine, cytosine] = ["adenine", "thymine", "guanine", "cytosine"].map(count)
        expect(adenine! + thymine! + guanine! + cytosine!).toBe(36)
        expect(adenine).toBe(thymine)
        expect(guanine).toBe(cytosine)
      },
    },
  },
  { page: "study-volcano", arrows: ["Rising magma", "Eruption 0", "Eruption 1", "Eruption 2"] },
  { page: "study-strata" },
  {
    page: "study-subduction",
    least: 4,
    arrows: ["Plate motion", "Continent motion", "Slab sinks", "Magma rises"],
    across: ["Dense oceanic crust", "Lighter continental crust"],
  },
  { page: "study-earth-layers", least: 4, arrows: ["Convection"] },
  {
    page: "study-water-cycle",
    least: 4,
    arrows: [
      "Evaporation",
      "Condensation",
      "Precipitation",
      "Surface runoff",
      "Infiltration",
      "Groundwater flow",
      "Transpiration",
    ],
    across: ["Evaporation", "Precipitation"],
  },
  { page: "study-meander", least: 4, arrows: ["Fastest flow", "Cut through"] },
])
