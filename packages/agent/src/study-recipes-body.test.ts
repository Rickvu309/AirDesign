import { testRecipes } from "./testing/recipes.js"

testRecipes("study", [
  { page: "study-heart", arrows: ["Oxygen-poor blood", "Oxygen-rich blood"] },
  { page: "study-brain", across: ["Frontal lobe", "Occipital lobe"] },
  {
    page: "study-eye",
    arrows: ["Light ray -14", "Light ray 0", "Light ray 14"],
    across: ["Light enters", "Optic nerve"],
  },
  { page: "study-hip" },
  {
    page: "study-neuron",
    least: 4,
    arrows: ["Impulse", "Neurotransmitter"],
    across: ["Dendrites", "Terminal releases"],
  },
  {
    page: "study-nephron",
    least: 4,
    arrows: [
      "Filtrate path",
      "Down the loop",
      "Up the loop",
      "Urine out",
      "Water reabsorbed",
      "Water out low",
      "Salt pumped out",
    ],
    across: ["Glomerulus", "Collecting duct"],
  },
  {
    page: "study-digestion",
    least: 4,
    arrows: ["Swallowing", "Up the colon", "Across the colon", "Down the colon", "Out"],
    across: ["Liver", "Stomach"],
  },
  {
    page: "study-sarcomere",
    least: 4,
    arrows: [
      "A band relaxed",
      "A band contracted",
      "I band relaxed -1",
      "I band relaxed 1",
      "H zone relaxed",
      "Pull -1",
      "Pull 1",
    ],
  },
])
