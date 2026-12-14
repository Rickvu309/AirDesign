import {
  BlockPropertyError,
  choice,
  columnFrame,
  drawBlock,
  filled,
  originBox,
  plotFrame,
  text,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { letteringFace, stressOf, stressRuns, widthOf } from "../../../families/lettering/index.js"
import {
  type Box,
  type Hue,
  type Piece,
  type WindowLook,
  type WindowStyle,
  controlPieces,
  framePieces,
  glowOf,
  markPieces,
  outlineOf,
  paintOf,
  rulePieces,
  sheenPieces,
  windowFacts as f,
  windowLookNames,
  windowStyles,
} from "../../../families/window/index.js"

const looks = {
  notch: "{sizing.window.notch}",
  inset: "{sizing.window.inset}",
  edge: "{sizing.window.edge}",
  inner: "{sizing.window.inner}",
  innerOpacity: "{sizing.window.innerOpacity}",
  faceOpacity: "{sizing.window.faceOpacity}",
  sheenOpacity: "{sizing.window.sheenOpacity}",
  gem: "{sizing.window.gem}",
  noticeGlow: "{sizing.window.noticeGlow}",
  noticeGlowOpacity: "{sizing.window.noticeGlowOpacity}",
  titleGlow: "{sizing.window.titleGlow}",
  titleGlowOpacity: "{sizing.window.titleGlowOpacity}",
  titleSpread: "{sizing.window.titleSpread}",
  padX: "{sizing.window.padX}",
  titlePadX: "{sizing.window.titlePadX}",
  padTop: "{sizing.window.padTop}",
  padBottom: "{sizing.window.padBottom}",
  headerGap: "{sizing.window.headerGap}",
  rule: "{sizing.window.rule}",
  ruleReach: "{sizing.window.ruleReach}",
  ruleOpacity: "{sizing.window.ruleOpacity}",
  control: "{sizing.window.control}",
  controlGap: "{sizing.window.controlGap}",
  controlTop: "{sizing.window.controlTop}",
  controlRight: "{sizing.window.controlRight}",
  controlWidth: "{sizing.window.controlWidth}",
  markRadius: "{sizing.window.markRadius}",
  markGap: "{sizing.window.markGap}",
  markBar: "{sizing.window.markBar}",
  markRise: "{sizing.window.markRise}",
  markDrop: "{sizing.window.markDrop}",
  markDot: "{sizing.window.markDot}",
  markDotAt: "{sizing.window.markDotAt}",
  leading: "{sizing.window.leading}",
  headerLeading: "{sizing.window.headerLeading}",
} as const satisfies Record<(typeof windowLookNames)[number], `{${string}}`>

const headerSize = "{part.window.header}" as const
const bodySize = "{part.window.body}" as const

const guidance = [
  "A status window is the game-like system message of an action manhwa, floating over the art: a level up, a new skill, a quest or a warning. Keep it to one to three short lines.",
  "style notice is a dark blue window with window controls and a centred header beside a round ! mark; style title is a dark green window with a glowing edge and a bracketed title, its lines set left.",
  "title is the header; a notice sets it in capitals. Wrap a key term in ** to paint it in the accent, as in **Chìa khoá cổng**. A new line starts with \\n.",
  "Set box.w to about a third of the page width; the window is as tall as its lines need. Put it where the reader looks next, clear of faces. To break a panel border, insert it on the slide above the panels.",
].join("\n\n")

type Line = { readonly words: string; readonly width: number }

const wrap = (words: string, size: number, room: number): readonly string[] =>
  words
    .split("\n")
    .map((para) => para.trim().split(/\s+/u).filter(Boolean))
    .filter((para) => para.length > 0)
    .flatMap((para) =>
      para.reduce<Line[]>((lines, word) => {
        const last = lines.at(-1)
        const joined = last === undefined ? word : `${last.words} ${word}`
        const width = widthOf(joined, size, false)
        if (last !== undefined && width <= room) return [...lines.slice(0, -1), { words: joined, width }]
        return [...lines, { words: word, width: widthOf(word, size, false) }]
      }, []),
    )
    .map(({ words: line }) => line)

const fewest = (words: string, size: number, room: number): readonly string[] => {
  const sentences = words.replace(/([.!?…])[^\S\n]+/gu, "$1\n")
  return wrap(sentences, size, room).length <= wrap(words, size, room).length
    ? balanced(sentences, size, room)
    : balanced(words, size, room)
}

const balanced = (words: string, size: number, room: number): readonly string[] => {
  const count = wrap(words, size, room).length
  let [low, high] = [0, room]
  for (let round = 0; round < f.balanceRounds; round++) {
    const middle = (low + high) / 2
    if (wrap(words, size, middle).length > count) low = middle
    else high = middle
  }
  return wrap(words, size, high)
}

const solid = (style: WindowStyle, hue: Hue, opacity?: number) => ({
  kind: "solid" as const,
  color: paintOf(style, hue),
  ...(opacity === undefined ? {} : { opacity }),
})

const plotOf = ({ x, y, w, h }: Box, height: number) => ({
  x: [x, x + w] as const,
  y: [height - y - h, height - y] as const,
})

const shape = (style: WindowStyle, piece: Piece, height: number) =>
  drawBlock({
    type: "shape",
    name: piece.name,
    props: {
      geometry: { kind: "path", d: piece.d },
      plot: plotOf(piece.bounds, height),
      fills: piece.fill === undefined ? [] : [solid(style, piece.fill, piece.opacity)],
      strokes: piece.stroke === undefined ? [] : [solid(style, piece.stroke, piece.opacity)],
      stroke: { weight: piece.width ?? 0, align: "center", dash: "solid" },
    },
  })

const frameLook = (style: WindowStyle, s: WindowLook) => {
  const glow = glowOf(style, s)
  return {
    fills: [solid(style, "bottom", s.faceOpacity)],
    strokes: [solid(style, "edge")],
    stroke: { weight: s.edge, align: "center" as const, dash: "solid" as const },
    effects: [
      {
        kind: "dropShadow" as const,
        color: paintOf(style, "glow"),
        opacity: glow.opacity,
        x: 0,
        y: 0,
        blur: glow.blur,
        spread: glow.spread,
      },
    ],
  }
}

type Lettered = {
  readonly lines: readonly string[]
  readonly spans: readonly { readonly end: number; readonly color: `{${string}}` }[]
  readonly alias: `{${string}}`
  readonly leading: number
  readonly align: "left" | "center"
}

const textOf = (parts: readonly Lettered[], padding: { t: number; r: number; b: number; l: number }) => {
  const starts = parts.map((_, at) =>
    parts.slice(0, at).reduce((total, { lines }) => total + lines.join("\n").length + 1, 0),
  )
  return {
    chars: parts.map(({ lines }) => lines.join("\n")).join("\n"),
    spans: parts.flatMap(({ spans, alias }, at) =>
      spans.map(({ end, color }) => ({ end: end + starts[at]!, font: letteringFace, bold: true, size: alias, color })),
    ),
    paras: parts.flatMap(({ lines, align, leading }) => lines.map(() => ({ align, lineHeight: leading }))),
    style: "body" as const,
    resize: "fixed" as const,
    alignV: "top" as const,
    wrap: "none" as const,
    padding,
  }
}

const sizesOf = (kit: Kit) => ({ header: kit.number(headerSize), body: kit.number(bodySize) })

const lookOf = (kit: Kit): WindowLook =>
  Object.fromEntries(Object.entries(looks).map(([name, variable]) => [name, kit.number(variable)])) as WindowLook

const least = (kit: Kit) => kit.number("{sizing.window.minimum.w}")

export const statusWindow = defineBlock({
  name: "status-window",
  evidence: ["A clip or a sequence of scenes"],
  layout: "plot",
  purpose: "Float a game-like system message over manga or manhwa art, such as a level up or a new skill.",
  guidance,
  minimum: (_props, _form, kit) => ({ w: least(kit) }),
  props: {
    style: choice(windowStyles, "notice"),
    title: filled("Thông báo", "the header; a notice sets it in capitals and a title window adds brackets"),
    text: text(
      "Bạn đã nhận được **Chìa khoá cổng**.",
      "one to three short lines; wrap a key term in ** for the accent",
    ),
  },
  variants: [],
  fitWidth: true,
  growsToMinimum: true,
  build: ({ style, title, text: said }, kit, _form, width) => {
    if (said.trim() === "")
      throw new BlockPropertyError("text", "status-window: the text is empty. Give the one to three lines it shows.")
    if ([...said].length > f.mostCharacters)
      throw new BlockPropertyError(
        "text",
        `status-window: a window holds up to ${String(f.mostCharacters)} characters and this has ${String([...said].length)}. Split it into two windows.`,
      )
    const size = sizesOf(kit)
    const s = lookOf(kit)
    const w = Math.max(width ?? kit.number("{layout.region.window.w}"), least(kit))
    const notice = style === "notice"
    const padX = notice ? s.padX : s.titlePadX
    const stress = stressOf(said)
    const lines = fewest(stress.plain, size.body, w - 2 * padX)
    if (lines.length > f.mostLines)
      throw new BlockPropertyError(
        "text",
        `status-window: a window holds up to ${String(f.mostLines)} lines and these words take ${String(lines.length)} at ${String(w)} px wide. Shorten the words or widen box.w.`,
      )
    const heading = notice ? title.toLocaleUpperCase("vi") : `[${title}]`
    const headerHigh = size.header * s.headerLeading
    const headerWide = widthOf(heading, size.header, false)
    const markWide = notice ? size.header * (2 * s.markRadius + s.markGap) : 0
    const controlRoom = notice ? 2 * (s.controlRight + 2 * s.control + s.controlGap) : 2 * padX
    if (headerWide + markWide > w - controlRoom)
      throw new BlockPropertyError(
        "title",
        `status-window: the title is ${String(Math.ceil(headerWide + markWide))} px wide and this window holds ${String(Math.floor(w - controlRoom))} px of title. Shorten the title or widen box.w.`,
      )
    const leading = size.body * s.leading
    const bodyTop = s.padTop + headerHigh + s.headerGap
    const need = Math.ceil(bodyTop + lines.length * leading + s.padBottom)
    const h = need
    const groupLeft = notice ? (w - headerWide - markWide) / 2 : padX
    const header: Lettered = {
      lines: [heading],
      spans: [{ end: heading.length, color: paintOf(style, "header") }],
      alias: headerSize,
      leading: s.headerLeading,
      align: "left",
    }
    const chars = lines.join("\n")
    const body: Lettered = {
      lines,
      spans: stressRuns(chars, stress).map(({ end, stressed }) => ({
        end,
        color: paintOf(style, stressed ? "accent" : "words"),
      })),
      alias: bodySize,
      leading: s.leading,
      align: notice ? "center" : "left",
    }
    const outline = outlineOf(w, h, s)
    const frame = drawBlock({
      type: "shape",
      name: "Frame",
      props: {
        geometry: { kind: "path", d: outline.d },
        plot: plotOf(outline.bounds, h),
        ...frameLook(style, s),
        text: notice
          ? textOf([body], { t: bodyTop, r: padX, b: s.padBottom, l: padX })
          : textOf([header, body], { t: s.padTop, r: padX, b: s.padBottom, l: padX }),
      },
    })
    const headerBox = { x: groupLeft + markWide, y: s.padTop, w: w - groupLeft - markWide - padX, h: headerHigh }
    const lettering = drawBlock({
      type: "shape",
      name: "Header",
      props: {
        geometry: { kind: "path", d: "M0 0L1 0L1 1L0 1Z" },
        plot: plotOf(headerBox, h),
        fills: [],
        strokes: [],
        stroke: { weight: 0, align: "center", dash: "solid" },
        text: textOf([header], { t: 0, r: 0, b: 0, l: 0 }),
      },
    })
    const pieces = [
      ...framePieces(style, w, h, s),
      ...(notice
        ? [
            ...sheenPieces(w, bodyTop - s.headerGap / 2, s),
            ...controlPieces(w, s),
            ...markPieces(groupLeft + size.header * s.markRadius, s.padTop + headerHigh / 2, size.header, s),
            ...rulePieces(w, bodyTop - s.headerGap / 2, s),
          ]
        : []),
    ]
    const plot = {
      box: originBox(w, h),
      sizing: { w: "fixed", h: "fixed", minH: need },
      x: { kind: "linear", min: 0, max: w },
      y: { kind: "linear", min: 0, max: h },
    } as const
    return columnFrame(
      "Status window block",
      { box: originBox(w, h), sizing: { w: "fixed", h: "fixed", minH: need }, align: "top-center" },
      [
        drawBlock(
          plotFrame("Status window", plot, [
            frame,
            ...pieces.map((piece) => shape(style, piece, h)),
            ...(notice ? [lettering] : []),
          ]),
        ),
      ],
    )
  },
})
