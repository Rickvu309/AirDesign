import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { beforeAll, describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const markdown = guide("figure")?.markdown ?? ""
const studio = guide("studio")?.markdown ?? ""
const light = guide("studio-light")?.markdown ?? ""
const page = (name: string) => `${guide(`studio-${name}`)?.markdown ?? ""}\n`
const host: DeckHost = {
  ...memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom),
  screenshots: async (_deck, _fold, slides) => new Map(slides.map((slide) => [slide, "QUFB"])),
}
let calls = 0
const next = () => `figure${String((calls += 1))}`

async function newDeck() {
  const session = { agent: "figure-guide", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  expect(created.ok, JSON.stringify(created.fields)).toBe(true)
  return (script: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script }, { ...session, once: next() }, host)
}

async function run(script: string) {
  const send = await newDeck()
  return send(script)
}

type Part = Readonly<Record<string, unknown>>
const lit: Part = { name: "Plate", kind: "box", tone: "lit", at: [0, 0, 0], size: [40, 40, 4] }
const post = (name: string, x: number): Part => ({
  name,
  kind: "cylinder",
  tone: "structure",
  at: [x, 0, 4],
  radius: 2,
  height: 10,
})
const posts = (count: number, name = (at: number) => `Post ${String(at + 1)}`) =>
  Array.from({ length: count }, (_, at) => post(name(at), at * 5))
const knurls = (count: number) =>
  Array.from({ length: count }, (_, at) => ({
    name: `Grip ${String(at + 1)}`,
    kind: "knurl",
    tone: "base",
    on: "Post 1",
    count: 120,
  }))

const refused: readonly (readonly [string, Readonly<Record<string, unknown>>])[] = [
  ["no parts", { parts: [] }],
  ["parts not a list", { parts: "box" }],
  ["a part not an object", { parts: [lit, 5] }],
  ["too many parts", { parts: [lit, ...posts(200)] }],
  [
    "too many bytes",
    {
      parts: [
        lit,
        ...Array.from({ length: 190 }, (_, at) => ({
          ...post(`Post ${String(at).padStart(30, "0")}`, 0),
          at: [at * 5 + 0.123456789, 0.123456789, 4.123456789],
          radius: 2.123456789,
          height: 10.123456789,
        })),
      ],
    },
  ],
  ["an unknown kind", { parts: [lit, { ...post("Cone", 0), kind: "cone" }] }],
  ["a key the kind does not read", { parts: [lit, { ...post("Post", 0), size: [1, 1, 1] }] }],
  ["a number out of bounds", { parts: [lit, { ...post("Post", 0), radius: 0 }] }],
  [
    "a count that is not whole",
    { parts: [lit, post("Post 1", 0), { name: "Grip", kind: "knurl", tone: "base", on: "Post 1", count: 4.5 }] },
  ],
  ["a place of two numbers", { parts: [lit, { ...post("Post", 0), at: [0, 0] }] }],
  ["an unknown tone", { parts: [lit, { ...post("Post", 0), tone: "accent" }] }],
  [
    "an unknown axis",
    { parts: [lit, { name: "Rod", kind: "rod", tone: "base", at: [0, 0, 8], axis: "z", length: 4, radius: 1 }] },
  ],
  ["a bad name", { parts: [lit, post("<b>", 0)] }],
  ["a camera too low", { parts: [lit], camera: { azimuth: 40, elevation: 5 } }],
  ["a camera key it does not read", { parts: [lit], camera: { azimuth: 40, elevation: 30, zoom: 2 } }],
  ["a pose past 1", { parts: [lit], pose: { apart: 2 } }],
  [
    "too many groups",
    { parts: [lit], groups: Array.from({ length: 33 }, (_, at) => ({ name: `G${String(at)}`, apart: [0, 0, 1] })) },
  ],
  ["a group not an object", { parts: [lit], groups: [5] }],
  ["a group key it does not read", { parts: [lit], groups: [{ name: "Top", apart: [0, 0, 1], spin: 1 }] }],
  [
    "two groups of one name",
    {
      parts: [lit],
      groups: [
        { name: "Top", apart: [0, 0, 1] },
        { name: "Top", apart: [0, 0, 2] },
      ],
    },
  ],
  ["a group not listed", { parts: [lit, { ...post("Post", 0), group: "Top" }] }],
  ["two parts of one name", { parts: [lit, post("Post", 0), post("Post", 10)] }],
  ["no part lit", { parts: [{ ...lit, tone: "base" }] }],
  ["two parts lit", { parts: [lit, { ...post("Post", 0), tone: "lit" }] }],
  [
    "a detail on no solid",
    { parts: [lit, { name: "Ring", kind: "ring", tone: "base", on: "Nothing", at: [0, 0, 4], radius: 3 }] },
  ],
  ["a knurl on a box", { parts: [lit, { name: "Grip", kind: "knurl", tone: "base", on: "Plate", count: 12 }] }],
  [
    "a detail in another group",
    {
      parts: [
        lit,
        post("Post 1", 0),
        { name: "Ring", kind: "ring", tone: "base", on: "Post 1", at: [0, 0, 14], radius: 1, group: "Top" },
      ],
      groups: [{ name: "Top", apart: [0, 0, 1] }],
    },
  ],
  [
    "too many dots",
    {
      parts: [
        lit,
        { name: "Vents", kind: "dots", tone: "base", on: "Plate", at: [1, 1, 4], columns: 30, rows: 30, gap: 1 },
      ],
    },
  ],
  ["too many lines", { parts: [lit, post("Post 1", 0), ...knurls(21)] }],
  ["two solids that share volume", { parts: [lit, { ...post("Post", 10), at: [10, 10, 2] }] }],
]

describe("the figure guide", () => {
  it("names the studio page in its first lines, and the studio page holds the studio reference with room to grow", () => {
    expect(markdown.split("\n").slice(0, 4).join("\n")).toContain('airdesign_read_skill({ name: "studio" })')
    expect(markdown).toContain("about 75 KB")
    expect(markdown).not.toContain("## Render a product")
    expect(studio).toContain("## Draw a detailed component")
    expect(studio).toContain("## Frame and check")
    for (const name of ["shapes", "forms", "machined", "materials", "light", "explain"]) {
      expect(studio).toContain(`- \`studio-${name}\`: `)
      expect(page(name), name).toContain("These notes extend `studio`. Read that first.")
    }
  })

  it("teaches the shipping loop before the field sample, inside half the skill cap", () => {
    expect(Buffer.byteLength(studio)).toBeLessThanOrEqual(12_000)
    const at = studio.indexOf("## Reach a figure worth shipping")
    expect(at).toBeGreaterThanOrEqual(0)
    expect(at).toBeLessThan(studio.indexOf("## Draw a detailed component"))
    const section = studio.slice(at, studio.indexOf("## Draw a detailed component"))
    for (const line of ["`study`", "`products`", "sweep", "`problems`", "screenshot", "before its finish"]) {
      expect(section, line).toContain(line)
    }
    expect(section).not.toContain("—")
    expect(section).not.toContain("·")
  })

  it(
    "cuts the shell and gives the decisive part its teeth from the shipping loop",
    { timeout: scriptLimits.ms },
    async () => {
      const section = studio.split("## Reach a figure worth shipping")[1]?.split("\n## ")[0] ?? ""
      const script = /\n```\n([\s\S]*?)\n```\n/.exec(section)?.[1]
      expect(script).toBeDefined()
      const send = await newDeck()
      const made = await send(`
        const slide=insert({kind:"slide"});
        insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Steel",finish:"steel"}]},parts:[
          {name:"Shell",material:"Steel",shape:{kind:"cylinder",radius:18,height:24,segments:48}},
          {name:"Tooth",material:"Steel",at:[0,31.5,0],shape:{kind:"cylinder",radius:4,height:8,segments:24}}
        ]});
      `)
      expect(made.ok, JSON.stringify(made.fields).slice(0, 600)).toBe(true)
      const edited = await send(`const target = ${JSON.stringify(made.fields.result)};\n${script!}`)
      expect(edited.ok, JSON.stringify(edited.fields).slice(0, 800)).toBe(true)
      expect(edited.fields.result).toEqual([])
      const saved = await send(`
        const p=get({target:${JSON.stringify(made.fields.result)}}).origin.props;
        const shell=p.parts.find(part=>part.name==="Shell").shape;
        const tooth=p.parts.find(part=>part.name==="Tooth").shape;
        [shell.sweep, tooth.kind, tooth.teeth, p.camera, p.pins]
      `)
      expect(saved.fields.result).toEqual([
        220,
        "gear",
        16,
        { azimuth: 24, elevation: 16 },
        [{ on: "Tooth", label: "Meshing teeth" }],
      ])
    },
  )

  describe("the studio bearing", () => {
    const section = studio.split("## Draw a detailed component")[1]?.split("\n## ")[0] ?? ""
    const examples = [...section.matchAll(/\n```\n([\s\S]*?)\n```\n/g)].map((match) => match[1]!)
    let inspect: Awaited<ReturnType<typeof newDeck>>

    beforeAll(async () => {
      expect(examples).toHaveLength(2)
      const send = await newDeck()
      const made = await send(examples[0]!)
      expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
      expect(made.fields.problems).toEqual([])
      inspect = (script) => send(`const target = ${JSON.stringify(made.fields.result)};\n${script}`)
    }, 2 * scriptLimits.ms)

    it("keeps both labels on the saved figure", async () => {
      const answer = await inspect("get({target}).origin.props.pins")
      expect(answer.fields.result).toEqual([
        { on: "Outer race", label: "Outer race" },
        { on: "Balls", label: "Rolling elements" },
      ])
    })

    it("cuts open only the outer race in a later agent call", { timeout: 2 * scriptLimits.ms }, async () => {
      const answer = await inspect(`${examples[1]}
;get({target}).origin.props.parts.map(p=>[p.name,p.shape.sweep??360])`)
      expect(answer.ok, JSON.stringify(answer.fields).slice(0, 600)).toBe(true)
      expect(answer.fields.problems).toEqual([])
      expect(answer.fields.result).toEqual([
        ["Outer race", 270],
        ["Inner race", 360],
        ["Balls", 360],
      ])
    })

    it(
      "frames the balls through the lens the guide names, in a later agent call",
      { timeout: 2 * scriptLimits.ms },
      async () => {
        for (const field of ["lens", "target", "zoom", "aperture", "focus"]) expect(markdown).toContain(`\`${field}\``)
        const answer = await inspect(
          `update({target,props:{camera:{...get({target}).origin.props.camera,lens:85,target:"Balls",aperture:4,focus:"Balls"}}});\nget({target}).origin.props.camera`,
        )
        expect(answer.ok, JSON.stringify(answer.fields).slice(0, 600)).toBe(true)
        expect(answer.fields.problems).toEqual([])
        expect(answer.fields.result).toEqual({
          azimuth: 35,
          elevation: 42,
          lens: 85,
          target: "Balls",
          aperture: 4,
          focus: "Balls",
        })
      },
    )
  })

  it("shows two poses of a machine across slides with a crossfade", { timeout: scriptLimits.ms }, async () => {
    const script = /\n```\n([\s\S]*?)\n```\n/.exec(page("explain").split("## Explain across slides")[1] ?? "")?.[1]
    const send = await newDeck()
    const made = await send(script!)
    expect(made.ok, JSON.stringify(made.fields).slice(0, 600)).toBe(true)
    expect(made.fields.problems).toEqual([])
    const saved = await send(
      `const b=get({target:${JSON.stringify(made.fields.result)}});[get().layers.includes("transition=smartMove/400"),b.origin.props.pose]`,
    )
    expect(saved.fields.result, JSON.stringify(saved.fields).slice(0, 600)).toEqual([
      true,
      { apart: 0, parts: [{ on: "Rotor", offset: [0, 0, 36] }] },
    ])
  })

  it(
    "draws the glass bottle from the guide with a shaped body and ground shadow",
    { timeout: scriptLimits.ms },
    async () => {
      const script = /\n```\n([\s\S]*?)\n```\n/.exec(page("shapes").split("## Render a product")[1] ?? "")?.[1]
      expect(script).toBeDefined()
      const send = await newDeck()
      const made = await send(script!)
      expect(made.ok, JSON.stringify(made.fields).slice(0, 600)).toBe(true)
      expect(made.fields.problems).toEqual([])
      const saved = await send(
        `const p = get({target:${JSON.stringify(made.fields.result)}}).origin.props; [p.parts[0].shape.kind,p.studio.materials[0].finish,p.studio.ground,p.studio.materials[1].pattern]`,
      )
      expect(saved.fields.result).toEqual(["loft", "glass", 0.5, { kind: "knurl", pitch: 0.8, bump: 0.7 }])
    },
  )

  it(
    "lights the bottle from the studio-light page and saves its environment",
    { timeout: scriptLimits.ms },
    async () => {
      expect(studio).toContain("- `studio-light`: ")
      const script = /\n```\n([\s\S]*?)\n```/.exec(light)?.[1]
      expect(script).toBeDefined()
      const send = await newDeck()
      const made = await send(script!)
      expect(made.ok, JSON.stringify(made.fields).slice(0, 600)).toBe(true)
      expect(made.fields.problems).toEqual([])
      const saved = await send(`get({target:${JSON.stringify(made.fields.result)}}).origin.props.studio.environment`)
      expect(saved.fields.result).toEqual({
        preset: "dark",
        rotation: 25,
        intensity: 1.25,
        lights: [{ direction: [1, -0.4, 0.8], color: testTheme.colors.accent4, intensity: 4, size: 0.32 }],
      })
    },
  )

  it("draws the soft form from the studio page as a subdivided cage", { timeout: scriptLimits.ms }, async () => {
    const script = /\n```\n([\s\S]*?)\n```\n/.exec(page("forms").split("## Subdivide a mesh")[1] ?? "")?.[1]
    expect(script).toBeDefined()
    const send = await newDeck()
    const made = await send(script!)
    expect(made.ok, JSON.stringify(made.fields).slice(0, 600)).toBe(true)
    expect(made.fields.problems).toEqual([])
    const saved = await send(
      `const s = get({target:${JSON.stringify(made.fields.result)}}).origin.props.parts[0].shape; [s.kind,s.subdivide,s.creases.length]`,
    )
    expect(saved.fields.result).toEqual(["mesh", 3, 4])
  })

  it("sculpts the pear from the studio page as one smooth skin", { timeout: scriptLimits.ms }, async () => {
    const script = /\n```\n([\s\S]*?)\n```\n/.exec(page("forms").split("## Sculpt an organic form")[1] ?? "")?.[1]
    expect(script).toBeDefined()
    const send = await newDeck()
    const made = await send(script!)
    expect(made.ok, JSON.stringify(made.fields).slice(0, 600)).toBe(true)
    expect(made.fields.problems).toEqual([])
    const saved = await send(
      `get({target:${JSON.stringify(made.fields.result)}}).origin.props.parts.map(p=>[p.shape.kind,p.shape.primitives.length])`,
    )
    expect(saved.fields.result).toEqual([
      ["sculpt", 3],
      ["sculpt", 1],
    ])
  })

  it("draws the gear pair and bolted joint from the guide", { timeout: scriptLimits.ms }, async () => {
    const script = /\n```\n([\s\S]*?)\n```\n/.exec(page("machined").split("## Gears and fasteners")[1] ?? "")?.[1]
    expect(script).toBeDefined()
    const send = await newDeck()
    const made = await send(script!)
    expect(made.ok, JSON.stringify(made.fields).slice(0, 600)).toBe(true)
    expect(made.fields.problems).toEqual([])
    const saved = await send(
      `get({target:${JSON.stringify(made.fields.result)}}).origin.props.parts.map(p => p.shape.form ?? p.shape.kind)`,
    )
    expect(saved.fields.result).toEqual(["gear", "gear", "hex bolt", "hex nut"])
  })

  it(
    "draws the planetary set from the guide with a sun, three planets and a ring",
    { timeout: scriptLimits.ms },
    async () => {
      const script = /\n```\n([\s\S]*?)\n```\n/.exec(
        page("machined").split("## Planetary and bevel sets")[1] ?? "",
      )?.[1]
      expect(script).toBeDefined()
      const send = await newDeck()
      const made = await send(script!)
      expect(made.ok, JSON.stringify(made.fields).slice(0, 600)).toBe(true)
      expect(made.fields.problems).toEqual([])
      const saved = await send(
        `get({target:${JSON.stringify(made.fields.result)}}).origin.props.parts.map(p => [p.shape.form ?? "spur", p.shape.teeth, p.repeat?.count ?? 1])`,
      )
      expect(saved.fields.result).toEqual([
        ["spur", 12, 1],
        ["spur", 18, 3],
        ["internal", 48, 1],
      ])
    },
  )

  it(
    "cuts the machined plate from the guide with a pocket, four holes and a cross bore",
    { timeout: scriptLimits.ms },
    async () => {
      const script = /\n```\n([\s\S]*?)\n```\n/.exec(page("machined").split("## Cut holes and pockets")[1] ?? "")?.[1]
      expect(script).toBeDefined()
      const send = await newDeck()
      const made = await send(script!)
      expect(made.ok, JSON.stringify(made.fields).slice(0, 600)).toBe(true)
      expect(made.fields.problems).toEqual([])
      const saved = await send(
        `const s = get({target:${JSON.stringify(made.fields.result)}}).origin.props.parts[0].shape; [s.kind,s.op,s.shapes.length]`,
      )
      expect(saved.fields.result).toEqual(["boolean", "subtract", 7])
    },
  )

  it(
    "prints the guide's label on its bottle and keeps the print when read back",
    { timeout: scriptLimits.ms },
    async () => {
      const script = /\n```\n([\s\S]*?)\n```\n/.exec(page("materials").split("## Print on a part")[1] ?? "")?.[1]
      expect(script).toBeDefined()
      const send = await newDeck()
      const made = await send(script!)
      expect(made.ok, JSON.stringify(made.fields).slice(0, 600)).toBe(true)
      expect(made.fields.problems).toEqual([])
      const saved = await send(
        `get({target:${JSON.stringify(made.fields.result)}}).origin.props.parts[0].print.map(p=>[p.text,p.wrap,p.font])`,
      )
      expect(saved.fields.result).toEqual([["Cold Brew", "z", "Source Serif 4"]])
    },
  )

  it("draws its worked example as sent, a machine of 30 or more parts with one lit", async () => {
    const example = /\n```\n([\s\S]*?)\n```\n/.exec(markdown.split("## A worked example")[1] ?? "")?.[1]
    expect(example, "the worked example holds a code block").toBeDefined()
    const answer = await run(
      `${example!}\n;[figure.parts.length, figure.parts.filter((each) => each.tone === "lit" && each.kind !== "arrow").length]`,
    )
    expect(answer.ok, JSON.stringify(answer.fields).slice(0, 600)).toBe(true)
    expect(answer.fields.problems).toEqual([])
    const [parts, litParts] = answer.fields.result as readonly number[]
    expect(parts).toBeGreaterThanOrEqual(30)
    expect(litParts).toBe(1)
  })

  const study = guide("study")?.markdown ?? ""
  const models = [
    "heart",
    "brain",
    "eye",
    "hip",
    "cell",
    "flower",
    "volcano",
    "strata",
    "motor",
    "transformer",
    "optics",
  ]
  it.each(models)("draws every label in the %s study recipe", { timeout: 2 * scriptLimits.ms }, async (model) => {
    const name = `study-${model}`
    expect(studio).toContain("`study`")
    expect(study).toContain(name)
    const page = guide(name)
    expect(page?.listed).toBe(false)
    expect(page?.files[0]?.size).toBeLessThanOrEqual(12_000)
    const script = /\n```\n([\s\S]*?)\n```/.exec(page!.markdown)?.[1]
    expect(script).toBeDefined()
    const send = await newDeck()
    const made = await send(script!)
    expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
    expect(made.fields.problems).toEqual([])
    const saved = await send(`
      const figure = get({target:${JSON.stringify(made.fields.result)}});
      const labels = figure.origin.props.pins.map(pin => pin.label);
      [labels.sort(), figure.nodes.map(node => node.text).filter(Boolean).sort()]
    `)
    expect(saved.ok, JSON.stringify(saved.fields).slice(0, 900)).toBe(true)
    const [labels, visible] = saved.fields.result as string[][]
    expect(labels!.length).toBeGreaterThanOrEqual(3)
    expect(visible).toEqual(labels)
  })

  const products = guide("products")?.markdown ?? ""
  const recipes = ["camera", "watch", "phone", "earbuds", "sneaker", "chair", "espresso", "lamp"]
  it.each(recipes)("draws every label in the %s product recipe", { timeout: scriptLimits.ms }, async (model) => {
    const name = `product-${model}`
    expect(studio).toContain("`products`")
    expect(products).toContain(name)
    const page = guide(name)
    expect(page?.listed).toBe(false)
    expect(page?.files[0]?.size).toBeLessThanOrEqual(12_000)
    const script = /\n```\n([\s\S]*?)\n```/.exec(page!.markdown)?.[1]
    expect(script).toBeDefined()
    const send = await newDeck()
    const made = await send(script!)
    expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
    expect(made.fields.problems).toEqual([])
    const saved = await send(`
      const figure = get({target:${JSON.stringify(made.fields.result)}});
      const labels = figure.origin.props.pins.map(pin => pin.label);
      [labels.sort(), figure.nodes.map(node => node.text).filter(Boolean).sort()]
    `)
    expect(saved.ok, JSON.stringify(saved.fields).slice(0, 900)).toBe(true)
    const [labels, visible] = saved.fields.result as string[][]
    expect(labels!.length).toBeGreaterThanOrEqual(3)
    expect(visible).toEqual(labels)
  })

  const section = markdown.split("## When it refuses")[1]?.split("\n## ")[0] ?? ""
  const phrases = [...section.matchAll(/\*\*([^*]+?):?\*\*/g)].map(([, phrase]) => phrase!.replace(/:$/, ""))

  it.each(refused)("names what to do when the block refuses %s", async (_case, props) => {
    const answer = await run(`findings(${JSON.stringify({ kind: "block", block: "figure", ...props })})`)
    const note = String((answer.fields.result as { refuses?: { note?: unknown } } | undefined)?.refuses?.note ?? "")
    expect(note, JSON.stringify(answer.fields).slice(0, 400)).toMatch(/^figure: |must be a list/)
    expect(
      phrases.filter((phrase) => note.includes(phrase)),
      note,
    ).not.toEqual([])
  })
})
