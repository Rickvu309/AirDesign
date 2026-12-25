import { describe, expect, it } from "vitest"
import {
  type Doom,
  type Edit,
  type Write,
  applyEdit,
  deckProduct,
  doomFromTree,
  emptyDoom,
  isRefusal,
  land,
  liveClone,
  measureWith,
  nodeId,
  products,
  readEdit,
  rev,
  slideClone,
} from "../index.js"
import { invert } from "../history/index.js"
import { noPlaceholders, redactDeck } from "../redact/index.js"
import { measure, plainTheme } from "../testing/doom-fixtures-art.js"
import { seededDraw, testVocabulary } from "../testing/placeholder-vocabulary.js"
import { rules } from "../testing/problem-rules.js"
import { starts } from "../testing/start-rules.js"

const deck = nodeId("n:1")
const person = { kind: "person", id: "p" } as const
const tree = doomFromTree({ theme: plainTheme, name: "Poster", slides: [{ children: [] }] })

function landed(fold: Doom, edit: Edit): Doom {
  const next = applyEdit(fold, { ...edit, rev: rev(fold.rev + 1) })
  if (isRefusal(next)) throw new Error(JSON.stringify(next))
  return next
}

const made = (product?: string): Doom =>
  landed(emptyDoom, {
    ...tree.edit,
    writes: [...tree.edit.writes, ...(product === undefined ? [] : [{ node: deck, prop: "product", value: product }])],
  } as Edit)

const changing = (value: unknown): Write => ({ node: deck, prop: "product", value }) as Write
const fixed = { refused: "shape", node: deck, prop: "product", field: "product", expect: { code: "product-fixed" } }

describe("a file's product", () => {
  it("answers deck for a file that holds no word, and the word it was made with otherwise", () => {
    expect(deckProduct(made())).toBe("deck")
    expect(products.map((product) => deckProduct(made(product)))).toEqual(["deck", "page", "motion"])
  })

  it("refuses a word that names no product", () => {
    const edit = { once: "odd", author: person, writes: [...tree.edit.writes, changing("poster")] }
    expect(readEdit(edit, emptyDoom)).toMatchObject({ refused: "shape", prop: "product" })
  })

  it("refuses every later change with a reason, from a person, an agent, or a file that holds no word", () => {
    const agent = { kind: "agent", id: "a", run: "r" } as const
    for (const [fold, value] of [
      [made("page"), "deck"],
      [made("page"), null],
      [made(), "page"],
    ] as const) {
      for (const by of [{ author: person }, { author: agent, phase: "start" } as const])
        expect(applyEdit(fold, { once: "late", ...by, writes: [changing(value)], rev: rev(fold.rev + 1) })).toEqual(
          fixed,
        )
      expect(land(fold, [changing(value)], { author: person, once: "late", measure, starts })).toEqual(fixed)
    }
  })

  it("keeps the word in a copy of the file, a copy of one slide and a redacted copy", () => {
    const page = made("page")
    const slide = tree.slides[0]!
    expect(deckProduct(landed(emptyDoom, liveClone(page)))).toBe("page")
    expect(deckProduct(landed(emptyDoom, slideClone(page, slide)))).toBe("page")
    const redacted = redactDeck(page, noPlaceholders, {
      keepImages: false,
      measure: measureWith({}),
      rules,
      once: "template",
      author: person,
      vocabulary: testVocabulary,
      draw: seededDraw(7),
      variables: new Set<string>(),
      fonts: { served: () => true, fallback: { heading: "Inter", body: "Inter" } },
    })
    expect(deckProduct(redacted.doom)).toBe("page")
  })

  it("keeps the word when an edit of the deck is undone", () => {
    const page = made("page")
    const edit = { once: "name", author: person, writes: [{ node: deck, prop: "name", value: "Fair" }] } as Edit
    const named = landed(page, edit)
    const back = landed(named, {
      once: "undo",
      author: person,
      writes: invert(page, named, { ...edit, rev: named.rev }),
    })
    expect(deckProduct(back)).toBe("page")
  })
})
