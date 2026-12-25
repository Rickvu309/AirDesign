import { randomBytes } from "node:crypto"

import * as doom from "@airdesign/doom"
import { seededDraw, testTheme } from "@airdesign/doom/testing"
import { placeholderWords } from "@airdesign/taste"
import { afterAll, beforeAll, expect, it } from "vitest"

import type { JsonAsk, JsonCall } from "./aira/anthropic-transport.js"
import { redactTemplate } from "./aira/template-redaction.js"
import { openPool } from "./index.js"
import { postgresInfo } from "./testing/harness.js"

let db: ReturnType<typeof openPool>

beforeAll(async () => {
  db = openPool((await postgresInfo()).session, "template-redaction-words")
}, 60_000)

afterAll(async () => {
  await db.end()
})

function twoSlides(product: doom.Product): doom.Doom {
  const { edit } = doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        name: "Halvorsen cover",
        children: [
          {
            type: "shape",
            name: "Title",
            props: { role: "title", text: doom.textFromMarkdown("Halvorsen Robotics", "title") },
          },
        ],
      },
      { name: "Halvorsen gap", children: [] },
    ],
  })
  const deck = edit.writes[0]!.node
  const landed = doom.applyEdit(doom.emptyDoom, {
    ...edit,
    rev: doom.rev(1),
    writes: product === "deck" ? edit.writes : [...edit.writes, { node: deck, prop: "product", value: product }],
  })
  if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
  return landed
}

async function redacted(ask: JsonAsk, product: doom.Product) {
  const email = `redact-${randomBytes(6).toString("hex")}@example.com`
  await db.query("insert into session.account (email) values ($1)", [email])
  const made = await redactTemplate(
    { db, now: () => Date.now(), model: { ask, key: "test-key-not-real" }, draw: seededDraw(7) },
    email,
    twoSlides(product),
    { keepImages: false, once: "template", author: { kind: "person", id: "template" } },
  )
  if (made === "limit" || "refusal" in made) throw new Error(JSON.stringify(made))
  return made
}

it("asks about a deck in a deck's words, letter for letter, and about a page file in a page's", async () => {
  const deckWords = [
    [
      "You name a slide template made from a person's deck, without any name, term or number from the original.",
      "Give a short generic template name, up to five lowercase tags someone would search for, and each slide's job in two to five words, one entry per slide in order.",
      "List in sensitive every name, term and number from the original that must never appear.",
    ],
    [
      "You turn a person's slide deck into a reusable template. Replace every piece of content with a realistic placeholder of the same kind, so the template looks finished but keeps nothing from the original.",
      "Each text arrives as paragraphs of parts, where a part is one style run. Return the same paragraphs and parts in the same order. A part must be no longer than the part it replaces, and close to its length. Keep a part's leading and trailing spaces.",
      "Replace every name of a person, company, product, place, project or client, every email and web address, and every number. A number keeps its digit count and format but changes its digits: $18.4M can become $26.1M, and 214% can become 137%.",
      "A part with no letters or digits stays exactly as it is. Keep each text's language. Generic headings such as Agenda or Team may stay.",
      "Give each layer or slide a short generic name for its role, such as Revenue chart or Client logo.",
      "List in sensitive every name, term and number from the original that must never appear in the template.",
    ],
  ].map((lines) => lines.join("\n"))
  const sent: JsonCall[] = []
  const heard: JsonAsk = async (call) => {
    sent.push(call)
    throw new Error("overloaded")
  }
  const ofDeck = await redacted(heard, "deck")
  expect(sent.map(({ system }) => system)).toEqual(deckWords)
  expect(sent[1]!.user).toContain('"kind":"slide"')
  expect(ofDeck.slideOutline).toEqual(["Title", "Blank slide"])

  sent.length = 0
  const ofPage = await redacted(heard, "page")
  expect(sent).toHaveLength(2)
  expect(sent[0]!.system).toContain("You name a page template made from a person's file,")
  expect(sent[1]!.system).toContain("You turn a person's page file into a reusable template.")
  expect(sent[1]!.user).toContain('"kind":"page"')
  for (const { system } of sent) expect(system).not.toMatch(/\b(deck|slide)s?\b/i)
  expect(ofPage.slideOutline).toEqual(["Title", "Blank page"])
  expect(ofPage.name).toBe(placeholderWords.untitled)
})
