import { expect, it } from "vitest"

import { findScored } from "./catalog/find.js"

const pages: readonly (readonly [string, readonly string[]])[] = [
  [
    "archetype-layers",
    [
      "cross section of a woody stem and its annual rings",
      "muscular artery wall with tunica media",
      "osteon with concentric lamellae",
      "onion bulb scales in cross section",
      "layers of the retina",
      "cambium between the wood and the cork",
      "earlywood and latewood in a growth ring",
      "Haversian canal in compact bone",
      "tunica adventitia of an artery",
      "stacked layers of a gut wall",
    ],
  ],
  [
    "archetype-branching",
    [
      "salivary gland lobule with ducts and acini",
      "acinus at the end of an intercalated duct",
      "striated duct branching from an excretory duct",
      "arteriole branching into capillaries",
      "young shoot ending in buds",
      "tapering tubes that end in sacs",
      "compound acinar gland lobule",
      "branching ducts that get narrower",
      "secretory acinus on a thin duct",
      "a shoot that branches into twigs and buds",
    ],
  ],
  [
    "archetype-organelle",
    [
      "Golgi stack of cisternae and vesicles",
      "rough endoplasmic reticulum with ribosomes",
      "a cisterna in a Golgi stack",
      "nucleus with a nucleolus and pores",
      "membrane compartment with folded inner membranes",
      "secretory vesicles leaving a Golgi cisterna",
      "chromatin inside a nucleus",
      "ribosomes on endoplasmic reticulum",
      "transport vesicles arriving at a cisterna",
      "one organelle compartment inside a membrane",
    ],
  ],
]

function top(query: string) {
  return findScored(query, "guide")
    .slice(0, 3)
    .map(({ unit }) => unit.name)
}

it.each(pages.flatMap(([name, queries]) => queries.map((query) => [name, query] as const)))(
  "sends %j to %s within three guide hits",
  (name, query) => {
    expect(top(query), query).toContain(name)
  },
)
