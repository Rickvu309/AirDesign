import { type Color, resolveColor } from "@airdesign/doom"
import {
  BlockPropertyError,
  type LayoutFrame,
  type TemplateNode,
  choice,
  columnFrame,
  counts,
  drawBlock,
  keysOf,
  list,
  number,
  originBox,
  pick,
  plotFrame,
  reference,
  rows,
  text,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import {
  chartHeader,
  digitsOf,
  lit,
  shown,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
} from "../../../families/charts/index.js"
import {
  type Item,
  type Laid,
  type Side,
  type Tone,
  cubeCaps as caps,
  cubeFacts as f,
  layBars,
  layPart,
  layPicture,
  layRing,
  layWord,
  pathLayers,
  pictureTones,
  piecesOf,
  projected,
  shadowLoops,
  viewOf,
} from "../../../families/cubes/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const shapes = ["bars", "ring", "part", "word", "picture"] as const
const whole = counts({ percent: 100, count: 7, of: 10 })
const shapeOf = { word: "word", picture: "picture", count: "part", total: "part" } as const
const spread: readonly Tone[] = ["accent2", "accent3", "accent4", "accent5", "accent6"]

type Given = {
  readonly shape: (typeof shapes)[number]
  readonly items: readonly (readonly [string, number | null])[]
  readonly focus: string | null
  readonly suffix: string
  readonly count: number | null
  readonly total: number | null
  readonly word: string
  readonly picture: readonly string[]
  readonly turn: number
}
type Room = { readonly w: number; readonly h: number }
type Named = { readonly name: string; readonly value: string; readonly tone: Tone; readonly strong: boolean }

function shareOf(share: number): string {
  const percent = Math.round(share * whole.percent)
  if (share > 0 && percent === 0) return "<1%"
  if (share < 1 && percent === whole.percent) return ">99%"
  return `${String(percent)}%`
}

function noteOf(shares: readonly number[]): string {
  const rounded = shares.map((share) => Math.round(share * whole.percent))
  const total = rounded.reduce((sum, percent) => sum + percent, 0)
  const tiny = shares.filter((share, at) => share > 0 && rounded[at] === 0).length
  const nearly = shares.filter((share, at) => share < 1 && rounded[at] === whole.percent).length
  if (total === whole.percent || (total - nearly < whole.percent && total + tiny > whole.percent)) return ""
  return tiny + nearly > 0
    ? "Shares may not add up to 100% because of rounding."
    : `Shares add up to ${String(total)}% because of rounding.`
}

function itemsOf({ shape, items, focus: chosen, suffix }: Given) {
  if (items.length > caps.items)
    throw new BlockPropertyError(
      "items",
      `cubes: ${String(items.length)} items are more than the ${String(caps.items)} that cubes hold. Combine the smallest as Other, or use a bar block`,
    )
  const colours = caps.ring - (chosen === "" ? 1 : 0)
  if (shape === "ring" && items.length > colours)
    throw new BlockPropertyError(
      "items",
      `cubes: a ring holds ${String(colours)} parts that can be told apart. Combine the smallest as Other`,
    )
  const missing = items.find(([, value]) => value === null || value < 0)
  if (missing !== undefined)
    throw new BlockPropertyError(
      "items",
      `cubes: give ${JSON.stringify(missing[0])} a value of 0 or more. Show gaps and negative values in a bar block`,
    )
  const sum = items.reduce((total, [, value]) => total + value!, 0)
  if (sum === 0) throw new BlockPropertyError("items", "cubes: give at least one item a value above 0")
  const { focus } = lit("cubes", items, chosen, "largest")
  const digits = digitsOf(items.map(([, value]) => value))
  let next = 0
  const made = items.map(([name, value]) => {
    const strong = name === focus
    const tone: Tone = strong ? "lit" : shape === "bars" ? "quiet" : spread[next++ % spread.length]!
    const share = shareOf(value! / sum)
    return { name, amount: value!, value: shape === "ring" ? share : shown(value!, digits, suffix), tone, strong }
  })
  return {
    note: shape === "ring" ? noteOf(made.map(({ amount }) => amount / sum)) : "",
    named: made.map(({ name, value, tone, strong }): Named => ({ name, value, tone, strong })),
    items: made.map(({ name, amount, tone }): Item => ({ name, value: amount, tone })),
  }
}

function laidOf(given: Given, { w, h }: Room): { readonly laid: Laid; readonly named: readonly Named[] } {
  const { shape, count, total, word, picture } = given
  if (shape === "bars" || shape === "ring") {
    const { items, named } = itemsOf(given)
    return { laid: shape === "bars" ? layBars(items, w / h) : layRing(items), named }
  }
  if (shape === "part") {
    if (total === null || !Number.isInteger(total) || total < 2 || total > caps.total)
      throw new BlockPropertyError("total", `cubes: give total as a whole number from 2 to ${String(caps.total)}`)
    if (count === null || !Number.isInteger(count) || count < 0 || count > total)
      throw new BlockPropertyError("count", `cubes: give count as a whole number from 0 to ${String(total)}`)
    return { laid: layPart(count, total, w / h), named: [] }
  }
  if (shape === "word") {
    const letters = [...word.trim()].length
    if (letters === 0 || letters > caps.word)
      throw new BlockPropertyError("word", `cubes: give word 1 to ${String(caps.word)} letters or figures`)
    const laid = layWord(word.trim())
    if (laid === undefined)
      throw new BlockPropertyError(
        "word",
        `cubes: ${JSON.stringify(word)} has a letter cubes cannot build. Use Latin letters, with or without accents, figures and $ € £ % & + - / . , : ! ?`,
      )
    return { laid, named: [] }
  }
  const wide = Math.max(0, ...picture.map((row) => row.length))
  if (wide > caps.wide || picture.length > caps.tall)
    throw new BlockPropertyError(
      "picture",
      `cubes: draw the picture in at most ${String(caps.tall)} rows of ${String(caps.wide)} letters`,
    )
  const odd = [...picture.join("")].find((cell) => cell !== "." && pictureTones[cell] === undefined)
  if (odd !== undefined)
    throw new BlockPropertyError(
      "picture",
      `cubes: ${JSON.stringify(odd)} is no colour. Use 1 to 6 for the accents, k for text, w for the page, g for grey and . for empty`,
    )
  const laid = layPicture(picture)
  if (laid.cubes.length === 0) throw new BlockPropertyError("picture", "cubes: give picture at least one filled cell")
  return { laid, named: [] }
}

function colorOf(kit: Kit, tone: Tone, side: Side): Color {
  const shade =
    side === "front" ? 0 : kit.number(side === "top" ? "{sizing.cubes.face.top}" : "{sizing.cubes.face.side}")
  if (tone === "quiet")
    return {
      var: "text2",
      tint: kit.number(kit.lightOnDark ? "{sizing.cubes.quiet.dark}" : "{sizing.cubes.quiet.light}") + shade,
    }
  const color = tone === "lit" ? "accent1" : tone === "ink" ? "text" : tone === "paper" ? "background2" : tone
  return shade === 0 ? { var: color } : { var: color, tint: shade }
}

function placed(given: Given, kit: Kit, { w, h }: Room) {
  const { laid, named } = laidOf(given, { w, h })
  const gap = kit.number("{space.100}")
  const line = Math.ceil(kit.labelSize("M", "body2").h)
  const [bars, ring] = [given.shape === "bars", given.shape === "ring"]
  const key = ring ? Math.ceil(w * kit.number("{sizing.cubes.key.w}")) : 0
  const seen = (foot: number) => viewOf(laid, given.turn, { w: w - key, h: Math.max(line, h - foot) })
  if (!bars) {
    const view = seen(0)
    return { laid, named, key, line, gap, slot: 0, foot: 0, view: { ...view, dx: view.dx + key } }
  }
  const slotOf = (view: ReturnType<typeof viewOf>) => {
    const xs = laid.spots.map((spot) => projected(view, spot)[0])
    return Math.min(w, ...xs.slice(1).map((x, at) => x - xs[at]!)) - gap
  }
  const footOf = (slot: number) =>
    line + Math.max(...named.map(({ name }) => Math.ceil(kit.labelSize(name, "body2", slot).h))) + gap * 2
  const slot = slotOf(seen(footOf(slotOf(seen(line * 2)))))
  const foot = footOf(slot)
  const view = seen(foot)
  return { laid, named, key, line, gap, slot: Math.min(slot, slotOf(view)), foot, view }
}

const fixed = { w: "fixed", h: "fixed" } as const

function labels(given: Given, kit: Kit, room: Room): readonly TemplateNode[] {
  const { laid, named, key, line, gap, slot, foot, view } = placed(given, kit, room)
  const { w, h } = room
  const keys = keysOf(named.map(({ name }) => name))
  const write = (name: string, said: string, strong: boolean, align: "center" | "left", box: readonly number[]) =>
    kit.part(
      "label",
      { name, text: said, size: "body2", align, emphasis: strong ? "emphasised" : "default" },
      {
        box: { ...originBox(box[2]!, line), x: box[0]!, y: box[1]! },
        absolute: true,
        sizing: { w: "fixed", h: "hug" },
      },
    )
  if (given.shape === "bars")
    return laid.spots.flatMap((spot, at) => {
      const { name, value, strong } = named[at]!
      const x = Math.min(w - slot, Math.max(0, projected(view, spot)[0] - slot / 2))
      return [
        write(`Value: ${keys[at]!}`, `**${value}**`, strong, "center", [x, h - foot + gap * 2, slot]),
        write(`Name: ${keys[at]!}`, name, strong, "center", [x, h - foot + gap * 2 + line, slot]),
      ]
    })
  const step = line + gap * 2
  const top = (h - step * named.length) / 2
  const { note } = itemsOf(given)
  const noted = note === "" ? [] : [write("Note", note, false, "left", [0, top + step * named.length + gap, key - gap])]
  const swatches = named.flatMap(({ name, value, tone, strong }, at) => [
    drawBlock({
      type: "shape",
      name: `Swatch: ${keys[at]!}`,
      props: {
        box: {
          ...originBox(line / 2, line / 2),
          x: 0,
          y: top + step * at + (line - line / 2) / 2,
        },
        absolute: true,
        sizing: fixed,
        geometry: { kind: "rect" },
        fills: [{ kind: "solid", color: colorOf(kit, tone, "front") }],
      },
    }),
    write(`Part: ${keys[at]!}`, `**${value}** ${name}`, strong, "left", [line, top + step * at, key - line - gap]),
  ])
  return [...swatches, ...noted]
}

function drawing(given: Given, kit: Kit, room: Room): readonly TemplateNode[] {
  const { laid, view } = placed(given, kit, room)
  const shadow = shadowLoops(laid.cubes).map((loop) => ({
    points: loop.map((spot) => projected(view, spot)),
    closed: true,
  }))
  return [
    ...pathLayers(
      "Shadow",
      shadow,
      { fills: [{ kind: "solid", color: { var: "text" }, opacity: "{opacity.100}" }] },
      room.h,
    ),
    ...piecesOf(laid.cubes, view).flatMap(({ tone, side, faces, seams }, at) => [
      ...pathLayers(
        `Cubes ${String(at + 1)}`,
        faces.map((points) => ({ points, closed: true })),
        { fills: [{ kind: "solid", color: colorOf(kit, tone, side) }] },
        room.h,
      ),
      ...pathLayers(
        `Seams ${String(at + 1)}`,
        seams.map((points) => ({ points, closed: false })),
        {
          fills: [],
          strokes: [{ kind: "solid", color: { var: "background" }, opacity: "{opacity.400}" }],
          stroke: { weight: "{stroke.hairline}", align: "center", dash: "solid" },
        },
        room.h,
      ),
    ]),
  ]
}

const tones: readonly Tone[] = [
  "lit",
  "quiet",
  "ink",
  "paper",
  "accent1",
  "accent2",
  "accent3",
  "accent4",
  "accent5",
  "accent6",
]

function checkInput(raw: unknown): void {
  if (typeof raw !== "object" || raw === null) return
  const given = raw as Readonly<Record<string, unknown>>
  if (given["shape"] !== undefined) return
  for (const [field, shape] of Object.entries(shapeOf))
    if (given[field] !== undefined)
      throw new BlockPropertyError(
        field,
        `cubes: give shape ${JSON.stringify(shape)} with ${field}. Without a shape, cubes draw items as bars`,
      )
}

export const cubes = defineBlock({
  name: "cubes",
  evidence: ["A share or count out of a whole"],
  layout: "plot",
  purpose: "3D cubes as bars, a ring, a word or a picture, live in Present.",
  guidance: [
    "Use it for one moment a room should remember: the figure, the word or the thing the slide is about. A bar, pie or KPI block reads better for close comparison and for more than one on a slide.",
    `shape bars stands up to ${String(caps.items)} amounts side by side, each rounded to whole cubes with its value written below, ring shows shares of one whole, part lights count of total, such as 7 of 10, word builds up to ${String(caps.word)} letters or figures, accents included, and picture draws a thing from rows of letters. Give only the fields the shape uses.`,
    `picture is up to ${String(caps.tall)} rows of ${String(caps.wide)} letters: 1 to 6 the deck's accents, k its text colour, w a pale page tone, g grey and . empty. Draw one clear side or front view that fills the grid in two to four colours, such as a cat's face or a rocket. The accents are the deck's own and may be close to each other, so a flag or a logo needs a real picture.`,
    "In Present the cubes fly in and build it. The presenter turns it by dragging and knocks it over with a click; it builds itself again. A slide after it that also has cubes takes the same cubes with it. PDF, PowerPoint and pictures show it finished.",
  ].join("\n\n"),
  minimum: { w: "{sizing.cubes.minimum.w}", h: "{sizing.cubes.minimum.h}" },
  props: {
    title: text("", titleMeaning),
    subtitle: text("", `${subtitleMeaning}, such as Orders per week, thousands`),
    shape: choice(shapes, "bars"),
    items: rows([
      ["March", 12],
      ["April", 18],
      ["May", 27],
      ["June", 44],
    ]),
    focus: pick(
      'the item the title is about, drawn in the accent; leave it out to light the largest item, or give "" for none',
    ),
    suffix: text("", suffixMeaning),
    count: reference(whole.count, "for part: how many of total are lit"),
    total: reference(whole.of, `for part: the whole, 2 to ${String(caps.total)}`),
    word: text("Hello", `for word: 1 to ${String(caps.word)} letters or figures, spaces counted, accents allowed`),
    picture: list(
      text("", "a row of letters"),
      [
        "..11...11..",
        ".1111.1111.",
        "11ww1111111",
        "11w11111111",
        "11111111111",
        ".111111111.",
        "..1111111..",
        "...11111...",
        "....111....",
        ".....1.....",
      ],
      caps.tall,
      `for picture: up to ${String(caps.tall)} rows, each up to ${String(caps.wide)} letters: 1 to 6 accents, k text, w pale, g grey, . empty`,
    ),
    turn: number(
      f.turn,
      `degrees the cubes are turned, -${String(f.turnLimit)} to ${String(f.turnLimit)}`,
      (value) => Math.abs(value) <= f.turnLimit,
    ),
  },
  checkInput,
  variants: [],
  advice: "Show fewer items, or use a bar block.",
  fitWidth: true,
  fitHeight: true,
  build: ({ title, subtitle, ...given }, kit, _form, width, height): LayoutFrame => {
    const w = width ?? kit.number("{layout.region.body.w}")
    const gap = kit.number("{gap.group}")
    const header = { title: title.trim(), subtitle: subtitle.trim() }
    const bare = header.title === "" && header.subtitle === ""
    const used =
      (header.title === "" ? 0 : Math.ceil(kit.labelSize(`**${header.title}**`, "body", w).h)) +
      (header.subtitle === "" ? 0 : Math.ceil(kit.labelSize(header.subtitle, "body2", w).h)) +
      (bare ? 0 : gap)
    const tall = height ?? kit.number("{layout.region.body.h}")
    const h = Math.max(kit.number("{sizing.cubes.minimum.h}") / 2, tall - used)
    const plot = drawBlock(
      plotFrame(
        "Cubes",
        {
          box: originBox(w, h),
          sizing: fixed,
          x: { kind: "linear", min: 0, max: w },
          y: { kind: "linear", min: 0, max: h },
        },
        [...drawing(given, kit, { w, h }), ...labels(given, kit, { w, h })],
      ),
    )
    return columnFrame(
      "Cubes block",
      { box: originBox(w, tall), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}", align: "top-left" },
      bare ? [plot] : [chartHeader(header, kit), plot],
    )
  },
  sketch: ({ title: _title, subtitle: _subtitle, ...given }, kit, theme, { w, h }) => {
    const { laid, view } = placed(given, kit, { w, h })
    const hex = (color: Color) => resolveColor(color, theme)
    return {
      pieces: [],
      camera: { azimuth: view.turn, elevation: view.tilt },
      apart: 0,
      cubes: {
        cubes: laid.cubes,
        view,
        shear: f.shadowShear,
        seam: {
          color: hex({ var: "background" }),
          opacity: kit.number("{opacity.400}"),
          weight: kit.number("{stroke.hairline}"),
        },
        shadow: { color: hex({ var: "text" }), opacity: kit.number("{opacity.100}"), weight: 0 },
        tones: Object.fromEntries(
          tones.map((tone) => [
            tone,
            [hex(colorOf(kit, tone, "front")), hex(colorOf(kit, tone, "top")), hex(colorOf(kit, tone, "left"))],
          ]),
        ),
      },
    }
  },
})
