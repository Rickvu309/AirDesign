import * as doom from "@airdesign/doom"
import { blockHolding } from "./block-holding.js"
import {
  type AccentBar,
  type BrandProblem,
  type FigureProblem,
  type SoundProblem,
  type IconProblem,
  type LineProblem,
  type MarkProblem,
  type PlaceholderProblem,
  type headlineProblems,
  type StaleNumber,
  quote,
  bare,
  figureWords,
  joined,
  type Said,
  say,
  variablesOf,
} from "@airdesign/taste"

type DroppedEdits = {
  readonly code: "block-edits-dropped"
  readonly node: doom.NodeId
  readonly layers: readonly doom.NodeId[]
}

export type BlockDetached = {
  readonly code: "block-detached"
  readonly node: doom.NodeId
  readonly layer: doom.NodeId
  readonly field: string
}

export type Finding =
  | doom.LayoutProblem
  | doom.PictureProblem
  | doom.ThemeProblem
  | BrandProblem
  | FigureProblem
  | SoundProblem
  | IconProblem
  | LineProblem
  | MarkProblem
  | PlaceholderProblem
  | ReturnType<typeof doom.shapeProblems>[number]
  | AccentBar
  | ReturnType<typeof headlineProblems>[number]
  | Band
  | DroppedEdits
  | BlockDetached
  | StaleNumber
export type Problem = Finding & { readonly note: Said }
type Band = NonNullable<ReturnType<typeof doom.slideShape>["band"]>

function named(fold: doom.Doom, id: doom.NodeId): Said {
  const label = doom.propOf(fold.nodes.get(id), "name")
  return label ? say`${quote(label)} (${id})` : say`${id}`
}

function slideNamed(fold: doom.Doom, slide: doom.NodeId): Said {
  const at = doom.slidesOf(fold).findIndex(({ id }) => id === slide)
  return at < 0 ? say`${slide}` : say`slide ${at + 1} (${slide})`
}

function onSlide(fold: doom.Doom, id: doom.NodeId): Said {
  const slide = doom.slideOf(fold, id)
  return slide === undefined || slide === id ? named(fold, id) : say`${named(fold, id)} on ${slideNamed(fold, slide)}`
}

const counted = (count: number, one: "layer" | "line" | "character") => say`${count} ${one}${count === 1 ? "" : "s"}`
const moved = (by: number) => say`${by > 0 ? "down" : "up"} ${Math.abs(by)} px`

const colourWords = (colour: string) => bare(colour) ?? quote(colour)

const ruleGap = 16

const holder = (fold: doom.Doom, id: doom.NodeId) => doom.parentOf(fold.nodes.get(id))?.id

function ruleNote(fold: doom.Doom, text: doom.NodeId, rule: doom.NodeId): Said {
  const said = say`${named(fold, text)}: the thin rule ${named(fold, rule)} runs through its words;`
  const [words, line] = [text, rule].map((id) => doom.propOf(fold.nodes.get(id), "box"))
  const shared = holder(fold, text) === holder(fold, rule)
  if (words === undefined || line === undefined || !shared || words.rotation !== 0 || line.rotation !== 0)
    return say`${said} move the rule or the words so the rule passes beside them.`
  const across = line.w >= line.h
  const [at, start, size, weight] = across
    ? (["y", words.y, words.h, line.h] as const)
    : (["x", words.x, words.w, line.w] as const)
  const now = across ? line.y : line.x
  const sides = [start - ruleGap - weight, start + size + ruleGap].filter((to) => to >= 0)
  const to = sides.toSorted((a, b) => Math.abs(a - now) - Math.abs(b - now))[0] ?? start + size + ruleGap
  return say`${said} move the rule to ${at} ${Math.round(to)} to clear them.`
}

type Line = Extract<doom.Geometry, { kind: "line" }>

const lineOf = (fold: doom.Doom, id: doom.NodeId): Line | undefined => {
  const geometry = doom.propOf(fold.nodes.get(id), "geometry")
  return geometry?.kind === "line" ? geometry : undefined
}

const spot = (end: doom.End) =>
  "node" in end || typeof end.x !== "number" || typeof end.y !== "number"
    ? undefined
    : say`{ x: ${end.x}, y: ${end.y} }`

function crossingFix(fold: doom.Doom, one: doom.NodeId, other: doom.NodeId): Said {
  const [a, b] = [lineOf(fold, one), lineOf(fold, other)]
  const look = say`no single move is sure to clear it. Look at where the boxes they join sit.`
  if (a === undefined || b === undefined || a.route !== "straight" || b.route !== "straight") return look
  const [from, to] = [a.end, b.end]
  if ("node" in from && "node" in to)
    return from.node !== to.node && holder(fold, from.node) === holder(fold, to.node)
      ? say`swap the places of ${named(fold, from.node)} and ${named(fold, to.node)} so they clear.`
      : look
  const [there, here] = [spot(to), spot(from)]
  return there === undefined || here === undefined
    ? look
    : say`swap their ends: end it at ${there} and the other at ${here}.`
}

function staleNote(fold: doom.Doom, { node, block, kept, data, change }: StaleNumber): Said {
  const set =
    change === undefined
      ? say`update({ target: "${block}", props })`
      : say`update({ target: "${block}", props }), ${bare(change.path) ?? quote(change.path)} being ${change.value}`
  return say`${named(fold, node)} in ${named(fold, block)} prints ${quote(kept)}, typed by hand, where the block's data gives ${quote(data)}, and it keeps those words through every data change. To print the data in the block's own text look, send update({ target: "${node}", release: ["text"] }), or retype the words with ${quote(data)}. If ${quote(kept)} is right, set it in the data with ${set}, and release the label in the same script.`
}

function overflowNote(fold: doom.Doom, problem: Extract<Finding, { code: "overflow" }>): Said {
  const { node, need, room, ellipsis, side, lines } = problem
  if (lines !== undefined)
    return say`${node}: its words run past the ${lines} ${lines === 1 ? "line" : "lines"} they keep; cut words.`
  if (fold.nodes.get(node)?.type === "frame") {
    const across = side === "w" ? "width" : "height"
    return say`${named(fold, node)}: the words it holds need ${need} px of ${across} and it has ${room}, so they spill out; give it ${need - room} px more ${across} or cut words.`
  }
  if (ellipsis === undefined)
    return say`${node}: its words need ${need} px of height and its box holds ${room}, so they spill out; make the box at least ${need} tall or cut words.`
  const resize = ellipsis === "w" ? " or make the box wider" : need > room ? " or make the box taller" : ""
  return say`${node}: the label was shortened to fit. Use fewer words${resize}.`
}

const barPlace = {
  slide: { top: "along the slide's top edge", left: "along the slide's left edge" },
  card: { top: "along its card's top edge", left: "along its card's left edge" },
  title: { top: "above the title", left: "beside the title" },
  figure: { top: "above the figure", left: "beside the figure" },
  quote: { top: "above the quote", left: "down the left of the quote" },
  words: { top: "above the words", left: "down the left of the words" },
} as const

const barInstead = {
  slide: "the slide needs no frame, so let the title open it.",
  card: "to make the card stand out, give its fill a light tint of the accent instead.",
  title: "if the title needs more weight, set it larger or bolder instead.",
  figure: "if the figure needs more weight, set it larger or bolder instead.",
  quote: "if the quote needs emphasis, set its words in bold instead.",
  words: "if the words need emphasis, set them bolder instead, or leave them plain.",
} as const

function accentBarNote({ mark, side, on, coloured }: Extract<Finding, { code: "accent-bar" }>): Said {
  const tone = coloured ? "coloured" : "plain"
  return mark === "stroke"
    ? say`its ${tone} stroke on the ${side} edge is decoration, not content. Take that stroke off; ${barInstead[on]}`
    : say`this thin ${coloured ? "coloured bar" : "rule"} ${barPlace[on][side]} is decoration, not content. Delete it; ${barInstead[on]}`
}

const namedLayers = 3

const boxed = ({ x, y, w, h }: Band["empty"]) => say`{ x: ${x}, y: ${y}, w: ${w}, h: ${h} }`

function bandNote(fold: doom.Doom, { node, empty, fix }: Band): Said {
  const said = say`${slideNamed(fold, node)}: nothing sits in ${boxed(empty)}, a band over a quarter of the slide`
  if (fix.kind === "box") {
    const each = fix.boxes.map(({ node, box }) => say`the box of ${named(fold, node)} to ${boxed(box)}`)
    return say`${said}; set ${joined(each, " and ")}; a block fills the box it is given.`
  }
  if (fix.kind === "draw")
    return say`${said}; its layers take ${boxed(fix.from)}: draw them again across ${boxed(fix.box)}, the marks scaled to it and the words at their size.`
  if (fix.kind === "move") {
    const which =
      fix.nodes.length <= namedLayers
        ? joined(
            fix.nodes.map((id) => named(fold, id)),
            ", ",
          )
        : say`its ${fix.nodes.length} layers under the title`
    return say`${said}; move ${which} ${moved(fix.by)}, so they start at y ${fix.to} in the middle of the body.`
  }
  return say`${said}; keep what is above it where it is and insert a second exhibit with that box, which it fills. Give it something the slide does not show yet, not the same figures again.`
}

function titleNumberNote(
  fold: doom.Doom,
  { node, figure, value, panel, fix }: Extract<Finding, { code: "title-number" }>,
): Said {
  const said = say`${slideNamed(fold, node)}: the title claims ${quote(figure)} and nothing on the slide shows it large`
  const insert = say`insert({ kind: "block", block: "headline-number", parent: "${node}", box: ${boxed(panel)}, value: ${quote(value)}, words: ${quote(`what ${value} counts, in one line`)} }).`
  if (fix.kind === "put") return say`${said}; keep it in the title and add ${insert}`
  if (fix.kind === "fit")
    return say`${said}; keep it in the title, fit its layers from ${boxed(fix.from)} into ${boxed(fix.box)} with the marks scaled and the words at their size, and add ${insert}`
  const around = fix.others === 0 ? "" : say`, fit the ${counted(fix.others, "layer")} around it into that width`
  return say`${said}; keep it in the title, set the box of ${named(fold, fix.exhibit)} to ${boxed(fix.box)}${around}, and add ${insert}`
}

function panelNumberNote({ node, value, near }: Extract<Finding, { code: "panel-number" }>): Said {
  return near === undefined
    ? say`${node}: the headline number says ${quote(value)} and the title claims no such figure; set value to the title's figure, or delete the block if the title claims none.`
    : say`${node}: the headline number says ${quote(value)} and the exhibit beside it says ${quote(near)}; the title, the headline number and the exhibit must give one figure, so correct the one that is wrong.`
}

function smallNote(problem: Extract<Finding, { code: "small-text" }>): Said {
  const { node, size, min, wraps } = problem
  const said = say`${node}: its words are ${size} px, under the ${min} px a room can read; set size: ${min}`
  if (wraps === undefined) return say`${said}.`
  const cut = say`cut them to about ${counted(wraps.keep, "character")}`
  const either = wraps.wide === undefined ? cut : say`widen its box to ${wraps.wide} px or ${cut}`
  return say`${said}. At ${min} px they take ${counted(wraps.lines, "line")} where they now take ${wraps.now}: ${either}.`
}

export function problemNote(fold: doom.Doom, problem: Finding): Said {
  const { node } = problem
  if ("says" in problem) return say`${onSlide(fold, node)}: ${figureWords(problem.says)}`
  switch (problem.code) {
    case "block-edits-dropped":
      return say`The block update removed layers with hand edits. Tell the person and offer to undo the update.`
    case "block-detached":
      return say`${named(fold, node)} no longer draws from its data: this call changed the ${bare(problem.field) ?? quote(problem.field)} of ${named(fold, problem.layer)}, which the block draws, so the block let go of its props and no data change can redraw it. To change its data instead, undo this with airdesign_undo_run and send update({ target: "${node}", props }).`
    case "stale-number":
      return staleNote(fold, problem)
    case "overflow":
      return overflowNote(fold, problem)
    case "overlap": {
      const { x, y, w, h } = problem.area
      return say`${node}: its words and ${problem.with} overlap over ${w}x${h} px at ${x},${y}; move one clear of the other.`
    }
    case "line-crosses-text":
      if (problem.part === "bar")
        return problem.with === node
          ? say`A segment of ${named(fold, node)} crowds its own label. Move the label along the line.`
          : say`Move ${named(fold, problem.with)} clear of the label on ${named(fold, node)}.`
      if (problem.with === node)
        return say`The arrowhead on ${named(fold, node)} crowds its own label. Move the label along the line or shorten it.`
      return say`Move ${named(fold, problem.with)} so it no longer crosses ${named(fold, node)}.`
    case "rule-crosses-text":
      return ruleNote(fold, node, problem.with)
    case "line-behind-box":
      return say`${named(fold, node)} runs through ${named(fold, problem.with)}. Route the line around that box or move the box clear.`
    case "line-crossing":
      return say`${named(fold, node)} crosses ${named(fold, problem.with)} ${problem.count === 1 ? "once" : say`${problem.count} times`}; ${crossingFix(fold, node, problem.with)}`
    case "line-bends":
      return say`${named(fold, node)} bends ${problem.count} times. Move the boxes or reroute the line so it bends at most twice.`
    case "line-corner":
      return say`${named(fold, node)} joins ${named(fold, problem.with)} at a corner. Move the end along the side of the box.`
    case "low-contrast":
      return say`${node}: its words reach ${problem.ratio}:1 contrast with what lies behind them, under the ${problem.min}:1 a room can read; set them in the theme colour farthest from that fill, or change the fill.`
    case "off-slide":
      return problem.whole
        ? say`${node}: it lies wholly off the slide, where no one sees it.`
        : say`${node}: it runs ${problem.past} px past the slide's edge, where the slide cuts it off.`
    case "small-text":
      return smallNote(problem)
    case "lone-word":
      return problem.extra > 0
        ? say`${node}: Shorten the text or widen its box by ${problem.extra} px to keep the last word with the rest.`
        : say`${node}: Shorten the text to keep the last word with the rest.`
    case "broken-word":
      return say`${node}: ${quote(problem.word)} breaks across two lines; give the box room for its longest word or use fewer words.`
    case "off-scale":
      if ("corner" in problem)
        return say`${node}: radius ${problem.corner} is off the deck's corner scale; the nearest is ${problem.to}.`
      return say`${node}: size ${problem.size} is off the deck's type scale; the nearest text style is ${problem.style} (${problem.to}).`
    case "off-palette":
      return say`${node}: ${colourWords(problem.color)} is not a theme colour, so a new template will not recolour it; the nearest is ${problem.to} (${colourWords(doom.deckOf(fold).theme.colors[problem.to])}).`
    case "off-font":
      return say`${node}: ${quote(problem.font)} is not the deck's heading or body font (${joined(problem.to.map(quote), ", ")}).`
    case "missing-image":
      if (problem.unreadable === true)
        return say`${named(fold, node)}: its picture file cannot be read, so it shows empty; give it the picture again, or remove it.`
      return say`${named(fold, node)}: it is a place for a picture and holds none; give it a picture, or remove it.`
    case "low-resolution":
      return say`${named(fold, node)}: its picture is drawn at ${problem.scale} times its own pixels, past the ${problem.max} that stays sharp; give it a larger picture or make the layer smaller.`
    case "placeholder":
      return say`${onSlide(fold, node)}: ${quote(problem.words)} is placeholder text that no one can send; write the real words in its place.`
    case "empty-band":
      return bandNote(fold, problem)
    case "title-number":
      return titleNumberNote(fold, problem)
    case "panel-number":
      return panelNumberNote(problem)
    case "squeezed-chart":
      return say`${onSlide(fold, node)}: its marks stand ${problem.band} px tall while the words under them take ${problem.under} px; give the chart more height and move the long words beside it or into a note.`
    case "body-gap": {
      const said = say`${slideNamed(fold, node)}: the body starts ${problem.gap} px under the title here, and ${problem.usual} px under it on ${problem.shared} of the ${problem.of} slides whose title runs ${counted(problem.lines, "line")}`
      return problem.box === undefined
        ? say`${said}; move the body ${moved(problem.usual - problem.gap)} so it starts where theirs does.`
        : say`${said}; moved ${moved(problem.usual - problem.gap)}, it would run into the source, so draw it again across ${boxed(problem.box)}, the marks scaled to it and the words at their size.`
    }
    case "source-moves":
      return say`${onSlide(fold, node)}: its last line sits at y ${problem.y} here and at y ${problem.usual} on ${slideNamed(fold, problem.on)}; move it ${moved(problem.usual - problem.y)} so the source stays put from slide to slide.`
    case "brand-contrast": {
      const fix =
        problem.readable === undefined
          ? "Darken it until it passes"
          : say`Set accent1 to ${colourWords(problem.readable)}, the nearest shade that passes`
      return say`The point colour accent1 (${colourWords(problem.color)}) reaches ${problem.ratio}:1 against the background, under the ${problem.min}:1 ${problem.marks ? "highlighted bars and shapes need" : "words in it need"}. ${fix}, or take it from the logo with colors: { accent1: "brand:<domain>" }, which keeps it readable.`
    }
    case "brand-hue":
      return say`The point colour accent1 (${colourWords(problem.color)}) sits ${problem.gap} degrees of hue from the ${problem.near === "negative" ? "loss" : "gain"} colour ${problem.near} (${colourWords(problem.nearColor)}), so a reader can take the highlight for a ${problem.near === "negative" ? "loss" : "gain"}. Move accent1 at least ${problem.min} degrees away, or set ${problem.near} to a colour that differs from it.`
    case "font-pair":
      return problem.bodyText
        ? say`${quote(problem.heading)} over ${quote(problem.body)} is a pairing that reads as a mistake. Use one family for both, or a serif heading over a sans body.`
        : say`${quote(problem.body)} is a display face, hard to read at body size. Set the body in a sans or serif text face, or use ${quote(problem.heading)} for both.`
    case "icon-off-style":
      return say`${named(fold, node)}: the ${bare(problem.style) ?? quote(problem.style)} style uses no icons; remove this icon and let the words say what it meant.`
    case "em-dash":
      return problem.to === "n/a"
        ? say`${named(fold, node)}: a lone dash marks a missing value; write "n/a".`
        : say`${named(fold, node)}: ${quote(problem.words)} uses ${problem.count === 1 ? "a dash" : say`${problem.count} dashes`} as punctuation; write ${quote(problem.to)}, or use a colon, parentheses, two sentences, or "to" for a range.`
    case "accent-bar":
      return say`${named(fold, node)}: ${accentBarNote(problem)}`
    case "middle-dot":
      return say`${named(fold, node)}: ${quote(problem.words)} joins labels with ${problem.count === 1 ? "a dot" : say`${problem.count} dots`}; write ${quote(problem.to)}, or put each label on its own line.`
  }
}

export function isMonoFont(fold: doom.Doom, font: string): boolean {
  const { theme, size, values } = doom.deckOf(fold)
  return doom.familyOf(font) === variablesOf(theme, size, values)["font.mono"]
}

const drawnByBlock = (fold: doom.Doom, node: doom.NodeId) => {
  const held = fold.nodes.get(node)
  return held !== undefined && blockHolding(fold, held) !== undefined
}

export const spoken = (fold: doom.Doom, problem: Finding): boolean =>
  problem.code !== "off-font" || !(isMonoFont(fold, problem.font) || drawnByBlock(fold, problem.node))

export const worded = (fold: doom.Doom, problems: readonly Finding[]): readonly Problem[] =>
  problems.flatMap((problem) => (spoken(fold, problem) ? [{ ...problem, note: problemNote(fold, problem) }] : []))
