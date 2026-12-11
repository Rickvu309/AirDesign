import { randomBytes } from "node:crypto"
import { stat } from "node:fs/promises"
import { monitorEventLoopDelay } from "node:perf_hooks"

import * as doom from "@airdesign/doom"
import { type CorpusDeck, foldToJson, privacyCorpus, seededDraw, testTheme } from "@airdesign/doom/testing"
import { block, blocks, newDeckTheme, placeholderWords } from "@airdesign/taste"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import type { JsonAsk, JsonCall } from "./aira/anthropic-transport.js"
import {
  modelChars,
  modelChunks,
  redactTemplate,
  type RedactionHost,
  type TemplateRedaction,
} from "./aira/template-redaction.js"
import { postgresInfo } from "./testing/harness.js"
import { readUsage } from "./usage/aira-ledger.js"
import { openPool } from "./index.js"

type Shaped = { readonly id: string; readonly paragraphs?: readonly (readonly string[])[]; readonly name?: string }
type Asked = { readonly texts: readonly Shaped[]; readonly names: readonly Shaped[] }

const options = { keepImages: false, once: "template", author: { kind: "person" as const, id: "template" } }
let db: ReturnType<typeof openPool>
async function account(): Promise<string> {
  const email = `redact-${randomBytes(6).toString("hex")}@example.com`
  await db.query("insert into session.account (email) values ($1)", [email])
  return email
}

beforeAll(async () => {
  db = openPool((await postgresInfo()).session, "template-redaction")
}, 60_000)

afterAll(async () => {
  await db.end()
})

const isDeckCall = (call: JsonCall): boolean => "slideOutline" in (call.schema.properties as object)

const lookalike = (part: string): string =>
  part
    .replace(/\p{Nd}/gu, (digit) => String((Number(digit) + 3) % 10))
    .replace(/[\p{L}\p{M}]/gu, (letter) => (letter === letter.toLowerCase() ? "x" : "X"))

function model(content: (asked: Asked) => unknown, deck: (slides: number) => unknown): JsonAsk & { calls: number } {
  const ask = async (call: JsonCall) => {
    ask.calls += 1
    const asked = JSON.parse(call.user) as Asked & { readonly slides?: readonly string[] }
    return isDeckCall(call) ? deck(asked.slides?.length ?? 0) : content(asked)
  }
  ask.calls = 0
  return ask
}

const followRules = (asked: Asked) => ({
  texts: asked.texts.map(({ id, paragraphs }) => ({
    id,
    paragraphs: paragraphs!.map((parts) => parts.map(lookalike)),
  })),
  names: asked.names.map(({ id }) => ({ id, name: "Placeholder layer" })),
  sensitive: [],
})

const following = model(followRules, (slides) => ({
  name: "Company update",
  tags: ["fundraising", "Halvorsen pitch", "metrics"],
  slideOutline: Array.from({ length: slides }, (_, at) => `Slide job ${String.fromCharCode(97 + at)}`),
  sensitive: [],
}))

const echoing = model(
  (asked) => ({
    texts: asked.texts.map(({ id, paragraphs }) => ({ id, paragraphs })),
    names: asked.names.map(({ id, name }) => ({ id, name })),
    sensitive: [],
  }),
  () => ({
    name: "Halvorsen Robotics Series B",
    tags: ["halvorsen", "18.4"],
    slideOutline: ["Halvorsen cover"],
    sensitive: [],
  }),
)

const host = (ask: JsonAsk | undefined, extra: Partial<RedactionHost> = {}): RedactionHost => ({
  db,
  now: () => Date.now(),
  model: ask === undefined ? undefined : { ask, key: "test-key-not-real" },
  draw: seededDraw(7),
  ...extra,
})

async function redacted(...args: Parameters<typeof redactTemplate>): Promise<TemplateRedaction> {
  const made = await redactTemplate(...args)
  if (made === "limit" || "refusal" in made) throw new Error(JSON.stringify(made))
  return made
}

function leaked(deck: CorpusDeck, redaction: TemplateRedaction): readonly string[] {
  const raw = JSON.stringify([
    foldToJson(redaction.doom),
    redaction.writes,
    redaction.name,
    redaction.tags,
    redaction.slideOutline,
  ]).toLowerCase()
  return [...deck.secrets, ...deck.assets].filter((secret) => raw.includes(secret.toLowerCase()))
}

describe("redacting a deck into a template", () => {
  for (const [label, ask] of [
    ["a model that follows the rules", following],
    ["a model that echoes the deck", echoing],
    ["no model", undefined],
  ] as const)
    for (const deck of privacyCorpus)
      it(`stores nothing confidential from ${deck.name} with ${label}`, async () => {
        const redaction = await redacted(host(ask), await account(), deck.doom, options)
        expect(leaked(deck, redaction)).toEqual([])
        expect(redaction.description).toBe("")
        expect(redaction.doom.rev).toBe(1)
      })

  it("keeps the model's placeholders, clean tags and outline, and drops a tag that names the client", async () => {
    const deck = privacyCorpus[0]!
    const redaction = await redacted(host(following), await account(), deck.doom, options)
    expect(redaction.placeholders).toBe("model")
    expect(redaction.name).toBe("Company update")
    expect(redaction.tags).toEqual(["fundraising", "metrics"])
    expect(redaction.slideOutline).toEqual(["Slide job a", "Slide job b"])
  })

  it("falls back to placeholder words and a layer outline when the model echoes the deck", async () => {
    const deck = privacyCorpus[0]!
    const redaction = await redacted(host(echoing), await account(), deck.doom, options)
    expect(redaction.name).toBe(placeholderWords.untitled)
    expect(redaction.tags).toEqual([])
    expect(redaction.slideOutline).toEqual(["Title and 1 text", "Title and 4 texts"])
  })

  it("falls back without a wait when the model fails or runs past its time box", async () => {
    const deck = privacyCorpus[1]!
    const failing: JsonAsk = async () => {
      throw new Error("overloaded")
    }
    const stalled: JsonAsk = (_call, _key, signal) =>
      new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason as Error)))
    for (const ask of [failing, stalled]) {
      const started = performance.now()
      const redaction = await redacted(host(ask, { timeBox: 50 }), await account(), deck.doom, options)
      expect(performance.now() - started).toBeLessThan(1_000)
      expect(redaction.placeholders).toBe("fallback")
      expect(leaked(deck, redaction)).toEqual([])
      expect(redaction.slideOutline).toEqual(["Title, 1 text and 2 pictures", "Title and 1 picture"])
    }
  })

  it("refuses an eleventh template within an hour per account, with or without the model", async () => {
    for (const ask of [
      model(followRules, () => ({ name: "", tags: [], slideOutline: [], sensitive: [] })),
      undefined,
    ]) {
      const one = await account()
      const deck = privacyCorpus[2]!
      const answers = []
      for (let made = 0; made < 11; made += 1) answers.push(await redactTemplate(host(ask), one, deck.doom, options))
      expect(answers.slice(0, 10).every((answer) => answer !== "limit")).toBe(true)
      expect(answers[10]).toBe("limit")
    }
  })

  it("sends the model at most its character and chunk caps and redacts the rest with placeholder words", async () => {
    const sent: number[] = []
    let deckChars = 0
    const capped: JsonAsk = async (call) => {
      const asked = JSON.parse(call.user) as Asked & { readonly name?: string; readonly slides?: readonly string[] }
      if (isDeckCall(call)) {
        deckChars = (asked.name ?? "").length + (asked.slides ?? []).join("").length
        return { name: "", tags: [], slideOutline: [], sensitive: [] }
      }
      sent.push(asked.texts.reduce((total, text) => total + (text.paragraphs ?? []).flat().join("").length, 0))
      return followRules(asked)
    }
    const long = "Kestrel quarterly volume ".repeat(80)
    const big = doom.doomFromTree({
      theme: testTheme,
      slides: Array.from({ length: 40 }, (_, at) => ({
        children: [
          {
            type: "shape" as const,
            name: `Title ${String(at)}`,
            props: {
              box: { x: 0, y: 0, w: 1600, h: 200, rotation: 0, flipH: false, flipV: false },
              role: "title" as const,
              text: {
                chars: long,
                spans: [],
                paras: [{}],
                style: "title" as const,
                resize: "fixed" as const,
                alignV: "top" as const,
              },
            },
          },
          {
            type: "shape" as const,
            name: `Text ${String(at)}`,
            props: {
              box: { x: 0, y: 0, w: 1600, h: 900, rotation: 0, flipH: false, flipV: false },
              text: {
                chars: long,
                spans: [],
                paras: [{}],
                style: "body" as const,
                resize: "fixed" as const,
                alignV: "top" as const,
              },
            },
          },
        ],
      })),
    })
    const redaction = await redacted(host(capped), await account(), big.doom, options)
    expect(sent.length).toBeLessThanOrEqual(modelChunks)
    expect(deckChars).toBeGreaterThan(0)
    expect(deckChars + sent.reduce((total, each) => total + each, 0)).toBeLessThanOrEqual(modelChars)
    expect(JSON.stringify(foldToJson(redaction.doom))).not.toContain("Kestrel")
  })

  it("redacts every corpus deck within a warm p95 under six seconds", async () => {
    const times: number[] = []
    for (let round = 0; round < 5; round += 1)
      for (const deck of privacyCorpus)
        for (const ask of [following, undefined]) {
          const started = performance.now()
          await redacted(host(ask), await account(), deck.doom, options)
          times.push(performance.now() - started)
        }
    const sorted = times.toSorted((left, right) => left - right)
    const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1]!
    console.log(
      `template redaction warm p95 ${p95.toFixed(1)} ms, max ${sorted.at(-1)!.toFixed(1)} ms over ${String(times.length)} runs`,
    )
    expect(p95).toBeLessThan(6_000)
  })

  it("never holds the main thread two seconds while it redacts a slide of long texts", async () => {
    const words = "Revenue grew 12% at acme.io in Q3. "
    const chars = words.repeat(Math.floor(7_900 / words.length))
    const slide = Array.from({ length: 100 }, (_, at) => ({
      type: "shape" as const,
      props: {
        box: { x: at * 10, y: at * 10, w: 400, h: 200, rotation: 0, flipH: false, flipV: false },
        text: doom.textFromMarkdown(`${chars}${String(at)}`, "body"),
      },
    }))
    const source = doom.doomFromTree({ theme: testTheme, slides: [{ children: slide }] }).doom
    const stall = monitorEventLoopDelay({ resolution: 10 })
    stall.enable()
    await redacted(host(undefined), await account(), source, options)
    stall.disable()
    expect(stall.max / 1e6).toBeLessThan(2_000)
  }, 300_000)

  it("rebuilds every kit chart from placeholder data, keeping none of its labels, values or drawn shares", async () => {
    const size = { w: 1920, h: 1080 }
    const charts = ["pie", "gauge", "use-of-funds", "waffle", "heat-map", "bar", "line", "area"]
    const samples = new Map(
      blocks().map(({ name, props }) => [
        name,
        Object.fromEntries(Object.entries(props).map(([key, { default: value }]) => [key, value])),
      ]),
    )
    const sourced = (sample: Readonly<Record<string, unknown>>, labels: boolean) => {
      const renamed = new Map<string, string>()
      const data = (value: unknown): unknown => {
        if (Array.isArray(value)) {
          const shares = value.every((row) => Array.isArray(row) && typeof row[1] === "number")
          const total = shares ? value.reduce((sum: number, row) => sum + (row as number[])[1]!, 0) : 0
          if (shares && Math.abs(total - 100) < 0.5) {
            const values = value.map((row) => (row as number[])[1]!).toReversed()
            return value.map((row, at) => [data((row as unknown[])[0]), values[at], ...(row as unknown[]).slice(2)])
          }
          return value.map(data)
        }
        if (typeof value === "number" && value !== 0)
          return Number.isInteger(value) ? Math.max(1, Math.round(value * 0.73)) : (Math.round(value * 73) + 0.5) / 100
        if (typeof value === "string" && labels && /^\p{L}/u.test(value)) {
          if (!renamed.has(value)) renamed.set(value, `Kestrel${String(renamed.size + 1)}`)
          return renamed.get(value)
        }
        return value
      }
      const props = Object.fromEntries(
        Object.entries(sample).map(([key, value]) => [key, Array.isArray(value) ? data(value) : value]),
      )
      return Object.fromEntries(
        Object.entries(props).map(([key, value]) => [
          key,
          typeof value === "string" ? (renamed.get(value) ?? value) : value,
        ]),
      )
    }
    const room = { w: 1400, h: 640 }
    const drawn = (name: string) => {
      for (const labels of [true, false])
        try {
          return block(name, sourced(samples.get(name)!, labels), { theme: newDeckTheme, size, room })
        } catch {
          continue
        }
      throw new Error(name)
    }
    const deck = doom.doomFromTree({
      theme: newDeckTheme,
      size,
      slides: charts.map((name) => {
        const tree = drawn(name)
        return {
          children: [
            {
              ...tree,
              props: {
                ...(tree.props as object),
                box: { x: 200, y: 200, ...room, rotation: 0, flipH: false, flipV: false },
              },
            } as doom.TreeNode,
          ],
        }
      }),
    })
    const pathsOf = (fold: doom.Doom) =>
      [...fold.nodes.values()].flatMap((node) => {
        const geometry = doom.propOf(node, "geometry")
        return geometry?.kind === "path" && geometry.d.length > 12 ? [geometry.d] : []
      })
    const sampled = new Set(
      charts.flatMap((name) =>
        pathsOf(
          doom.doomFromTree({
            theme: newDeckTheme,
            size,
            slides: [{ children: [block(name, samples.get(name), { theme: newDeckTheme, size, room })] }],
          }).doom,
        ),
      ),
    )
    const paths = pathsOf(deck.doom).filter((path) => !sampled.has(path))
    const plottedOf = (fold: doom.Doom) =>
      [...fold.nodes.values()].flatMap((node) => {
        const plot = doom.propOf(node, "plot")
        return [plot?.x, plot?.y].flat().filter((value): value is number => typeof value === "number")
      })
    const sampledPlots = new Set(
      charts.flatMap((name) =>
        plottedOf(
          doom.doomFromTree({
            theme: newDeckTheme,
            size,
            slides: [{ children: [block(name, samples.get(name), { theme: newDeckTheme, size, room })] }],
          }).doom,
        ),
      ),
    )
    const plotted = plottedOf(deck.doom).filter((value) => !sampledPlots.has(value) && String(value).length >= 4)
    expect(paths.length).toBeGreaterThan(3)
    const redaction = await redacted(host(undefined, { cpu: () => 0 }), await account(), deck.doom, options)
    const raw = JSON.stringify([foldToJson(redaction.doom), redaction.writes])
    expect(raw).not.toContain("Kestrel")
    expect(raw).not.toContain("origin")
    for (const path of paths) expect(raw).not.toContain(path)
    for (const value of plotted)
      expect(raw).not.toMatch(new RegExp(`[:\\[,]${String(value).replace(".", "\\.")}[,\\]}]`))
    const slides = doom.slidesOf(redaction.doom)
    expect(slides).toHaveLength(charts.length)
    for (const slide of slides) expect(doom.descendantsOf(redaction.doom, slide.id).length).toBeGreaterThan(2)
  }, 120_000)
})

describe("the model spend of making a template", () => {
  const counting = () => {
    const asked: JsonCall[] = []
    const ask: JsonAsk = async (call, key, signal) => {
      asked.push(call)
      return following(call, key, signal)
    }
    return { ask, asked }
  }
  const tight = (limits: { readonly allowance: number; readonly ceiling?: number }) => ({
    countries: false,
    ...limits,
  })

  it("counts every template's model asks in the account's Aira week, at no more than they could cost", async () => {
    const one = await account()
    const model = counting()
    const at = Date.now()
    for (let made = 0; made < 10; made += 1)
      await redacted(host(model.ask, { now: () => at }), one, privacyCorpus[made % 2]!.doom, options)
    const most = model.asked.reduce(
      (total, call) =>
        total +
        (doom.bytesOf(call.system) + doom.bytesOf(call.user) + doom.bytesOf(JSON.stringify(call.schema))) * 2_000 +
        call.max_tokens * 10_000,
      0,
    )
    const used = (await readUsage(db, one, at)).used * 1e9
    expect(model.asked.length).toBeGreaterThanOrEqual(20)
    expect(used).toBeGreaterThan(0)
    expect(used).toBeLessThanOrEqual(most)
    expect((await readUsage(db, await account(), at)).used).toBe(0)
  })

  it("makes nothing and asks the model nothing past this week's allowance, and says when it resets", async () => {
    const model = counting()
    const at = Date.UTC(2026, 11, 10, 6)
    const answer = await redactTemplate(
      {
        ...host(model.ask, { now: () => at }),
        model: { ask: model.ask, key: "test-key-not-real", limits: tight({ allowance: 1 }) },
      },
      await account(),
      privacyCorpus[0]!.doom,
      options,
    )
    expect(answer).toEqual({ refusal: "allowance", resets: "2026-12-14T00:00:00.000Z" })
    expect(model.asked).toEqual([])
  })

  it("makes nothing and asks the model nothing past the shared ceiling", async () => {
    const model = counting()
    const answer = await redactTemplate(
      {
        ...host(model.ask),
        model: { ask: model.ask, key: "test-key-not-real", limits: tight({ allowance: 4e9, ceiling: 1 }) },
      },
      await account(),
      privacyCorpus[0]!.doom,
      options,
    )
    expect(answer).toMatchObject({ refusal: "allowance" })
    expect(model.asked).toEqual([])
  })

  it("makes one template at a time per account, and lets another account make one meanwhile", async () => {
    let open = 0
    let most = 0
    let together = 0
    const held: (() => void)[] = []
    const gated: JsonAsk = async (call, key, signal) => {
      open += 1
      most = Math.max(most, open)
      if (together === 0) await new Promise((resolve) => setTimeout(resolve, 50))
      else if (open < together) await new Promise<void>((resolve) => held.push(resolve))
      else for (const release of held.splice(0)) release()
      open -= 1
      return following(call, key, signal)
    }
    const deck = privacyCorpus[1]!.doom
    const asksEach = 2
    const one = await account()
    await Promise.all([1, 2, 3].map(() => redacted(host(gated), one, deck, options)))
    expect(most).toBe(asksEach)
    most = 0
    together = 2 * asksEach
    await Promise.all([await account(), await account()].map((each) => redacted(host(gated), each, deck, options)))
    expect(most).toBe(2 * asksEach)
  })
})

describe("template making beside other work on the thread", () => {
  it("runs one long step of any account's making between two answers to other requests", async () => {
    const order: string[] = []
    const makers = await Promise.all([1, 2].map(() => account()))
    const cpu = (who: string) => {
      let now = 0
      return () => {
        if (order.at(-1) !== who) order.push(who)
        return (now += 120)
      }
    }
    let making = true
    const probing = Promise.all(
      [1, 2, 3, 4].map(async () => {
        while (making) {
          await stat(".")
          if (order.at(-1) !== "answer") order.push("answer")
        }
      }),
    )
    await Promise.all(
      makers.map((each) => redacted(host(undefined, { cpu: cpu(each) }), each, privacyCorpus[1]!.doom, options)),
    )
    making = false
    await probing
    const between = order
      .join(" ")
      .split("answer")
      .map((stretch) => new Set(stretch.trim().split(" ").filter(Boolean)).size)
    expect(Math.max(...between)).toBe(1)
  }, 120_000)
})
