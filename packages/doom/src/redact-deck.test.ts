import { describe, expect, it } from "vitest"

import { descendantsOf, isLive, onDeck, parentOf, propOf } from "./doom-walk.js"
import type { Doom } from "./doom.js"
import { foldToJson, readFold } from "./fold-json.js"
import type { NodeId } from "./ids.js"
import { layoutProblems } from "./layout-problems.js"
import { graphemeCount, placeholderWords } from "./placeholder-words.js"
import {
  type Paragraphs,
  type Placeholders,
  noPlaceholders,
  placeholderSurface,
  redactDeck,
  redactable,
  untitledTemplate,
} from "./redact-deck.js"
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
}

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
          for (const node of redacted.doom.nodes.values()) {
            const after = propOf(node, "text")
            const before = propOf(deck.doom.nodes.get(node.id), "text")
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
    const { doom } = redactDeck(deck.doom, noPlaceholders, options)
    const links = [...doom.nodes.values()].flatMap((node) => [
      ...(propOf(node, "link") === undefined ? [] : [propOf(node, "link")]),
      ...(propOf(node, "text")?.spans.flatMap((span) => (span.link === undefined ? [] : [span.link])) ?? []),
    ])
    expect(links).toEqual(
      expect.arrayContaining([...deck.kept.links, "https://example.com", "mailto:name@example.com"]),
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
    const { doom } = redactDeck(deck.doom, noPlaceholders, options)
    const dead = [...deck.doom.nodes.values()].filter((node) => parentOf(node) === null).map((node) => node.id)
    expect(dead.length).toBe(2)
    for (const id of dead) expect(doom.nodes.has(id)).toBe(false)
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
      const { doom } = redactDeck(deck.doom, noPlaceholders, options)
      for (const slide of deck.slides)
        expect(descendantsOf(doom, slide).map((node) => node.id)).toEqual(
          descendantsOf(deck.doom, slide).map((node) => node.id),
        )
    }
  })
})

describe("placeholder words", () => {
  it("keeps grapheme count, digit count, number format and case", () => {
    const made = placeholderWords("ARR grew 214% to $18.4M", "k")
    expect(graphemeCount(made)).toBe(graphemeCount("ARR grew 214% to $18.4M"))
    expect(made.replace(/\d/g, "9")).toMatch(/^[A-Z]{3} [a-z]{4} 999% [a-z]{2} \$99\.9[A-Z]$/)
    expect(made).not.toContain("214")
  })

  it("keeps scripts and surrogate pairs whole", () => {
    const made = placeholderWords("🚀 𠮷野家と提携", "k")
    expect(graphemeCount(made)).toBe(graphemeCount("🚀 𠮷野家と提携"))
    expect(made.startsWith("🚀 ")).toBe(true)
    expect(made).not.toContain("𠮷")
    expect(() => encodeURIComponent(made)).not.toThrow()
  })

  it("replaces a word with a different one of the same length", () => {
    expect(placeholderWords("plan", "k")).not.toBe("plan")
    expect(placeholderWords("Hoàng Phát", "k")).toMatch(/^[A-Z][a-z]{4} [A-Z][a-z]{3}$/)
  })
})
