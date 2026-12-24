import { randomBytes } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

import { pageFormats, type PageFormat } from "../../../../packages/catalog/src/page-format.ts"
import { pictureName } from "../../src/judge.ts"
import { slideFile, takeShots, type Ask } from "../deck-bench/deck.ts"
import { callTool, type Session } from "../three-slides/deck.ts"

type Size = { readonly w: number; readonly h: number }

type Finding = { readonly code: string; readonly node?: string; readonly note: string }

type File = {
  readonly product: string
  readonly size: Size
  readonly pages: readonly { readonly id: string; readonly layers: number; readonly words: number }[]
  readonly findings: {
    readonly clean: boolean
    readonly findings: readonly Finding[]
    readonly more?: Readonly<Record<string, number>>
    readonly note?: string
  }
}

export type Started = { readonly deck: string; readonly format: PageFormat; readonly size: Size }

export type PageRead = { readonly started: Started; readonly decks: readonly string[]; readonly file?: File }

export const createPath = "/doom/create"

export const createBody = (deck: string, format: PageFormat) => ({ deck, product: "page", format }) as const

export const readScript = `const { product, size, slides } = get()
const pages = slides.map((id) => {
  const { children, nodes } = get({ target: id })
  return { id, layers: children.length, words: nodes.filter(({ text }) => (text ?? "").trim() !== "").length }
})
;({ product, size, pages, findings: findings() })`

export const shotFile = (at: number): string => (at === 0 ? pictureName : slideFile(at))

export const formatOf = (brief: string): PageFormat => {
  const word = brief.split("-")[0]
  const format = pageFormats.find((each) => each === word)
  if (format === undefined)
    throw new Error(`brief "${brief}" starts with no page format; a page is one of ${pageFormats.join(", ")}`)
  return format
}

const sized = ({ w, h }: Size) => `${w} by ${h}`

export const facts: Readonly<Record<string, (read: PageRead) => string | undefined>> = {
  "same file": ({ started, decks }) =>
    !decks.includes(started.deck)
      ? "the page file the run started with is gone"
      : decks.length === 1
        ? undefined
        : `the person has ${decks.length} files, not 1`,
  "format kept": ({ started, file }) =>
    file === undefined
      ? "there is no page file to read"
      : file.product !== "page"
        ? `the file is a ${file.product}, not a page`
        : sized(file.size) === sized(started.size)
          ? undefined
          : `the page is ${sized(file.size)}, not the ${sized(started.size)} of ${started.format}`,
  "no blank page": ({ file }) => {
    if (file === undefined) return "there is no page file to read"
    if (file.pages.length === 0) return "the file has no page"
    const blank = file.pages.flatMap(({ layers }, at) => (layers === 0 ? [at + 1] : []))
    if (blank.length > 0) return `nothing is on page ${blank.join(", ")}`
    const wordless = file.pages.flatMap(({ words }, at) => (words === 0 ? [at + 1] : []))
    return wordless.length === 0 ? undefined : `no words are on page ${wordless.join(", ")}`
  },
  "clean findings": ({ file }) => {
    if (file === undefined) return "there is no page file to read"
    const { clean, findings, more, note } = file.findings
    if (clean) return undefined
    return [
      "findings() is not clean",
      ...findings.map((each) => `${[each.code, each.node].filter(Boolean).join(" ")}: ${each.note}`),
      ...(more === undefined ? [] : [`more: ${JSON.stringify(more)}`]),
      ...(note === undefined ? [] : [note]),
    ].join("\n")
  },
}

export const readPage = async (ask: Ask, started: Started): Promise<PageRead> => {
  const listed = (await ask("airdesign_get_app_state", {})).structuredContent?.["decks"] ?? []
  const decks = (listed as readonly { readonly deck: string }[]).map(({ deck }) => deck)
  if (!decks.includes(started.deck)) return { started, decks }
  const answer = await ask("airdesign_execute", { deck: started.deck, script: readScript })
  return { started, decks, file: answer.structuredContent?.["result"] as File }
}

export const createPage = async ({ origin, cookie }: Session, deck: string, format: PageFormat): Promise<void> => {
  const response = await fetch(`${origin}${createPath}`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify(createBody(deck, format)),
  })
  const text = await response.text()
  if (!response.ok || (JSON.parse(text) as { ok?: boolean }).ok !== true)
    throw new Error(`creating a ${format} page answered ${response.status}: ${text.slice(0, 300)}`)
}

const need = (name: string): string => {
  const value = process.env[name]
  if (value === undefined || value === "") throw new Error(`${name} is not set; run this task through pnpm trial`)
  return value
}

const inRun = (file: string) => path.join(need("TRIAL_WORKSPACE"), "..", file)

const readJson = <T>(file: string) => JSON.parse(readFileSync(inRun(file), "utf8")) as T

const asker = (session: Session): Ask => {
  let id = 0
  return (name, args) => callTool(session, name, args, (id += 1))
}

const start = async (): Promise<void> => {
  const format = formatOf(need("TRIAL_BRIEF"))
  const session = readJson<Session>("session.json")
  const deck = `page${randomBytes(8).toString("hex")}`
  await createPage(session, deck, format)
  const made = await asker(session)("airdesign_execute", { deck, script: "get().size" })
  const started: Started = { deck, format, size: made.structuredContent?.["result"] as Size }
  writeFileSync(inRun("start.json"), `${JSON.stringify(started)}\n`)
  console.log(`started ${format} page ${deck}, ${sized(started.size)}`)
}

const read = async (): Promise<void> => {
  const ask = asker(readJson<Session>("session.json"))
  const page = await readPage(ask, readJson<Started>("start.json"))
  writeFileSync(inRun("page.json"), `${JSON.stringify(page, null, 2)}\n`)
  const pages = page.file?.pages.map(({ id }) => id) ?? []
  const shots = await takeShots(ask, page.started.deck, pages)
  shots.forEach((shot, at) => writeFileSync(inRun(shotFile(at)), shot))
  console.log(`${page.decks.length} file(s), ${pages.length} page(s), ${shots.length} picture(s)`)
  if (shots.length === 0 || shots.length !== pages.length) process.exitCode = 1
}

if (import.meta.main) {
  const [what = ""] = process.argv.slice(2)
  const fact = facts[what]
  if (what === "start") await start()
  else if (what === "read") await read()
  else if (fact === undefined) {
    const names = Object.keys(facts).map((name) => JSON.stringify(name))
    console.error(`usage: node page.ts ${["start", "read", ...names].join("|")}`)
    process.exitCode = 2
  } else {
    const missing = fact(readJson<PageRead>("page.json"))
    if (missing !== undefined) {
      console.log(missing)
      process.exitCode = 1
    }
  }
}
