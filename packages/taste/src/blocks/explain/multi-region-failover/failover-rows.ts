import { type ColorVar, type NodeId, type TextStyleName, textFromMarkdown } from "@airdesign/doom"
import type { Child, LayoutFrame, Place, TemplateNode, TemplateProps } from "../../../tree/index.js"
import { counts, drawBlock, keysOf } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import type { ZoneLink, ZonePart } from "../../../families/zones/index.js"

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type State = "path" | "plain" | "lost"
type Anatomy = "beside" | "below"

export type FailoverSizes = {
  readonly tile: number
  readonly tileMost: number
  readonly tileMid: number
  readonly tileLeast: number
  readonly posterTile: number
  readonly textGap: number
  readonly textMost: number
  readonly textSteps: readonly number[]
  readonly slack: number
  readonly share: number
  readonly head: number
  readonly symbol: number
  readonly symbolWeight: number
  readonly outline: number
  readonly lostOutline: number
  readonly outlineWeight: number
  readonly failed: number
  readonly statusInset: number
  readonly statusGap: number
  readonly clear: number
  readonly pad: number
  readonly tab: number
  readonly status: number
  readonly regionGap: number
  readonly ordinary: number
  readonly lit: number
  readonly end: number
}

const fixed = { w: "fixed", h: "fixed" } as const
const splitting = counts({ words: 3 })
const place = (box: Rect): Place => ({ box: { ...box, rotation: 0, flipH: false, flipV: false }, sizing: fixed })
const zoneOf = ({ zone }: ZonePart) => zone?.trim() ?? ""

const symbols: readonly (readonly [RegExp, string])[] = [
  [/front-door|balanc|gateway|cdn|cloudfront|route-?53|dns|traffic|elb|nginx/iu, "network"],
  [/aks|eks|gke|kubernetes|k8s|container|ecs|fargate|cloud-run/iu, "container"],
  [/sql|database|rds|aurora|cosmos|dynamo|postgres|mysql|spanner|mongo|redis|cache/iu, "database"],
  [/blob|storage|s3|backup|archive|bucket/iu, "archive"],
  [/queue|bus|sqs|sns|kafka|pubsub|event|rabbit/iu, "mail"],
  [/vm|compute|ec2|server|function|lambda|virtual/iu, "server"],
]

export function symbolOf({ icon = "", type }: ZonePart): string {
  const given = icon.trim()
  if (given !== "") return given.includes("/") ? given : `lucide/${given}`
  return `lucide/${symbols.find(([pattern]) => pattern.test(`${given} ${type}`))?.[1] ?? "box"}`
}

const paint = (color: ColorVar, opacity = 1) => ({ kind: "solid" as const, color: { var: color }, opacity })

function surface(name: string, box: Rect, look: TemplateProps, children: readonly Child[]): Child {
  const props: TemplateProps = { ...place(box), layout: { mode: "none" }, ...look }
  return drawBlock({ type: "frame", name, props, children: children as readonly TemplateNode[] })
}

function icon(name: string, symbol: string, box: Rect, color: ColorVar, weight: number): Child {
  const props: TemplateProps = {
    ...place(box),
    geometry: { kind: "icon", name: symbol.includes("/") ? symbol : `lucide/${symbol}` },
    strokes: [paint(color)],
    ...(symbol.startsWith("lucide/") || !symbol.includes("/")
      ? { stroke: { weight, align: "center", dash: "solid" } }
      : {}),
  }
  return drawBlock({ type: "shape", name, props })
}

type Words = { readonly name: string; readonly role: string; readonly tech: string }

const wordsOf = ({ name, does, type, technology }: ZonePart): Words => ({
  name: name.trim(),
  role: does.trim(),
  tech: [...new Set([type.trim(), technology.trim()].filter((word) => word !== ""))].join(", "),
})

type Measured = { readonly w: number; readonly h: number; readonly lines: readonly (readonly [string, number])[] }

function measured(words: Words, most: number, slack: number, share: number, kit: Kit): Measured {
  const rows: (readonly [string, string, TextStyleName])[] = [
    ["name", `**${words.name}**`, "body"],
    ...(words.role === "" ? [] : [["role", words.role, "caption"] as const]),
    ...(words.tech === "" ? [] : [["tech", words.tech, "caption"] as const]),
  ]
  const sizes = rows.map(([, text, style]) => {
    const wide = kit.labelSize(text, style)
    return wide.w <= most ? wide : kit.labelSize(text, style, most)
  })
  return {
    w: Math.ceil(Math.max(...sizes.map(({ w }) => w)) * (1 + share)) + slack,
    h: Math.ceil(sizes.reduce((sum, { h }) => sum + h, 0)),
    lines: rows.map(([row], at) => [row, Math.ceil(sizes[at]!.h)] as const),
  }
}

type Spot = {
  readonly part: ZonePart
  readonly key: string
  readonly column: number
  readonly region: number
  readonly row: number
}

export type FailoverInput = {
  readonly parts: readonly ZonePart[]
  readonly regions: readonly [string, string]
  readonly status: readonly [readonly string[], readonly string[]]
  readonly links: readonly ZoneLink[]
  readonly path: readonly string[]
  readonly room: { readonly w: number; readonly h: number }
  readonly prefer: readonly Anatomy[]
  readonly sizes: FailoverSizes
  readonly refuse: (field: string, note: string) => never
}

function saysLines(says: string, split: boolean): readonly string[] {
  const words = says
    .trim()
    .split(/\s+/u)
    .filter((word) => word !== "")
  if (words.length === 0) return []
  if (!split || words.length < splitting.words) return [words.join(" ")]
  const half = words.join(" ").length / 2
  const cut = words
    .map((_, at) => at)
    .slice(1)
    .reduce((best, at) =>
      Math.abs(words.slice(0, at).join(" ").length - half) < Math.abs(words.slice(0, best).join(" ").length - half)
        ? at
        : best,
    )
  return [words.slice(0, cut).join(" "), words.slice(cut).join(" ")]
}

export function failoverRows(input: FailoverInput, kit: Kit): LayoutFrame {
  const { parts, regions, links, path, room, prefer, sizes, refuse } = input
  const global = parts.filter((part) => zoneOf(part) === "")
  const regional = parts.filter((part) => zoneOf(part) !== "")
  const tiers = [...new Set(regional.map(({ layer }) => layer.trim()))]
  const keys = new Map(parts.map(({ name }, at) => [name, keysOf(parts.map((each) => each.name))[at]!]))
  const rowsIn = (region: string) =>
    Math.max(
      1,
      ...tiers.map((tier) => regional.filter((part) => zoneOf(part) === region && part.layer.trim() === tier).length),
    )
  const depth = Math.max(...regions.map(rowsIn))
  const spots: Spot[] = regions.flatMap((region, at) =>
    tiers.flatMap((tier, column) =>
      regional
        .filter((part) => zoneOf(part) === region && part.layer.trim() === tier)
        .sort((a, b) => Number(path.includes(b.name)) - Number(path.includes(a.name)))
        .map((part, row) => ({ part, key: keys.get(part.name)!, column: column + 1, region: at, row })),
    ),
  )
  const switchFirst = [...global].sort((a, b) => Number(path.includes(b.name)) - Number(path.includes(a.name)))
  const lanes = Array.from({ length: depth }, (_, row) => [
    [1, row],
    [0, row],
  ]).flat() as [number, number][]
  for (const [at, part] of switchFirst.entries()) {
    const [region, row] =
      lanes[at] ?? refuse("elements", `put at most ${String(2 * depth)} traffic switches outside the regions`)
    spots.push({ part, key: keys.get(part.name)!, column: 0, region, row })
  }
  const spotPart = (name: string) => parts.find((part) => part.name === name)!
  const lost = new Set(regional.filter((part) => zoneOf(part) === regions[0]).map(({ name }) => name))
  const onPath = ({ from, to }: ZoneLink) => path.some((name, at) => name === to && path[at - 1] === from)
  const stateOf = (name: string): State => (path.includes(name) ? "path" : lost.has(name) ? "lost" : "plain")
  const copies = (link: ZoneLink) => lost.has(link.from) && !lost.has(link.to) && zoneOf(spotPart(link.to)) !== ""
  const lineState = (link: ZoneLink): State =>
    onPath(link) ? "path" : copies(link) ? "plain" : lost.has(link.from) || lost.has(link.to) ? "lost" : "plain"

  const crossH = Math.max(
    0,
    ...links
      .filter(
        ({ from, to }) =>
          zoneOf(spotPart(from)) !== "" &&
          zoneOf(spotPart(to)) !== "" &&
          zoneOf(spotPart(from)) !== zoneOf(spotPart(to)),
      )
      .map(({ says = "", over }) =>
        Math.ceil(kit.labelSize([says.trim(), over.trim()].filter((line) => line !== "").join("\n"), "caption").h),
      ),
  )
  const baseGap = Math.max(sizes.regionGap, crossH + sizes.clear - sizes.tab)
  const attempt = ([anatomy, tile, most, split]: readonly [Anatomy, number, number, boolean]) => {
    const words = new Map(
      spots.map(({ part }) => [part.name, measured(wordsOf(part), most, sizes.slack, sizes.share, kit)]),
    )
    const footprint = (name: string) => {
      const text = words.get(name)!
      return anatomy === "beside"
        ? { w: tile + sizes.textGap + text.w, h: Math.max(tile, text.h) }
        : { w: Math.max(tile, text.w), h: tile + sizes.textGap + text.h }
    }
    const columns = tiers.length + 1
    const widths = Array.from({ length: columns }, (_, column) =>
      Math.max(0, ...spots.filter((spot) => spot.column === column).map(({ part }) => footprint(part.name).w)),
    )
    const rowHeight = Math.max(...spots.map(({ part }) => footprint(part.name).h))
    const columnOf = new Map(spots.map((spot) => [spot.part.name, spot]))
    const labelWidth = ({ says = "", over }: ZoneLink) =>
      Math.ceil(
        Math.max(
          ...saysLines(says, split).map((line) => kit.labelSize(`**${line}**`, "caption").w),
          over.trim() === "" ? 0 : kit.labelSize(over.trim(), "caption").w,
        ),
      )
    const gaps = Array.from({ length: columns - 1 }, (_, at) => {
      const crossing = links.filter(({ from, to }) => {
        const a = columnOf.get(from)?.column
        const b = columnOf.get(to)?.column
        return a !== undefined && b !== undefined && Math.min(a, b) === at && Math.max(a, b) === at + 1
      })
      const widest = Math.max(0, ...crossing.map(labelWidth))
      return widest + 2 * sizes.clear + sizes.head + (at === 0 ? sizes.pad : 0)
    })
    const used = widths.reduce((sum, w) => sum + w, 0) + gaps.reduce((sum, w) => sum + w, 0) + sizes.pad
    const fieldH = 2 * sizes.pad + depth * rowHeight + (depth - 1) * sizes.pad
    const height = 2 * (sizes.tab + fieldH) + baseGap
    return { anatomy, tile, split, words, footprint, widths, rowHeight, gaps, used, fieldH, height }
  }
  const tiles = (anatomy: Anatomy) =>
    anatomy === "beside" ? [sizes.tileMost, sizes.tileMid, sizes.tile, sizes.tileLeast] : [sizes.posterTile]
  const tried = prefer.flatMap((anatomy) =>
    tiles(anatomy).flatMap((tile) =>
      [false, ...sizes.textSteps.map(() => true)].map((split, at) =>
        attempt([anatomy, tile, at === 0 ? sizes.textMost : sizes.textSteps[at - 1]!, split] as const),
      ),
    ),
  )
  const narrowest = Math.ceil(Math.min(...tried.map(({ used }) => used)))
  const lowest = Math.ceil(Math.min(...tried.filter(({ used }) => used <= room.w).map(({ height }) => height)))
  const chosen =
    tried.find(({ used, height }) => used <= room.w && height <= room.h) ??
    (narrowest > room.w
      ? refuse("box.w", `give the diagram a box at least ${String(narrowest)} px wide`)
      : refuse("box.h", `give the diagram a box at least ${String(lowest)} px tall`))
  const { anatomy, tile, split, words, footprint, widths, rowHeight, gaps, used, fieldH, height } = chosen
  const spare = (room.w - used) / gaps.length
  const xs: number[] = []
  widths.reduce((x, w, at) => {
    xs.push(x)
    return x + w + (gaps[at] ?? 0) + spare
  }, 0)
  const fieldX = xs[1]! - sizes.pad
  const width = room.w
  const sideWords = (link: ZoneLink) =>
    [saysLines(link.says ?? "", split).join("\n"), link.over.trim()].filter((words) => words !== "")
  const tight = links
    .filter(({ from, to }) => {
      const a = spots.find((spot) => spot.part.name === from)
      const b = spots.find((spot) => spot.part.name === to)
      return a !== undefined && b !== undefined && a.column > 0 && a.column === b.column && a.region !== b.region
    })
    .flatMap((link) => {
      const column = spots.find((spot) => spot.part.name === link.to)!.column
      const x = xs[column]! + (anatomy === "beside" ? tile / 2 : widths[column]! / 2)
      const side = sideWords(link)
      const wide = Math.ceil(Math.max(...side.map((words) => kit.labelSize(words, "caption").w))) + sizes.slack
      const regionTab =
        sizes.statusInset + sizes.status + sizes.statusGap + kit.labelSize(regions[1], "label").w + sizes.clear
      const left = room.w - x - sizes.clear < Math.min(wide, sizes.textSteps.at(-1)!)
      return left && regionTab > x - fieldX - 2 * sizes.clear - wide
        ? [Math.ceil(kit.labelSize(side.join("\n"), "caption").h) + 2 * sizes.clear]
        : []
    })
  const roomy = Math.max(baseGap, Math.min(2 * sizes.regionGap, baseGap + (room.h - height)))
  const regionGap = Math.max(roomy, ...tight)
  const above = tight.length > 0
  const regionTop = (region: number) => region * (sizes.tab + fieldH + regionGap)
  const centreY = (region: number, row: number) =>
    regionTop(region) + sizes.tab + sizes.pad + row * (rowHeight + sizes.pad) + rowHeight / 2

  const service = (spot: Spot, origin: { readonly x: number; readonly y: number }): Child => {
    const { part, key, column, region, row } = spot
    const state = stateOf(part.name)
    const size = footprint(part.name)
    const text = words.get(part.name)!
    const cy = centreY(region, row)
    const x = xs[column]! + (anatomy === "below" ? (widths[column]! - size.w) / 2 : 0)
    const box = {
      x: x - origin.x,
      y: (anatomy === "beside" ? cy - size.h / 2 : cy - rowHeight / 2) - origin.y,
      w: size.w,
      h: size.h,
    }
    const tileBox =
      anatomy === "beside"
        ? { x: 0, y: (size.h - tile) / 2, w: tile, h: tile }
        : { x: (size.w - tile) / 2, y: 0, w: tile, h: tile }
    const glyph = Math.round(tile * sizes.symbol)
    const ink: ColorVar = state === "path" ? "background" : state === "lost" ? "text2" : "text"
    const textX = anatomy === "beside" ? tile + sizes.textGap : 0
    const textY = anatomy === "beside" ? (size.h - text.h) / 2 : tile + sizes.textGap
    const shown = wordsOf(part)
    const lines = text.lines.map(([row]) =>
      kit.part(
        "label",
        {
          name: `${key} ${row}`,
          text: row === "name" ? shown.name : row === "role" ? shown.role : shown.tech,
          size: row === "name" ? "heading-compact" : "caption",
          align: anatomy === "beside" ? "left" : "center",
          emphasis: row === "tech" || state === "lost" ? "muted" : "default",
        },
        { sizing: { w: "fill", h: "hug" } },
      ),
    )
    const textW = anatomy === "beside" ? text.w : size.w
    return {
      type: "frame",
      name: key,
      props: { ...place(box), layout: { mode: "none" } },
      children: [
        surface(
          `${key} tile`,
          tileBox,
          {
            radius: "{radius.card}",
            fills: [paint(state === "path" ? "text" : "background")],
            ...(state === "path"
              ? {}
              : {
                  strokes: [paint("text2", state === "lost" ? sizes.lostOutline : sizes.outline)],
                  stroke: { weight: sizes.outlineWeight, align: "inside", dash: "solid" },
                }),
          },
          [
            icon(
              `${key} symbol`,
              symbolOf(part),
              { x: (tile - glyph) / 2, y: (tile - glyph) / 2, w: glyph, h: glyph },
              ink,
              sizes.symbolWeight,
            ),
          ],
        ),
        {
          type: "frame",
          name: `${key} words`,
          props: {
            box: { x: textX, y: textY, w: textW, h: text.h, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed", h: "hug" },
            layout: {
              mode: "column",
              gap: 0,
              padding: { t: 0, r: 0, b: 0, l: 0 },
              align: anatomy === "beside" ? "top-left" : "top-center",
            },
          },
          children: lines,
        },
      ],
    }
  }

  const fields = regions.map((region, at) => {
    const top = regionTop(at)
    const alive = at === 1
    const statusX = sizes.statusInset
    const tabOf = (said: string) => {
      const words = kit.labelSize(said, "label")
      return { said, words, tabW: Math.ceil(statusX + sizes.status + sizes.statusGap + words.w + sizes.clear) }
    }
    const crossed = Math.min(
      Infinity,
      ...links
        .filter(({ from, to }) => {
          const a = spots.find((spot) => spot.part.name === from)
          const b = spots.find((spot) => spot.part.name === to)
          return a !== undefined && b !== undefined && a.column > 0 && a.column === b.column && a.region !== b.region
        })
        .map(({ to, says = "", over }) => {
          const column = spots.find((spot) => spot.part.name === to)!.column
          const x = xs[column]! + (anatomy === "beside" ? tile / 2 : widths[column]! / 2)
          const wide =
            Math.ceil(Math.max(kit.labelSize(says.trim(), "caption").w, kit.labelSize(over.trim(), "caption").w)) +
            sizes.slack
          return width - x - sizes.clear >= Math.min(wide, sizes.textSteps.at(-1)!)
            ? x - fieldX - sizes.end
            : x - fieldX - 2 * sizes.clear - wide
        }),
    )
    const fieldW = width - fieldX
    const limit = at === 1 ? Math.min(crossed, fieldW) : fieldW
    const { said, words, tabW } =
      [...input.status[at]!, region].map(tabOf).find((tab) => tab.tabW <= limit) ?? tabOf(region)
    if (tabW > fieldW) refuse("primary", `give ${region} a shorter region name`)
    const origin = { x: fieldX, y: top + sizes.tab }
    const headingX = statusX + sizes.status + sizes.statusGap
    return [
      surface(
        `${region} tab`,
        { x: fieldX, y: top, w: tabW, h: sizes.tab },
        { radius: "{radius.card}", fills: [paint("background2")] },
        [
          icon(
            `${region} status`,
            alive ? "circle-check" : "circle-x",
            { x: statusX, y: (sizes.tab - sizes.status) / 2, w: sizes.status, h: sizes.status },
            alive ? "accent1" : "text2",
            2,
          ),
          kit.part(
            "label",
            { name: `${region} heading`, text: said, size: "small", emphasis: alive ? "emphasised" : "muted" },
            {
              box: {
                x: headingX,
                y: (sizes.tab - words.h) / 2,
                w: tabW - headingX,
                h: words.h,
                rotation: 0,
                flipH: false,
                flipV: false,
              },
              sizing: { w: "fixed", h: "hug" },
            },
          ),
        ],
      ),
      surface(
        region,
        { x: fieldX, y: top + sizes.tab, w: fieldW, h: fieldH },
        { radius: "{radius.card}", fills: [paint("background2")] },
        spots.filter((spot) => spot.column > 0 && spot.region === at).map((spot) => service(spot, origin)),
      ),
    ]
  })

  const spotOf = new Map(spots.map((spot) => [spot.part.name, spot]))
  const tileCentre = ({ column, region, row }: Spot) => ({
    x: xs[column]! + (anatomy === "beside" ? tile / 2 : widths[column]! / 2),
    y: anatomy === "beside" ? centreY(region, row) : centreY(region, row) - rowHeight / 2 + tile / 2,
  })
  const alongBend = (from: Spot, to: Spot) => {
    const a = tileCentre(from)
    const b = tileCentre(to)
    const rise = Math.abs(a.y - b.y) - tile / 2
    const run = Math.max(0, b.x - tile / 2 - sizes.end - a.x)
    return (rise + run / 2) / (rise + run)
  }
  const lineKeys = keysOf(links.map(({ from, to }) => `${from} to ${to}`))
  const arrows = links.flatMap((link, at): Child[] => {
    const from = spotOf.get(link.from)!
    const to = spotOf.get(link.to)!
    const state = lineState(link)
    const across = from.column === to.column
    const level = from.region === to.region && from.row === to.row
    const rising = to.region < from.region || (to.region === from.region && to.row < from.row)
    const end = (name: string, site: "t" | "r" | "b" | "l") => ({ node: name as NodeId, site })
    const below = (key: string) => (anatomy === "beside" ? `${key} tile` : key)
    const [start, finish] = across
      ? rising
        ? [end(`${from.key} tile`, "t"), end(below(to.key), "b")]
        : [end(below(from.key), "b"), end(`${to.key} tile`, "t")]
      : level
        ? [end(anatomy === "beside" ? from.key : `${from.key} tile`, "r"), end(`${to.key} tile`, "l")]
        : [end(rising ? `${from.key} tile` : below(from.key), rising ? "t" : "b"), end(`${to.key} tile`, "l")]
    const says = saysLines(link.says ?? "", split).join("\n")
    const over = link.over.trim()
    const chars = [says, over].filter((line) => line !== "").join("\n")
    const lit = state === "path"
    const color: ColorVar = lit ? "accent1" : "text2"
    const words = textFromMarkdown(chars, "caption")
    const props: TemplateProps = {
      ...(chars === "" || across
        ? {}
        : {
            text: {
              ...words,
              spans: [
                ...(says === "" ? [] : [{ end: says.length, bold: lit, color: { var: color } }]),
                ...(over === ""
                  ? []
                  : [
                      says === ""
                        ? { end: chars.length, bold: lit, color: { var: color } }
                        : { end: chars.length, color: { var: "text2" as const } },
                    ]),
              ],
              paras: words.paras.map(() => ({ align: "center" as const })),
              resize: "widthAndHeight" as const,
            },
          }),
      strokes: [paint(color, state === "lost" ? sizes.failed : 1)],
      stroke: { weight: lit ? sizes.lit : sizes.ordinary, align: "center", dash: state === "lost" ? "dash" : "solid" },
      geometry: {
        kind: "line",
        start,
        end: finish,
        route: "elbow",
        arrows: ["none", "triangle"],
        gap: sizes.end,
        ...(level || across ? {} : { labelAt: alongBend(from, to) }),
      },
    }
    const line = drawBlock({ type: "shape", name: `Link ${lineKeys[at]!}`, props })
    if (!across || chars === "") return [line]
    const side = [says, over].filter((words) => words !== "")
    const natural = Math.ceil(Math.max(...side.map((words) => kit.labelSize(words, "caption").w))) + sizes.slack
    const room = width - tileCentre(from).x - sizes.clear
    const right = room >= Math.min(natural, sizes.textSteps.at(-1)!)
    const wide = right ? Math.min(natural, Math.floor(room)) : natural
    const high = Math.ceil(kit.labelSize(side.join("\n"), "caption", wide - sizes.slack).h)
    const upper = regionTop(0) + sizes.tab + fieldH
    const lower = regionTop(1) + sizes.tab
    return [
      line,
      kit.part(
        "label",
        { name: `Link words ${lineKeys[at]!}`, text: side.join("\n"), size: "caption", emphasis: "muted" },
        place({
          x: right ? tileCentre(from).x + sizes.clear : tileCentre(from).x - sizes.clear - wide,
          y: above && !right ? upper + (regionGap - high) / 2 : (upper + lower - high) / 2,
          w: wide,
          h: high,
        }),
      ),
    ]
  })

  const drawn: Child[] = [
    ...fields.flat(),
    ...spots.filter(({ column }) => column === 0).map((spot) => service(spot, { x: 0, y: 0 })),
    ...arrows,
  ]
  return {
    type: "frame",
    name: "System",
    props: { ...place({ x: 0, y: 0, w: width, h: height - baseGap + regionGap }), layout: { mode: "none" } },
    children: drawn,
  }
}
