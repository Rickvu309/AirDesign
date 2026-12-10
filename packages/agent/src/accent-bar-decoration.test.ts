import { describe, expect, it } from "vitest"

import { barsOn, F, filled, gradient, L, R, T, title, two } from "./testing/bar-cases.js"

const decoration: Record<string, readonly [string, readonly string[]]> = {
  "a coloured left bar on a filled callout": [
    "card",
    [
      F("Callout", "s", 160, 300, 900, 160, filled),
      R("Callout", "Bar", 0, 0, 4, 160),
      T("Callout", "Words", two, 32, 24, 800, 110),
    ],
  ],
  "a coloured left bar on a one-line callout": [
    "card",
    [
      F("Callout", "s", 160, 300, 900, 100, filled),
      R("Callout", "Bar", 0, 0, 4, 100),
      T("Callout", "Words", "Revenue grew 12%", 32, 24, 800, 50),
    ],
  ],
  "a full-width strip across the slide's top, title 80 px under it": ["slide", [R("s", "Bar", 0, 0, 1920, 8), title()]],
  "a full-width strip across the slide's top, title 40 px under it": [
    "slide",
    [R("s", "Bar", 0, 0, 1920, 8), title(40)],
  ],
  "a strip across the slide's top over a section kicker": [
    "slide",
    [R("s", "Bar", 0, 0, 1920, 8), T("s", "Kicker", "Section 2", 160, 20, 400, 40)],
  ],
  "a strip down the slide's left edge": ["slide", [R("s", "Bar", 0, 0, 8, 1080), title()]],
  "a gradient strip across the slide's top": ["slide", [R("s", "Bar", 0, 0, 1920, 8, gradient), title()]],
  "a line across the slide's top": ["slide", [L("s", "Bar", [0, 4], [1920, 4], 8), title()]],
  "a thin frame across the slide's top": ["slide", [F("Bar", "s", 0, 0, 1920, 8, `, fill: "accent1"`), title()]],
  "a strip across the top of a frame that fills the slide": [
    "slide",
    [
      F("Page", "s", 0, 0, 1920, 1080),
      R("Page", "Bar", 0, 0, 1920, 6),
      T("Page", "Title", "Revenue grew 12%", 160, 80, 1600, 90, `, textStyle: "title"`),
    ],
  ],
  "a short dash above a title": ["title", [R("s", "Bar", 160, 80, 80, 6), title(100)]],
  "a short dash 24 px above a title": ["title", [R("s", "Bar", 160, 60, 80, 6), title(90)]],
  "a short dash above a big figure": [
    "figure",
    [R("s", "Bar", 160, 280, 64, 6), T("s", "Figure", "$12m", 160, 300, 400, 110, `, textStyle: "bigNumber"`)],
  ],
  "a left bar beside a title": ["title", [R("s", "Bar", 140, 80, 6, 90), title()]],
  "a bar turned 90 degrees on a card's left": [
    "card",
    [
      F("Callout", "s", 160, 300, 900, 160, filled),
      R("Callout", "Bar", -78, 78, 160, 4, `"accent1"`, ", rotation: 90"),
      T("Callout", "Words", two, 32, 24, 800, 110),
    ],
  ],
  "a gradient bar on a card's top": [
    "card",
    [
      F("Card", "s", 160, 300, 600, 240, filled),
      R("Card", "Bar", 0, 0, 600, 4, gradient),
      T("Card", "Words", "Revenue grew 12%", 24, 32, 500, 60),
    ],
  ],
  "a gradient bar on a card's left": [
    "card",
    [
      F("Card", "s", 160, 300, 600, 240, filled),
      R("Card", "Bar", 0, 0, 6, 240, gradient),
      T("Card", "Words", "Revenue grew 12%", 24, 32, 500, 60),
    ],
  ],
  "a thin frame down a card's left": [
    "card",
    [
      F("Callout", "s", 160, 300, 900, 160, filled),
      F("Bar", "Callout", 0, 0, 4, 160, `, fill: "accent1"`),
      T("Callout", "Words", two, 32, 24, 800, 110),
    ],
  ],
  "a 13 px bar down a card's left": [
    "card",
    [
      F("Callout", "s", 160, 300, 900, 160, filled),
      R("Callout", "Bar", 0, 0, 13, 160),
      T("Callout", "Words", two, 32, 24, 800, 110),
    ],
  ],
  "a line down a card's left": [
    "card",
    [
      F("Callout", "s", 160, 300, 900, 160, filled),
      L("Callout", "Bar", [2, 0], [2, 160], 4),
      T("Callout", "Words", two, 32, 24, 800, 110),
    ],
  ],
  "a line across a card's top": [
    "card",
    [
      F("Card", "s", 160, 300, 600, 240, filled),
      L("Card", "Bar", [0, 2], [600, 2], 4),
      T("Card", "Words", "Revenue grew 12%", 24, 32, 500, 60),
    ],
  ],
  "a top bar on each of three cards": [
    "card",
    [0, 1, 2].flatMap((i) => [
      F(`Card${i}`, "s", 160 + i * 540, 300, 500, 240, filled),
      R(`Card${i}`, "Bar", 0, 0, 500, 4),
      T(`Card${i}`, "Words", "Revenue grew 12%", 24, 32, 400, 60),
    ]),
  ],
  "a top bar on an outlined card": [
    "card",
    [
      F("Card", "s", 160, 300, 600, 240, `, stroke: "text2", strokeWidth: 1`),
      R("Card", "Bar", 0, 0, 600, 6),
      T("Card", "Words", "Revenue grew 12%", 24, 32, 500, 60),
    ],
  ],
  "a left bar in a row-layout callout": [
    "card",
    [
      F("Callout", "s", 160, 300, 900, 160, `, fill: "background2", layout: "row", gap: 24`),
      R("Callout", "Bar", 0, 0, 4, 160),
      T("Callout", "Words", two, 0, 0, 800, 110),
    ],
  ],
  "top bars on two cards of different widths": [
    "card",
    [
      F("Wide", "s", 160, 300, 900, 240, filled),
      R("Wide", "Bar", 0, 0, 900, 4),
      T("Wide", "Words", "Revenue grew 12%", 24, 32, 500, 60),
      F("Narrow", "s", 1100, 300, 600, 240, filled),
      R("Narrow", "Bar", 0, 0, 600, 4),
      T("Narrow", "Words", "Margin held", 24, 32, 500, 60),
    ],
  ],
  "grey rules down a wall of quotes of different lengths": [
    "quote",
    [0, 1].flatMap((i) => [
      F(`Quote${i}`, "s", 160 + i * 820, 300, 760, 300),
      R(`Quote${i}`, "Rule", 0, 0, 3, 120 + i * 60, `"text2"`),
      T(
        `Quote${i}`,
        "Words",
        i === 0
          ? "“We ship in two days\\nand close in four”"
          : "“Finance closes in four days\\nand ships the board pack\\nthe morning after”",
        24,
        0,
        700,
        120 + i * 60,
      ),
    ]),
  ],
  "a strip along the slide's top and a twin along its foot": [
    "slide",
    [R("s", "Bar", 0, 0, 1920, 8), R("s", "Foot", 0, 1072, 1920, 8), title()],
  ],
  "a top bar on a card that also holds a divider of the card's width": [
    "card",
    [
      F("Card", "s", 160, 300, 600, 240, filled),
      R("Card", "Bar", 0, 0, 600, 4),
      T("Card", "Words", "Revenue grew 12%", 24, 32, 500, 60),
      R("Card", "Divider", 0, 120, 600, 1, `"text2"`),
      T("Card", "Body", "Two markets carried it", 24, 140, 500, 60),
    ],
  ],
  "a grey rule down the left of a quote": [
    "quote",
    [
      R("s", "Bar", 160, 300, 3, 120, `"text2"`),
      T("s", "Quote", "“We ship in two days\\nand close in four”", 184, 300, 1000, 120),
    ],
  ],
}

describe("an agent is told about a decorative bar on a slide, a card, a title or a quote", () => {
  it.each(Object.entries(decoration))("names %s", async (_, [on, lines]) => {
    const bars = await barsOn(lines)
    expect(bars.length).toBeGreaterThan(0)
    expect(bars.map(({ note }) => note.slice(note.indexOf(": ") + 2))).toEqual(
      bars.map(() =>
        expect.stringMatching(
          on === "card" ? /card's (top|left) edge/u : new RegExp(on === "slide" ? "slide's" : `the ${on}`, "u"),
        ),
      ),
    )
  })
})
