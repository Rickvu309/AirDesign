import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

export type DeckRead = {
  readonly decks: number
  readonly slides: readonly string[]
  readonly layers: string
  readonly problems: readonly unknown[]
}

type Fact = (read: DeckRead) => string | undefined

const plain = (text: string) => text.replaceAll("**", "").trim()

export const slidesOf = (layers: string): string[][] => {
  const slides: string[][] = []
  for (const line of layers.split("\n")) {
    if (line.startsWith("slide ")) slides.push([])
    else if (line.trim() !== "") slides.at(-1)?.push(line.trim())
  }
  return slides
}

const textOf = (line: string): string | undefined => {
  const said = /\btext="((?:[^"\\]|\\.)*)"/.exec(line)?.[1]
  return said === undefined ? undefined : plain(said)
}

const isTitle = (line: string) => /^\S+ text(:title)?\b/.test(line) && /\bstyle=(title|display)\b/.test(line)

const bars = (lines: readonly string[]) =>
  lines.filter((line) => /^\S+ shape\b.*\bname="(Bar|Column): /.test(line)).length

export const facts: Readonly<Record<string, Fact>> = {
  "one deck": (read) => (read.decks === 1 ? undefined : `the person has ${read.decks} decks, not 1`),
  "three slides": (read) => (read.slides.length === 3 ? undefined : `the deck has ${read.slides.length} slides, not 3`),
  "a title slide": (read) => {
    const first = slidesOf(read.layers)[0] ?? []
    const titled = first.some((line) => isTitle(line) && !["", "Title"].includes(textOf(line) ?? ""))
    return titled ? undefined : "the first slide has no title text of its own"
  },
  "a bar chart": (read) =>
    slidesOf(read.layers).some((lines) => bars(lines) >= 2)
      ? undefined
      : "no slide holds a bar chart with two or more bars",
  "a source line": (read) =>
    slidesOf(read.layers).some(
      (lines) => bars(lines) >= 2 && lines.some((line) => /^source\b/i.test(textOf(line) ?? "")),
    )
      ? undefined
      : "no text starting with Source sits on the bar chart's slide",
  "a clear layout": (read) =>
    read.problems.length === 0
      ? undefined
      : `the deck has ${read.problems.length} layout problems: ${JSON.stringify(read.problems).slice(0, 300)}`,
}

export type Session = { readonly origin: string; readonly cookie: string }

export type ToolAnswer = {
  readonly structuredContent?: Record<string, unknown>
  readonly content?: readonly { readonly type: string; readonly data?: string; readonly mimeType?: string }[]
}

export const callTool = async (
  { origin, cookie }: Session,
  name: string,
  args: Record<string, unknown>,
  id: number,
): Promise<ToolAnswer> => {
  const response = await fetch(`${origin}/mcp`, {
    method: "POST",
    headers: {
      cookie,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-11-25",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }),
  })
  const text = await response.text()
  const body = text.trimStart().startsWith("{")
    ? text
    : (text
        .split("\n")
        .find((line) => line.startsWith("data: "))
        ?.slice(6) ?? "{}")
  const result = (JSON.parse(body) as { result?: ToolAnswer }).result
  if (result?.structuredContent?.["ok"] !== true)
    throw new Error(`${name} answered ${response.status}: ${text.slice(0, 300)}`)
  return result
}

export const call = async (session: Session, name: string, args: Record<string, unknown>, id: number) =>
  (await callTool(session, name, args, id)).structuredContent!

export const readDeck = async (session: Session): Promise<DeckRead> => {
  const state = await call(session, "airdesign_get_app_state", {}, 1)
  const decks = (state["decks"] ?? []) as readonly { readonly deck?: string }[]
  const deck = decks[0]?.deck
  if (deck === undefined) return { decks: 0, slides: [], layers: "", problems: [] }
  const read = (await call(session, "airdesign_execute", { deck, script: "get()" }, 2))["result"] as Record<
    string,
    unknown
  >
  return {
    decks: decks.length,
    slides: (read["slides"] ?? []) as string[],
    layers: String(read["layers"] ?? ""),
    problems: (read["problems"] ?? []) as unknown[],
  }
}

const deckFile = (workspace: string) => path.join(workspace, "..", "deck.json")

if (import.meta.main) {
  const [what = ""] = process.argv.slice(2)
  const workspace = process.env["TRIAL_WORKSPACE"] ?? process.cwd()
  if (what === "read") {
    const session = JSON.parse(readFileSync(path.join(workspace, "..", "session.json"), "utf8")) as Session
    writeFileSync(deckFile(workspace), `${JSON.stringify(await readDeck(session), null, 2)}\n`)
  } else {
    const fact = facts[what]
    if (fact === undefined) {
      console.error(
        `usage: node deck.ts read|${Object.keys(facts)
          .map((name) => JSON.stringify(name))
          .join("|")}`,
      )
      process.exitCode = 2
    } else {
      const missing = fact(JSON.parse(readFileSync(deckFile(workspace), "utf8")) as DeckRead)
      if (missing !== undefined) {
        console.log(missing)
        process.exitCode = 1
      }
    }
  }
}
