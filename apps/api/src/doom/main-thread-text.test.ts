import * as doom from "@airdesign/doom"
import { foldToJson } from "@airdesign/doom/testing"
import { blocks } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { pageIcons } from "../platform/site-icons.js"
import { agentOn, box, deck } from "./testing/heavy-slides.js"

const bound = 2_000

const raw = (chars: string) => ({
  type: "shape" as const,
  props: {
    box: box(100, 100, 1700, 800),
    text: {
      chars,
      spans: [],
      paras: [{}],
      style: "body" as const,
      resize: "height" as const,
      alignV: "top" as const,
    },
  },
})

const timed = async <T>(work: () => Promise<T>) => {
  const before = process.threadCpuUsage()
  const result = await work()
  const { user, system } = process.threadCpuUsage(before)
  return { result, ms: (user + system) / 1000 }
}

const cpuMs = (work: () => unknown) => {
  const before = process.threadCpuUsage()
  work()
  const { user, system } = process.threadCpuUsage(before)
  return (user + system) / 1000
}

const doubling = (most: number, steps: number, work: (size: number) => unknown) => {
  for (let step = steps; step >= 0; step -= 1) {
    const size = Math.floor(most / 2 ** step)
    expect(
      cpuMs(() => work(size)),
      `at ${String(size)}`,
    ).toBeLessThan(bound)
  }
}

const svgWith = (head: string, tail: string, fill: string) => (size: number) =>
  doom.acceptedMedia(new TextEncoder().encode(`${head}${fill.repeat(Math.floor(size / fill.length))}${tail}`))

type Stored = {
  readonly nodes: Record<string, Record<string, unknown> & { text?: { chars: string } }>
  readonly revs: Record<string, Record<string, number>>
}

function unmarkedWith(fold: doom.Doom, from: string, to: string): doom.Doom {
  const json = JSON.parse(JSON.stringify(foldToJson(fold))) as Stored
  for (const [node, props] of Object.entries(json.nodes)) {
    delete props.hand
    json.revs[node] = Object.fromEntries(
      Object.entries(json.revs[node] ?? {}).filter(([key]) => doom.cellOf(key)?.kind !== "mark"),
    )
    if (props.text !== undefined && props.text.chars.replace(/\u00a0/gu, " ") === from)
      props.text = { ...props.text, chars: to }
  }
  const read = doom.readFold(json)
  if (read === undefined) throw new Error("the planted deck did not open")
  return read
}

describe("text a person or agent writes cannot hold the main thread", () => {
  it("answers findings on a slide whose text repeats an opened bracket and a placeholder word", async () => {
    const { run } = await agentOn(() => deck([raw("[TBD ".repeat(1_600))]))
    expect((await timed(() => run("findings()"))).ms).toBeLessThan(bound)
  }, 120_000)

  it("answers an edit that writes 40 texts of long runs of spaces", async () => {
    const { run } = await agentOn(() => deck([]))
    const script = `const s = get().slides[0]; const t = "a" + " ".repeat(7_990) + "b"; for (let at = 0; at < 40; at += 1) insert({ kind: "text", parent: s, text: t, box: { x: 100, y: 100, w: 1700, h: 800 } })`
    expect((await timed(() => run(script))).ms).toBeLessThan(bound)
  }, 120_000)

  it("answers an update of an unmarked block whose saved text holds chains of numbers", async () => {
    const chains = (ones: number) => Array(3).fill(Array(ones).fill("1").join(".")).join(" ")
    const drawn = `${chains(15)}, y`
    const { run, decks } = await agentOn(() => deck([]))
    const block = (
      await run(`insert({ kind: "block", block: "callout-box", parent: get().slides[0], note: "${drawn}" })`)
    ).result as string
    const [id, fold] = [...decks][0]!
    decks.set(id, unmarkedWith(fold, drawn, `${chains(20)} \u00b7 x`))
    expect((await timed(() => run(`update({ target: "${block}", props: { label: "Note" } })`))).ms).toBeLessThan(bound)
  }, 120_000)

  const gap = " ".repeat(7_900)
  type Props = Record<string, unknown>
  const lines = (props: Props, field: string, write: (line: Props) => Props) =>
    (props[field] as readonly Props[]).map(write)
  const spaced: Record<string, (props: Props) => Props> = {
    "cost-benefit": (props) => ({
      benefits: lines(props, "benefits", (line) => ({ ...line, range: `${String(line.amount)}${gap}x` })),
      costs: lines(props, "costs", (line) => ({ ...line, range: `${String(line.amount)}${gap}x` })),
    }),
    "data-partitioning": (props) => ({
      hot: [],
      ranges: lines(props, "ranges", (range) => ({ ...range, label: `${String(range.label)}${gap}-x` })),
    }),
    "system-context": (props) => ({
      neighbours: lines(props, "neighbours", (each) => ({ ...each, interaction: `Uses${gap}books in` })),
    }),
  }

  it.for(Object.entries(spaced))(
    "answers an insert of %s whose texts hold long runs of spaces",
    { timeout: 120_000 },
    async ([name, change]) => {
      const props = Object.fromEntries(
        Object.entries(blocks().find((each) => each.name === name)!.props).map(([key, { default: value }]) => [
          key,
          value,
        ]),
      )
      const { run } = await agentOn(() => deck([]))
      const fields = JSON.stringify({ ...props, ...change(props) })
      const script = `insert({ kind: "block", block: "${name}", parent: get().slides[0], ...${fields} })`
      expect((await timed(() => run(script).catch(() => undefined))).ms).toBeLessThan(bound)
    },
  )

  it("answers a failed script of 25,000 lines that each start with a parenthesis", async () => {
    const { run } = await agentOn(() => deck([]))
    for (let lines = 1_562; lines <= 25_000; lines *= 2) {
      const { result, ms } = await timed(() => run(`{${"\n(a)".repeat(lines - 1)}`).catch(String))
      expect(result).toContain("Nothing landed")
      expect(ms, `at ${String(lines)} lines`).toBeLessThan(bound)
    }
  }, 300_000)
})

describe("bytes from a picture or a site cannot hold the main thread", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"'
  const most = doom.limits.svgBytes - 200

  it.for([
    ["a width of digits", `${svg} viewBox="0 0 1 1" width="`, '!"/>', "1"],
    ["a width of spaces", `${svg} viewBox="0 0 1 1" width="1`, '!"/>', " "],
    ["a fill of words", `${svg} width="1" height="1" fill="`, '"/>', "a-"],
    ["a style sheet of rules", `${svg} width="1" height="1"><style>`, "</style></svg>", "@a"],
    ["a style sheet of letters", `${svg} width="1" height="1"><style>`, "</style></svg>", "a"],
    ["a style sheet of opened comments", `${svg} width="1" height="1"><style>`, "</style></svg>", "/*"],
  ] as const)("cleans a picture with %s up to its limit", { timeout: 300_000 }, ([, head, tail, fill]) => {
    doubling(most, 6, svgWith(head, tail, fill))
  })

  const half = (size: number, unit: string) => unit.repeat(Math.floor(size / 2 / unit.length))
  it.for([
    [
      "a long path whose fill names a picture many times",
      (size: number) =>
        `${svg} width="10" height="10"><path d="M0 0${half(size, " 0")}" fill="${half(size, "url(#z)")}"/></svg>`,
    ],
    [
      "a long path whose classes each take a sheet's picture",
      (size: number) =>
        `${svg} width="10" height="10"><style>.a{fill:url(#z)}</style><path class="${half(size, "a ")}" d="M0 0${half(size, " 0")}"/></svg>`,
    ],
  ] as const)("cleans %s up to its limit", { timeout: 300_000 }, ([, made]) => {
    doubling(most, 6, (size) => doom.acceptedMedia(new TextEncoder().encode(made(size))))
  })

  it.for([
    ["opened link tags", "<link", ""],
    ["one link tag of attributes", "<link", ' rel="'],
    ["link tags with long sizes", '<link rel="icon" href="/a.png" sizes="', "1"],
  ] as const)("reads a site page of %s up to its limit", { timeout: 300_000 }, ([, open, unit]) => {
    const base = new URL("https://example.test/")
    doubling(600_000, 6, (size) =>
      pageIcons(
        unit === ""
          ? open.repeat(Math.floor(size / open.length))
          : `${open}${unit.repeat(Math.floor(size / unit.length))}`,
        base,
      ),
    )
  })
})
