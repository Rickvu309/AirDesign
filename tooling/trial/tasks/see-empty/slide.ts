import { readFileSync } from "node:fs"
import path from "node:path"

import type { DeckRead } from "../three-slides/deck.ts"

export const reasons = ["Dealers restock every week", "Margin is four points up", "Two depots open in March"] as const

export const emptiest = 240

export const seedScript = (slide: string): string =>
  `remove({ targets: get({ target: ${JSON.stringify(slide)} }).children })
insert({ parent: ${JSON.stringify(slide)}, kind: "text", textStyle: "title", text: "Three reasons we win in the North", box: { x: 120, y: 60, w: 1680, h: 100 } })
const reasons = ${JSON.stringify(reasons)}
reasons.forEach((words, at) => {
  const card = insert({ parent: ${JSON.stringify(slide)}, kind: "frame", layout: "column", padding: 24, fill: "background2", box: { x: 120 + at * 580, y: 260, w: 520, h: 200 } })
  insert({ parent: card, kind: "text", textStyle: "heading", text: words })
})
insert({ parent: ${JSON.stringify(slide)}, kind: "text", textStyle: "caption", text: "Source: Dealer survey 2026", box: { x: 120, y: 980, w: 1680, h: 40 } })`

const squeezed = (text: string) => text.replaceAll("**", "").replace(/\s+/g, " ").trim()

const spans = (layers: string): (readonly [number, number])[] =>
  layers.split("\n").flatMap((line) => {
    if (!/^  \S/.test(line)) return []
    const box = /@(-?[\d.]+),(-?[\d.]+) ([\d.]+)x([\d.]+)/.exec(line)
    return box === null ? [] : [[Number(box[2]), Number(box[2]) + Number(box[4])] as const]
  })

export const emptyBand = (layers: string): number => {
  let widest = 0
  let reached: number | undefined
  for (const [top, bottom] of spans(layers).toSorted((a, b) => a[0] - b[0])) {
    if (reached !== undefined) widest = Math.max(widest, top - reached)
    reached = Math.max(reached ?? bottom, bottom)
  }
  return Math.round(widest)
}

export const facts: Readonly<Record<string, (read: DeckRead) => string | undefined>> = {
  "one deck": (read) => (read.decks === 1 ? undefined : `the person has ${read.decks} decks, not 1`),
  "no empty band": (read) => {
    const band = emptyBand(read.layers)
    return band <= emptiest ? undefined : `the slide still has an empty band ${String(band)} px tall`
  },
  "no problems": (read) =>
    read.problems.length === 0 ? undefined : `the slide has problems: ${JSON.stringify(read.problems).slice(0, 300)}`,
  "every reason kept": (read) => {
    const said = squeezed(read.layers.replaceAll('\\"', '"'))
    const lost = reasons.filter((words) => !said.includes(squeezed(words)))
    return lost.length === 0 ? undefined : `the slide lost: ${lost.join(" | ")}`
  },
}

type Session = { readonly origin: string; readonly cookie: string }

const execute = async ({ origin, cookie }: Session, args: Record<string, unknown>) => {
  const response = await fetch(`${origin}/mcp`, {
    method: "POST",
    headers: {
      cookie,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-11-25",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "airdesign_execute", arguments: args },
    }),
  })
  const text = await response.text()
  const body = text.trimStart().startsWith("{")
    ? text
    : (text
        .split("\n")
        .find((line) => line.startsWith("data: "))
        ?.slice(6) ?? "{}")
  const answer = (JSON.parse(body) as { result?: { structuredContent?: Record<string, unknown> } }).result
    ?.structuredContent
  if (answer?.["ok"] !== true) throw new Error(`execute answered ${response.status}: ${text.slice(0, 300)}`)
  return answer
}

const seed = async (session: Session): Promise<void> => {
  const made = await execute(session, {
    script: 'createDeck({ name: "North plan", format: "wide", style: "consulting" })',
  })
  const created = (made["result"] ?? made) as { readonly deck: string; readonly slides: readonly string[] }
  const placed = await execute(session, { deck: created.deck, script: seedScript(created.slides[0]!) })
  if (typeof placed["runId"] === "string") {
    const response = await fetch(`${session.origin}/mcp`, {
      method: "POST",
      headers: {
        cookie: session.cookie,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-11-25",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "airdesign_stop_run", arguments: { deck: created.deck, runId: placed["runId"] } },
      }),
    })
    await response.text()
  }
}

if (import.meta.main) {
  const [what = ""] = process.argv.slice(2)
  const workspace = process.env["TRIAL_WORKSPACE"] ?? process.cwd()
  if (what === "seed") {
    await seed(JSON.parse(readFileSync(path.join(workspace, "..", "session.json"), "utf8")) as Session)
  } else {
    const fact = facts[what]
    if (fact === undefined) {
      console.error(
        `usage: node slide.ts seed|${Object.keys(facts)
          .map((name) => JSON.stringify(name))
          .join("|")}`,
      )
      process.exitCode = 2
    } else {
      const missing = fact(JSON.parse(readFileSync(path.join(workspace, "..", "deck.json"), "utf8")) as DeckRead)
      if (missing !== undefined) {
        console.log(missing)
        process.exitCode = 1
      }
    }
  }
}
