import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { readOf, scriptOf } from "./testing/change-script.js"
import { memoryDecks } from "./testing/memory-decks.js"

const names = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>

const invalid = {
  "aws/s3-bucket": "aws/s3",
  "aws/nope": "aws/",
  "gcp/unknown": "gcp/",
  "lucide/nope": "/",
  "bogus/icon": "/",
  s3: "aws/s3",
}

const iconSlide = () =>
  doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        name: "Icons",
        children: [{ type: "shape", name: "Mark", props: { geometry: { kind: "icon", name: "lucide/star" } } }],
      },
    ],
  }).doom

function agent() {
  const decks = memoryDecks(iconSlide)
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  return (op: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    return callTool(names[op] ?? op, args, session, decks)
  }
}

async function opened(call: ReturnType<typeof agent>) {
  return (await call("execute", { script: "createDeck()" })).fields as { deck: string; rev: number; slides: string[] }
}

const suggested = (note: unknown) => [...String(note).matchAll(/[a-z0-9-]+\/[a-z0-9-]+/g)].map((match) => match[0])

describe("an icon name no pack holds", () => {
  it.each(Object.entries(invalid))(
    "refuses to insert %s, names up to three real icons, and lands nothing",
    async (icon, hint) => {
      const call = agent()
      const { deck, rev, slides } = await opened(call)
      const answer = await call("execute", {
        deck,
        script: scriptOf([{ op: "insert", kind: "icon", parent: slides[0], icon }]),
      })
      expect(answer.fields).toMatchObject({ ok: false, refusal: "field", field: "icon", op: 1 })
      const named = suggested(answer.fields.note).filter(
        (name) => name !== (icon.includes("/") ? icon : `lucide/${icon}`),
      )
      expect(named.length).toBeGreaterThan(0)
      expect(named.length).toBeLessThanOrEqual(3)
      expect(named.some((name) => name.includes(hint))).toBe(true)
      expect((await readOf(call, deck)).fields.rev).toBe(rev)
    },
  )

  it("refuses to set an icon layer to a name no pack holds", async () => {
    const call = agent()
    const { deck, rev, slides } = await opened(call)
    const answer = await call("execute", {
      deck,
      script: `const mark = insert({ kind: "icon", parent: ${JSON.stringify(slides[0])}, icon: "aws/lambda" }); update({ target: mark, icon: "aws/s3-bucket" })`,
    })
    expect(answer.fields).toMatchObject({ ok: false, refusal: "field", field: "icon", op: 2 })
    expect(suggested(answer.fields.note)).toContain("aws/s3")
    expect((await readOf(call, deck)).fields.rev).toBe(rev)
  })

  it("lands a pack icon and a Lucide icon under their full names", async () => {
    const call = agent()
    const { deck, slides } = await opened(call)
    const landed = await call("execute", {
      deck,
      script: scriptOf([
        { op: "insert", kind: "icon", parent: slides[0], icon: "aws/lambda" },
        { op: "insert", kind: "icon", parent: slides[0], icon: "star" },
      ]),
    })
    expect(landed.ok).toBe(true)
    const layers = String((await readOf(call, deck)).fields.layers)
    expect(layers).toContain("aws/lambda")
    expect(layers).toContain("star")
  })

  it("refuses a block whose icon no pack holds, naming the prop that carries it", async () => {
    const call = agent()
    const { deck, rev, slides } = await opened(call)
    const supports = [
      { heading: "Fast", body: "", icon: "aws/lambda" },
      { heading: "Cheap", body: "", icon: "aws/nope" },
    ]
    const answer = await call("execute", {
      deck,
      script: `insert({ kind: "block", block: "message-with-support", parent: ${JSON.stringify(slides[0])}, message: "Serverless wins", supports: ${JSON.stringify(supports)} })`,
    })
    expect(answer.fields).toMatchObject({ ok: false, refusal: "field", field: "supports.1.icon" })
    expect(suggested(answer.fields.note).some((name) => name.startsWith("aws/") && name !== "aws/nope")).toBe(true)
    expect((await readOf(call, deck)).fields.rev).toBe(rev)
  })
})
