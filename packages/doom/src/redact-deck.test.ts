import { describe, expect, it } from "vitest"

import { descendantsOf, isLive, onDeck, parentOf, propOf } from "./doom-walk.js"
import type { Doom } from "./doom.js"
import { foldToJson, readFold } from "./fold-json.js"
import type { NodeId } from "./ids.js"
import { layoutProblems } from "./layout-problems.js"
import { graphemeCount, placeholderMaker } from "./placeholder-words.js"
import {
  type Paragraphs,
  type Placeholders,
  noPlaceholders,
  placeholderSurface,
  redactDeck,
  redactable,
  redactionRules,
} from "./redact-deck.js"
import { accepts, nodeTypes } from "./props.js"
import { leaks, plainText, secretsOf } from "./redact-secrets.js"
import { dataPath } from "./redact-chart.js"
import { seededDraw, testVocabulary } from "./testing/placeholder-vocabulary.js"
import { doomFromTree } from "./doom-tree.js"
import { measureWith } from "./measure.js"
import { plainTheme, spot, words } from "./testing/doom-fixtures-art.js"
import { estimateAdvance } from "./text-estimate.js"
import { type CorpusDeck, privacyCorpus } from "./testing/privacy-corpus.js"
import { rules } from "./testing/problem-rules.js"

const printable = Array.from({ length: 95 }, (_, at) => String.fromCharCode(32 + at))
const advances = Object.fromEntries(printable.map((char) => [char, estimateAdvance(char)]))
const proportional = measureWith({ Inter: { ascent: 0.9, descent: 0.2, advances } })

const options = {
  keepImages: false,
  measure: proportional,
  rules,
  once: "template-redact",
  author: { kind: "person" as const, id: "template" },
  vocabulary: testVocabulary,
  draw: seededDraw(7),
  variables: new Set(["part.card.fill"]),
  fonts: {
    served: (family: string) => ["Inter", "Geist"].includes(family),
    fallback: { heading: "Geist", body: "Inter" },
  },
}
const untitledTemplate = testVocabulary.untitled
const placeholderWords = (chars: string, seed = 1) => placeholderMaker(testVocabulary, seededDraw(seed))(chars)

const stored = (doom: Doom): string => JSON.stringify(foldToJson(doom)).toLowerCase()

function leaked(deck: CorpusDeck, doom: Doom, writes: unknown): readonly string[] {
  const raw = stored(doom) + JSON.stringify(writes).toLowerCase()
  return deck.secrets.filter((secret) => raw.includes(secret.toLowerCase()))
}

function slidesIn(doom: Doom): readonly NodeId[] {
  return [...doom.nodes.values()].flatMap((node) => (node.type === "slide" && isLive(node) ? [node.id] : []))
}

function overflows(doom: Doom): ReadonlySet<NodeId> {
  return new Set(
    layoutProblems(doom, slidesIn(doom), proportional, rules).flatMap((problem) =>
      problem.code === "overflow" ? [problem.node] : [],
    ),
  )
}

function echo(deck: CorpusDeck): Placeholders {
  const source = redactable(deck.doom)
  return {
    deck: source.deck,
    texts: new Map(source.texts.map(({ node, paragraphs }) => [node, paragraphs])),
    names: new Map(source.names.map(({ node, name }) => [node, name])),
    sensitive: [],
  }
}

const goodParts: Readonly<Record<string, string>> = {
  "Halvorsen Robotics: Series B": "Acme Labs: Series A",
  "Warehouse arms that pay back in 9 weeks": "Smart tools that pay off in 4 weeks",
  "ARR grew 214% to $18.4M": "ARR grew 128% to $26.1M",
  "$18.4M": "$26.1M",
  "Annual recurring revenue": "Annual recurring revenue",
  "$1.9M/mo": "$2.3M/mo",
  "Net burn, runway 27 months": "Net burn, runway 31 months",
}

function good(deck: CorpusDeck): Placeholders {
  const source = redactable(deck.doom)
  const swap = (paragraphs: Paragraphs): Paragraphs =>
    paragraphs.map((parts) => parts.map((part) => goodParts[part] ?? part))
  return {
    deck: "Acme Labs Series A",
    texts: new Map(source.texts.map(({ node, paragraphs }) => [node, swap(paragraphs)])),
    names: new Map(source.names.map(({ node }) => [node, "Placeholder"])),
    sensitive: ["Halvorsen", "Brightwater"],
  }
}

const answers = [
  ["the fallback", () => noPlaceholders],
  ["an echoing model", echo],
  ["a good model", good],
] as const

describe("redacting the privacy corpus", () => {
  for (const deck of privacyCorpus)
    for (const [label, answer] of answers)
      describe(`${deck.name}, offered by ${label}`, () => {
        const redacted = redactDeck(deck.doom, answer(deck), options)

        it("stores none of the deck's confidential words, numbers, links or pictures", () => {
          expect(leaked(deck, redacted.doom, redacted.writes)).toEqual([])
          for (const asset of deck.assets) expect(stored(redacted.doom)).not.toContain(asset)
        })

        it("reads back as a valid fold at rev 1 with only live nodes and no notes, origins or runs", () => {
          const read = readFold(foldToJson(redacted.doom))
          expect(read).toBeDefined()
          expect(redacted.doom.rev).toBe(1)
          expect(redacted.doom.runs.size).toBe(0)
          for (const node of redacted.doom.nodes.values()) {
            expect(node.rev).toBe(1)
            expect(onDeck(redacted.doom.nodes, node.id)).toBe(true)
            expect(propOf(node, "notes")).toBeUndefined()
            expect(propOf(node, "origin")).toBeUndefined()
          }
        })

        it("keeps every text's paragraphs and spans in the same places", () => {
          for (const node of deck.doom.nodes.values()) {
            const before = propOf(node, "text")
            const after = propOf(redacted.doom.nodes.get(redacted.ids.get(node.id)!), "text")
            if (after === undefined || before === undefined) continue
            expect(after.chars.split("\n").length).toBe(before.chars.split("\n").length)
            expect(after.spans.map(({ end: _end, ...look }) => look.bold ?? look.italic ?? look.size)).toEqual(
              before.spans.map(({ end: _end, ...look }) => look.bold ?? look.italic ?? look.size),
            )
          }
        })

        it("adds no overflow the source did not have", () => {
          const before = overflows(deck.doom)
          expect([...overflows(redacted.doom)].filter((node) => !before.has(node))).toEqual([])
        })
      })

  it("keeps links between slides and replaces outside links", () => {
    const deck = privacyCorpus.find(({ name }) => name === "client logos and links")!
    const { doom, ids } = redactDeck(deck.doom, noPlaceholders, options)
    const links = [...doom.nodes.values()].flatMap((node) => [
      ...(propOf(node, "link") === undefined ? [] : [propOf(node, "link")]),
      ...(propOf(node, "text")?.spans.flatMap((span) => (span.link === undefined ? [] : [span.link])) ?? []),
    ])
    expect(links).toEqual(
      expect.arrayContaining([
        ...deck.kept.links.map((id) => ids.get(id)),
        "https://example.com",
        "mailto:name@example.com",
      ]),
    )
  })

  it("turns uploaded pictures into the theme's empty picture surface unless asked to keep them", () => {
    const deck = privacyCorpus.find(({ name }) => name === "client logos and links")!
    const fills = (doom: Doom) =>
      [...doom.nodes.values()].flatMap((node) => [...(propOf(node, "fills") ?? []), ...(propOf(node, "strokes") ?? [])])
    expect(fills(redactDeck(deck.doom, noPlaceholders, options).doom)).toContainEqual({
      ...placeholderSurface,
      opacity: 0.8,
    })
    expect(fills(redactDeck(deck.doom, noPlaceholders, options).doom).some((paint) => paint.kind === "image")).toBe(
      false,
    )
    const kept = fills(redactDeck(deck.doom, noPlaceholders, { ...options, keepImages: true }).doom)
    expect(kept.filter((paint) => paint.kind === "image").length).toBe(4)
  })

  it("drops tombstoned layers and slides instead of carrying them", () => {
    const deck = privacyCorpus.find(({ name }) => name === "tombstones and rich spans")!
    const { doom, ids } = redactDeck(deck.doom, noPlaceholders, options)
    const dead = [...deck.doom.nodes.values()].filter((node) => parentOf(node) === null).map((node) => node.id)
    expect(dead.length).toBe(2)
    for (const id of dead) expect(ids.has(id)).toBe(false)
    expect(doom.nodes.size).toBe(ids.size)
  })

  it("names the deck from a good answer and falls back to an untitled template", () => {
    const deck = privacyCorpus[0]!
    const deckName = (doom: Doom) => [...doom.nodes.values()].find((node) => node.type === "deck")?.name
    expect(deckName(redactDeck(deck.doom, good(deck), options).doom)).toBe("Acme Labs Series A")
    expect(deckName(redactDeck(deck.doom, noPlaceholders, options).doom)).toBe(untitledTemplate)
    expect(deckName(redactDeck(deck.doom, echo(deck), options).doom)).toBe(untitledTemplate)
  })

  it("uses the good answer's placeholders and refuses the echoed ones", () => {
    const deck = privacyCorpus[0]!
    const texts = redactable(deck.doom).texts.length
    expect(redactDeck(deck.doom, good(deck), options).texts.offered).toBe(texts)
    expect(redactDeck(deck.doom, echo(deck), options).texts.offered).toBeLessThan(texts)
  })

  it("shortens a placeholder until it fits a box its source filled", () => {
    const narrow = { ...words("Illi jill lilt fill"), resize: "fixed" as const }
    const fits = proportional(narrow, plainTheme, null)
    const tight = doomFromTree({
      theme: plainTheme,
      slides: [
        {
          children: [
            {
              type: "shape",
              name: "Tight",
              props: {
                box: spot(0, 0, Math.ceil(fits.w) + 1, Math.ceil(fits.h) + 1),
                sizing: { w: "fixed", h: "fixed" },
                text: narrow,
              },
            },
          ],
        },
      ],
    })
    const redacted = redactDeck(tight.doom, noPlaceholders, options)
    expect(overflows(tight.doom).size).toBe(0)
    expect(overflows(redacted.doom).size).toBe(0)
    expect(redacted.texts.shortened).toBe(1)
  })

  it("keeps the layers of every slide", () => {
    for (const deck of privacyCorpus) {
      const { doom, ids } = redactDeck(deck.doom, noPlaceholders, options)
      for (const slide of deck.slides)
        expect(descendantsOf(doom, ids.get(slide)!).map((node) => node.id)).toEqual(
          descendantsOf(deck.doom, slide).map((node) => ids.get(node.id)),
        )
    }
  })
})

describe("placeholder words", () => {
  it("keeps grapheme count, digit count, number format and case", () => {
    const made = placeholderWords("ARR grew 214% to $18.4M")
    expect(graphemeCount(made)).toBe(graphemeCount("ARR grew 214% to $18.4M"))
    expect(made.replace(/\d/g, "9")).toMatch(/^[A-Z]{3} [a-z]{4} 999% [a-z]{2} \$99\.9[A-Z]$/)
    expect(made).not.toContain("214")
  })

  it("keeps scripts and surrogate pairs whole", () => {
    const made = placeholderWords("🚀 𠮷野家と提携")
    expect(graphemeCount(made)).toBe(graphemeCount("🚀 𠮷野家と提携"))
    expect(made).toMatch(/^(⭐|✅|📈|💡|🎯|🚀) /u)
    expect(made).not.toContain("𠮷")
    expect(() => encodeURIComponent(made)).not.toThrow()
  })

  it("replaces a word with a different one of the same length", () => {
    expect(placeholderWords("plan")).not.toBe("plan")
    expect(placeholderWords("Hoàng Phát")).toMatch(/^[A-Z][a-z]{4} [A-Z][a-z]{3}$/)
  })

  it("keeps a unit or period letter that touches a number, and changes the number", () => {
    for (const [chars, kept] of [
      ["$18.4M", /^\$\d\d\.\dM$/],
      ["Q1 2026", /^Q\d \d{4}$/],
      ["3x faster", /^\dx [a-z]{6}$/],
      ["FY24 plan", /^FY\d\d [a-z]{4}$/],
      ["10K and 5%", /^\d\dK [a-z]{3} \d%$/],
    ] as const) {
      const placed = placeholderWords(chars)
      expect(placed).toMatch(kept)
      expect(placed).not.toBe(chars)
    }
  })
})

describe("placeholder digits and numerals", () => {
  it("draws every digit from the random source, never from the source digits or the layer", () => {
    const make = (chars: string) => placeholderMaker(testVocabulary, seededDraw(3))(chars)
    expect(make("$18.4M in 2026")).toBe(make("$93.7M in 1111"))
    expect(make("$18.4M in 2026")).not.toBe(placeholderMaker(testVocabulary, seededDraw(4))("$18.4M in 2026"))
  })

  it("replaces numerals of every script and letters beside a number that are not a unit", () => {
    const made = placeholderWords("½ ² Ⅻ ٣٤ JP5 Q1 FY24 3x 7bn")
    expect(made).not.toMatch(/[½²Ⅻ٣٤]|JP|bn/)
    expect(made).toMatch(/^\d \d \d [٠-٩]{2} [A-Z]{2}\d Q\d FY\d\d \dx \d[a-z]{2}$/)
  })
})

describe("the redaction's field rules", () => {
  it("has a rule for every field of every node kind", () => {
    for (const type of nodeTypes)
      for (const prop of accepts[type]) expect(Object.keys(redactionRules), `${type}.${prop}`).toContain(prop)
  })

  it("drops a field it has no rule for", () => {
    const deck = privacyCorpus[0]!
    const slide = deck.slides[0]!
    const node = deck.doom.nodes.get(slide)!
    const odd = {
      ...deck.doom,
      nodes: new Map(deck.doom.nodes).set(slide, { ...node, secretField: "Halvorsen" } as never),
    }
    expect(JSON.stringify(foldToJson(redactDeck(odd, noPlaceholders, options).doom))).not.toContain("secretField")
  })
})

describe("chart data", () => {
  const deck = privacyCorpus.find(({ name }) => name === "bar, line and area charts")!

  it("replaces axis ranges, bar values and data paths, keeping the zero baseline", () => {
    const { doom, ids } = redactDeck(deck.doom, noPlaceholders, options)
    const frame = (name: string) =>
      [...deck.doom.nodes.values()].find((node) => propOf(node, "name") === name && node.type === "frame")!
    const layout = propOf(doom.nodes.get(ids.get(frame("Bars").id)!), "layout")
    expect(layout?.mode === "plot" && layout.y.kind === "linear" && layout.y.min).toBe(0)
    expect(layout?.mode === "plot" && layout.y.kind === "linear" && String(layout.y.max).length).toBe(7)
    const bars = descendantsOf(doom, ids.get(frame("Bars").id)!).map((node) => propOf(node, "plot")?.y)
    expect(bars[0]).toEqual([0, expect.any(Number)])
    expect(stored(doom)).not.toMatch(/3906105|2118377|1830467|4215880|0\.5662|0\.3002|0\.4836/)
  })

  it("leaves a kit block's chart to its rebuild, keeping its axes and values", () => {
    const bars = [...deck.doom.nodes.values()].find((node) => propOf(node, "name") === "Bars")!
    const kit = {
      ...deck.doom,
      nodes: new Map(deck.doom.nodes).set(bars.id, { ...bars, origin: { block: "bar", props: {} } } as never),
    }
    const { doom, ids } = redactDeck(kit, noPlaceholders, options)
    expect(propOf(doom.nodes.get(ids.get(bars.id)!), "layout")).toEqual(propOf(bars, "layout"))
    expect(propOf(doom.nodes.get(ids.get(bars.id)!), "origin")).toBeUndefined()
    expect(descendantsOf(doom, ids.get(bars.id)!).map((node) => propOf(node, "plot"))).toEqual(
      descendantsOf(deck.doom, bars.id).map((node) => propOf(node, "plot")),
    )
  })

  it("draws a different chart on every redaction", () => {
    const once = stored(redactDeck(deck.doom, noPlaceholders, { ...options, draw: seededDraw(1) }).doom)
    const again = stored(redactDeck(deck.doom, noPlaceholders, { ...options, draw: seededDraw(2) }).doom)
    expect(once).not.toBe(again)
  })
})

describe("fresh ids", () => {
  it("gives the template its own node ids and keeps links between its slides", () => {
    const deck = privacyCorpus.find(({ name }) => name === "client logos and links")!
    const { doom, ids } = redactDeck(deck.doom, noPlaceholders, options)
    for (const id of doom.nodes.keys()) expect(deck.doom.nodes.has(id)).toBe(false)
    expect(new Set(ids.values()).size).toBe(ids.size)
    for (const node of doom.nodes.values()) {
      const parent = parentOf(node)
      if (parent != null) expect(doom.nodes.has(parent.id)).toBe(true)
    }
  })
})

describe("checking an offered placeholder", () => {
  const secrets = secretsOf(["Acme sold IBM gear for 18.4M"], [], new Set(testVocabulary.common))

  it("treats every uncommon word of three or more letters as secret, whatever its case", () => {
    expect(leaks("Ibm gear", secrets)).toBe(true)
    expect(leaks("acme", secrets)).toBe(true)
  })

  it("sees through look-alike letters, hidden characters and wide digits", () => {
    expect(leaks("\u0410cme", secrets)).toBe(true)
    expect(leaks("Ac\u200bme", secrets)).toBe(true)
    expect(leaks("１８.４M", secrets)).toBe(true)
    expect(plainText("Ａ\u200dсmе")).toBe("Acme")
  })
})

describe("round two leaks", () => {
  const deck = privacyCorpus.find(({ name }) => name === "decorations, bounds and fonts")!
  const redacted = redactDeck(deck.doom, noPlaceholders, options)
  const nodes = [...redacted.doom.nodes.values()]

  it("keeps a bound only when it names one of the deck's own variables", () => {
    expect(nodes.some((node) => propOf(node, "bound") !== undefined)).toBe(false)
    const swatch = [...deck.doom.nodes.values()].find((node) => propOf(node, "name") === "Swatch")!
    const known = {
      ...deck.doom,
      nodes: new Map(deck.doom.nodes).set(swatch.id, {
        ...swatch,
        bound: { "fills.0.color": "part.card.fill" },
      } as never),
    }
    const kept = redactDeck(known, noPlaceholders, options)
    expect(propOf(kept.doom.nodes.get(kept.ids.get(swatch.id)!), "bound")).toEqual({
      "fills.0.color": "part.card.fill",
    })
  })

  it("keeps only fonts AirDesign serves, in the theme and in spans", () => {
    const deckNode = nodes.find((node) => node.type === "deck")!
    expect(propOf(deckNode, "theme")?.fonts).toEqual({ heading: "Geist", body: "Inter" })
    expect(nodes.flatMap((node) => propOf(node, "text")?.spans.map((span) => span.font) ?? []).filter(Boolean)).toEqual(
      [],
    )
  })

  it("replaces decorative letters, drops invisible characters and stray symbols, and swaps emoji", () => {
    const made = placeholderWords("Ⓐⓒⓜⓔ 🅰🅲🅼🅴 𝐀𝐜𝐦𝐞 a\u200bb\u202e 🇺🇸 ★ $5 + 6", 2)
    expect(made).toMatch(/^[A-Za-z]{4} [A-Za-z]{4} [A-Za-z]{4} [a-z][a-z] (⭐|✅|📈|💡|🎯|🚀)+  \$\d \+ \d$/u)
    expect(made).not.toMatch(/[\u200b\u202e★Ⓐ🅰𝐀]|🇺🇸/u)
  })

  it("redraws a text whose parts join back into a secret number", () => {
    const split = doomFromTree({
      theme: plainTheme,
      slides: [
        {
          children: [
            {
              type: "shape" as const,
              name: "Split",
              props: {
                box: spot(0, 0, 400, 80),
                text: { ...words("1,284"), spans: [{ end: 1 }, { end: 5, bold: true }] },
              },
            },
          ],
        },
      ],
    })
    const rest = seededDraw(11)
    const replayed = [0.15, 0.15, 0.85, 0.45]
    const draw = () => replayed.shift() ?? rest()
    const made = redactDeck(split.doom, noPlaceholders, { ...options, draw })
    const chars = [...made.doom.nodes.values()].flatMap((node) => propOf(node, "text")?.chars ?? [])
    expect(chars).toHaveLength(1)
    expect(chars[0]).not.toBe("1,284")
  })

  it("keeps a text that is only a math sign or only a dropped symbol a valid text", () => {
    const signs = doomFromTree({
      theme: plainTheme,
      slides: [
        {
          children: ["−", "★", "\u200b"].map((chars, at) => ({
            type: "shape" as const,
            name: `Sign ${String(at)}`,
            props: { box: spot(0, at * 100, 200, 80), text: words(chars) },
          })),
        },
      ],
    })
    const made = redactDeck(signs.doom, noPlaceholders, options)
    const texts = [...made.doom.nodes.values()].flatMap((node) => propOf(node, "text")?.chars ?? [])
    expect(texts.toSorted()).toEqual(["-", "-", "−"])
  })

  it("draws a chart line's new points over the whole plot", () => {
    const ys = dataPath(
      Array.from({ length: 40 }, (_, at) => `${at === 0 ? "M" : "L"}${(at / 40).toFixed(3)} 0.4${at % 10}`).join(" "),
      seededDraw(5),
    )
      .split(" ")
      .filter((_, at) => at % 3 === 2)
      .map(Number)
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.5)
  })
})

describe("checking an offered placeholder, round two", () => {
  const secrets = secretsOf(["AcmeCorp grew ٣٩٠٦ units"], [], new Set(testVocabulary.common))

  it("splits joined words into their parts", () => {
    expect(leaks("Acme", secrets)).toBe(true)
    expect(leaks("corp", secrets)).toBe(true)
  })

  it("compares digits of every script as plain digits", () => {
    expect(leaks("3906", secrets)).toBe(true)
    expect(leaks("٣٩٠٦", secretsOf(["3906 units"], [], new Set(testVocabulary.common)))).toBe(true)
  })
})
