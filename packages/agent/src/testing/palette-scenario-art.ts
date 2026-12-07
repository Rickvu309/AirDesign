import * as doom from "@airdesign/doom"

import { diagramRow, looksOf, type Scenario } from "./suite-architecture.js"

const colours = [
  { name: "Forest", hex: "#1E4D2B", role: "Primary", use: "Titles, headers and the logo" },
  { name: "Moss", hex: "#6A8F3C", role: "Secondary", use: "Second chart series" },
  { name: "Saffron", hex: "#F2A900", role: "Accent", use: "One callout per slide" },
  { name: "Charcoal", hex: "#2F3437", role: "Text", use: "Body copy and labels" },
  { name: "Linen", hex: "#F4F1EA", role: "Background", use: "Panels and table bands" },
]

const insert = (slide: string, props: Readonly<Record<string, unknown>>) =>
  `insert({ kind: "block", block: "palette", parent: "${slide}", ...${JSON.stringify(props)} })`

const named = (end: doom.Doom, name: string) => looksOf(end).some(({ node }) => doom.propOf(node, "name") === name)

const palette: Scenario = {
  id: "palette-cooperative-brand",
  prompt:
    "Put our refreshed brand colours on a slide so the design team applies them the same way: Forest #1E4D2B is primary (titles, headers and the logo), Moss #6A8F3C secondary (second chart series), Saffron #F2A900 the accent (one callout per slide), Charcoal #2F3437 for text, and Linen #F4F1EA for backgrounds and panels.",
  theme: "consulting",
  script: (slide) => insert(slide, { colours }),
  landed: (end) => colours.every(({ name }) => named(end, `Colour: ${name} swatch`)),
  wrong: (slide) => insert(slide, { colours: colours.map(({ name, role }) => ({ name, hex: name, role })) }),
  reason: "tool",
}

export const paletteRow = diagramRow(palette)
