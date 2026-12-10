import * as doom from "@airdesign/doom"
import {
  type AccentBar,
  type BrandProblem,
  type FigureProblem,
  type IconProblem,
  type LabelProblem,
  type LineProblem,
  type MarkProblem,
  type PlaceholderProblem,
  type headlineProblems,
  type StaleNumber,
  quote,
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
  | IconProblem
  | LabelProblem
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
export type Problem = Finding & { readonly note: string }
type Band = NonNullable<ReturnType<typeof doom.slideShape>["band"]>

function named(fold: doom.Doom, id: doom.NodeId): string {
  const label = doom.propOf(fold.nodes.get(id), "name")
  return label ? `${quote(label)} (${id})` : id
}

function slideNamed(fold: doom.Doom, slide: doom.NodeId): string {
  const at = doom.slidesOf(fold).findIndex(({ id }) => id === slide)
  return at < 0 ? slide : `slide ${String(at + 1)} (${slide})`
}

function onSlide(fold: doom.Doom, id: doom.NodeId): string {
  const slide = doom.slideOf(fold, id)
  return slide === undefined || slide === id ? named(fold, id) : `${named(fold, id)} on ${slideNamed(fold, slide)}`
}

const counted = (count: number, one: string) => `${String(count)} ${one}${count === 1 ? "" : "s"}`
const moved = (by: number) => `${by > 0 ? "down" : "up"} ${String(Math.abs(by))} px`

const ruleGap = 16

const holder = (fold: doom.Doom, id: doom.NodeId) => doom.parentOf(fold.nodes.get(id))?.id

function ruleNote(fold: doom.Doom, text: doom.NodeId, rule: doom.NodeId): string {
  const said = `${named(fold, text)}: the thin rule ${named(fold, rule)} runs through its words;`
  const [words, line] = [text, rule].map((id) => doom.propOf(fold.nodes.get(id), "box"))
  const shared = holder(fold, text) === holder(fold, rule)
  if (words === undefined || line === undefined || !shared || words.rotation !== 0 || line.rotation !== 0)
    return `${said} move the rule or the words so the rule passes beside them.`
  const across = line.w >= line.h
  const [at, start, size, weight] = across
    ? (["y", words.y, words.h, line.h] as const)
    : (["x", words.x, words.w, line.w] as const)
  const now = across ? line.y : line.x
  const sides = [start - ruleGap - weight, start + size + ruleGap].filter((to) => to >= 0)
  const to = sides.toSorted((a, b) => Math.abs(a - now) - Math.abs(b - now))[0] ?? start + size + ruleGap
  return `${said} move the rule to ${at} ${String(Math.round(to))} to clear them.`
}

type Line = Extract<doom.Geometry, { kind: "line" }>

const lineOf = (fold: doom.Doom, id: doom.NodeId): Line | undefined => {
  const geometry = doom.propOf(fold.nodes.get(id), "geometry")
  return geometry?.kind === "line" ? geometry : undefined
}

const spot = (end: doom.End) =>
  "node" in end || typeof end.x !== "number" || typeof end.y !== "number"
    ? undefined
    : `{ x: ${String(end.x)}, y: ${String(end.y)} }`

function crossingFix(fold: doom.Doom, one: doom.NodeId, other: doom.NodeId): string {
  const [a, b] = [lineOf(fold, one), lineOf(fold, other)]
  const look = "no single move is sure to clear it. Look at where the boxes they join sit."
  if (a === undefined || b === undefined || a.route !== "straight" || b.route !== "straight") return look
  const [from, to] = [a.end, b.end]
  if ("node" in from && "node" in to)
    return from.node !== to.node && holder(fold, from.node) === holder(fold, to.node)
      ? `swap the places of ${named(fold, from.node)} and ${named(fold, to.node)} so they clear.`
      : look
  const [there, here] = [spot(to), spot(from)]
  return there === undefined || here === undefined
    ? look
    : `swap their ends: end it at ${there} and the other at ${here}.`
}

function staleNote(fold: doom.Doom, { node, block, kept, data, change }: StaleNumber): string {
  const set =
    change === undefined
      ? `update({ target: "${block}", props })`
      : `update({ target: "${block}", props }), ${/^[\w.[\]]+$/u.test(change.path) ? change.path : quote(change.path)} being ${String(change.value)}`
  return `${named(fold, node)} in ${named(fold, block)} prints ${quote(kept)}, typed by hand, where the block's data gives ${quote(data)}, and it keeps those words through every data change. To print the data in the block's own text look, send update({ target: "${node}", release: ["text"] }), or retype the words with ${quote(data)}. If ${quote(kept)} is right, set it in the data with ${set}, and release the label in the same script.`
}

function overflowNote(fold: doom.Doom, problem: Extract<Finding, { code: "overflow" }>): string {
  const { node, need, room, ellipsis, side, lines } = problem
  if (lines !== undefined)
    return `${node}: its words run past the ${String(lines)} ${lines === 1 ? "line" : "lines"} they keep; cut words.`
  if (fold.nodes.get(node)?.type === "frame") {
    const across = side === "w" ? "width" : "height"
    return `${named(fold, node)}: the words it holds need ${String(need)} px of ${across} and it has ${String(room)}, so they spill out; give it ${String(need - room)} px more ${across} or cut words.`
  }
  if (ellipsis === undefined)
    return `${node}: its words need ${String(need)} px of height and its box holds ${String(room)}, so they spill out; make the box at least ${String(need)} tall or cut words.`
  const resize = ellipsis === "w" ? " or make the box wider" : need > room ? " or make the box taller" : ""
  return `${node}: the label was shortened to fit. Use fewer words${resize}.`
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

function accentBarNote({ mark, side, on, coloured }: Extract<Finding, { code: "accent-bar" }>): string {
  const tone = coloured ? "coloured" : "plain"
  return mark === "stroke"
    ? `its ${tone} stroke on the ${side} edge is decoration, not content. Take that stroke off; ${barInstead[on]}`
    : `this thin ${coloured ? "coloured bar" : "rule"} ${barPlace[on][side]} is decoration, not content. Delete it; ${barInstead[on]}`
}

const namedLayers = 3

const boxed = ({ x, y, w, h }: Band["empty"]) =>
  `{ x: ${String(x)}, y: ${String(y)}, w: ${String(w)}, h: ${String(h)} }`

function bandNote(fold: doom.Doom, { node, empty, fix }: Band): string {
  const said = `${slideNamed(fold, node)}: nothing sits in ${boxed(empty)}, a band over a quarter of the slide`
  if (fix.kind === "box") {
    const each = fix.boxes.map(({ node, box }) => `the box of ${named(fold, node)} to ${boxed(box)}`)
    return `${said}; set ${each.join(" and ")}; a block fills the box it is given.`
  }
  if (fix.kind === "draw")
    return `${said}; its layers take ${boxed(fix.from)}: draw them again across ${boxed(fix.box)}, the marks scaled to it and the words at their size.`
  if (fix.kind === "move") {
    const which =
      fix.nodes.length <= namedLayers
        ? fix.nodes.map((id) => named(fold, id)).join(", ")
        : `its ${String(fix.nodes.length)} layers under the title`
    return `${said}; move ${which} ${moved(fix.by)}, so they start at y ${String(fix.to)} in the middle of the body.`
  }
  return `${said}; keep what is above it where it is and insert a second exhibit with that box, which it fills. Give it something the slide does not show yet, not the same figures again.`
}

function titleNumberNote(
  fold: doom.Doom,
  { node, figure, value, panel, fix }: Extract<Finding, { code: "title-number" }>,
): string {
  const said = `${slideNamed(fold, node)}: the title claims ${quote(figure)} and nothing on the slide shows it large`
  const insert = `insert({ kind: "block", block: "headline-number", parent: "${node}", box: ${boxed(panel)}, value: ${quote(value)}, words: ${quote(`what ${value} counts, in one line`)} }).`
  if (fix.kind === "put") return `${said}; keep it in the title and add ${insert}`
  if (fix.kind === "fit")
    return `${said}; keep it in the title, fit its layers from ${boxed(fix.from)} into ${boxed(fix.box)} with the marks scaled and the words at their size, and add ${insert}`
  const around = fix.others === 0 ? "" : `, fit the ${counted(fix.others, "layer")} around it into that width`
  return `${said}; keep it in the title, set the box of ${named(fold, fix.exhibit)} to ${boxed(fix.box)}${around}, and add ${insert}`
}

function panelNumberNote({ node, value, near }: Extract<Finding, { code: "panel-number" }>): string {
  return near === undefined
    ? `${node}: the headline number says ${quote(value)} and the title claims no such figure; set value to the title's figure, or delete the block if the title claims none.`
    : `${node}: the headline number says ${quote(value)} and the exhibit beside it says ${quote(near)}; the title, the headline number and the exhibit must give one figure, so correct the one that is wrong.`
}

function smallNote(problem: Extract<Finding, { code: "small-text" }>): string {
  const { node, size, min, wraps } = problem
  const said = `${node}: its words are ${String(size)} px, under the ${String(min)} px a room can read; set size: ${String(min)}`
  if (wraps === undefined) return `${said}.`
  const cut = `cut them to about ${counted(wraps.keep, "character")}`
  const either = wraps.wide === undefined ? cut : `widen its box to ${String(wraps.wide)} px or ${cut}`
  return `${said}. At ${String(min)} px they take ${counted(wraps.lines, "line")} where they now take ${String(wraps.now)}: ${either}.`
}

export function problemNote(fold: doom.Doom, problem: Finding): string {
  const { node } = problem
  if ("says" in problem) return `${onSlide(fold, node)}: ${problem.says}`
  switch (problem.code) {
    case "block-edits-dropped":
      return "The block update removed layers with hand edits. Tell the person and offer to undo the update."
    case "block-detached":
      return `${named(fold, node)} no longer draws from its data: this call changed the ${problem.field} of ${named(fold, problem.layer)}, which the block draws, so the block let go of its props and no data change can redraw it. To change its data instead, undo this with airdesign_undo_run and send update({ target: "${node}", props }).`
    case "stale-number":
      return staleNote(fold, problem)
    case "overflow":
      return overflowNote(fold, problem)
    case "overlap": {
      const { x, y, w, h } = problem.area
      return `${node}: its words and ${problem.with} overlap over ${String(w)}x${String(h)} px at ${String(x)},${String(y)}; move one clear of the other.`
    }
    case "line-crosses-text":
      if (problem.part === "bar")
        return problem.with === node
          ? `A segment of ${named(fold, node)} crowds its own label. Move the label along the line.`
          : `Move ${named(fold, problem.with)} clear of the label on ${named(fold, node)}.`
      if (problem.with === node)
        return `The arrowhead on ${named(fold, node)} crowds its own label. Move the label along the line or shorten it.`
      return `Move ${named(fold, problem.with)} so it no longer crosses ${named(fold, node)}.`
    case "rule-crosses-text":
      return ruleNote(fold, node, problem.with)
    case "line-behind-box":
      return `${named(fold, node)} runs through ${named(fold, problem.with)}. Route the line around that box or move the box clear.`
    case "line-crossing":
      return `${named(fold, node)} crosses ${named(fold, problem.with)} ${problem.count === 1 ? "once" : `${String(problem.count)} times`}; ${crossingFix(fold, node, problem.with)}`
    case "line-bends":
      return `${named(fold, node)} bends ${String(problem.count)} times. Move the boxes or reroute the line so it bends at most twice.`
    case "line-corner":
      return `${named(fold, node)} joins ${named(fold, problem.with)} at a corner. Move the end along the side of the box.`
    case "low-contrast":
      return `${node}: its words reach ${String(problem.ratio)}:1 contrast with what lies behind them, under the ${String(problem.min)}:1 a room can read; set them in the theme colour farthest from that fill, or change the fill.`
    case "off-slide":
      return problem.whole
        ? `${node}: it lies wholly off the slide, where no one sees it.`
        : `${node}: it runs ${String(problem.past)} px past the slide's edge, where the slide cuts it off.`
    case "small-text":
      return smallNote(problem)
    case "lone-word":
      return problem.extra > 0
        ? `${node}: Shorten the text or widen its box by ${String(problem.extra)} px to keep the last word with the rest.`
        : `${node}: Shorten the text to keep the last word with the rest.`
    case "broken-word":
      return `${node}: ${quote(problem.word)} breaks across two lines; give the box room for its longest word or use fewer words.`
    case "off-scale":
      if ("corner" in problem)
        return `${node}: radius ${String(problem.corner)} is off the deck's corner scale; the nearest is ${String(problem.to)}.`
      return `${node}: size ${String(problem.size)} is off the deck's type scale; the nearest text style is ${problem.style} (${String(problem.to)}).`
    case "off-palette":
      return `${node}: ${problem.color} is not a theme colour, so a new template will not recolour it; the nearest is ${problem.to} (${doom.deckOf(fold).theme.colors[problem.to]}).`
    case "off-font":
      return `${node}: ${quote(problem.font)} is not the deck's heading or body font (${problem.to.map(quote).join(", ")}).`
    case "missing-image":
      if (problem.unreadable === true)
        return `${named(fold, node)}: its picture file cannot be read, so it shows empty; give it the picture again, or remove it.`
      return `${named(fold, node)}: it is a place for a picture and holds none; give it a picture, or remove it.`
    case "low-resolution":
      return `${named(fold, node)}: its picture is drawn at ${String(problem.scale)} times its own pixels, past the ${String(problem.max)} that stays sharp; give it a larger picture or make the layer smaller.`
    case "placeholder":
      return `${onSlide(fold, node)}: ${quote(problem.words)} is placeholder text that no one can send; write the real words in its place.`
    case "empty-band":
      return bandNote(fold, problem)
    case "title-number":
      return titleNumberNote(fold, problem)
    case "panel-number":
      return panelNumberNote(problem)
    case "squeezed-chart":
      return `${onSlide(fold, node)}: its marks stand ${String(problem.band)} px tall while the words under them take ${String(problem.under)} px; give the chart more height and move the long words beside it or into a note.`
    case "body-gap": {
      const said = `${slideNamed(fold, node)}: the body starts ${String(problem.gap)} px under the title here, and ${String(problem.usual)} px under it on ${String(problem.shared)} of the ${String(problem.of)} slides whose title runs ${counted(problem.lines, "line")}`
      return problem.box === undefined
        ? `${said}; move the body ${moved(problem.usual - problem.gap)} so it starts where theirs does.`
        : `${said}; moved ${moved(problem.usual - problem.gap)}, it would run into the source, so draw it again across ${boxed(problem.box)}, the marks scaled to it and the words at their size.`
    }
    case "source-moves":
      return `${onSlide(fold, node)}: its last line sits at y ${String(problem.y)} here and at y ${String(problem.usual)} on ${slideNamed(fold, problem.on)}; move it ${moved(problem.usual - problem.y)} so the source stays put from slide to slide.`
    case "brand-contrast": {
      const fix =
        problem.readable === undefined
          ? "Darken it until it passes"
          : `Set accent1 to ${problem.readable}, the nearest shade that passes`
      return `The point colour accent1 (${problem.color}) reaches ${String(problem.ratio)}:1 against the background, under the ${String(problem.min)}:1 ${problem.marks ? "highlighted bars and shapes need" : "words in it need"}. ${fix}, or take it from the logo with colors: { accent1: "brand:<domain>" }, which keeps it readable.`
    }
    case "brand-hue":
      return `The point colour accent1 (${problem.color}) sits ${String(problem.gap)} degrees of hue from the ${problem.near === "negative" ? "loss" : "gain"} colour ${problem.near} (${problem.nearColor}), so a reader can take the highlight for a ${problem.near === "negative" ? "loss" : "gain"}. Move accent1 at least ${String(problem.min)} degrees away, or set ${problem.near} to a colour that differs from it.`
    case "font-pair":
      return problem.bodyText
        ? `${quote(problem.heading)} over ${quote(problem.body)} is a pairing that reads as a mistake. Use one family for both, or a serif heading over a sans body.`
        : `${quote(problem.body)} is a display face, hard to read at body size. Set the body in a sans or serif text face, or use ${quote(problem.heading)} for both.`
    case "icon-off-style":
      return `${named(fold, node)}: the ${problem.style} style uses no icons; remove this icon and let the words say what it meant.`
    case "em-dash":
      return problem.to === "n/a"
        ? `${named(fold, node)}: a lone dash marks a missing value; write "n/a".`
        : `${named(fold, node)}: ${quote(problem.words)} uses ${problem.count === 1 ? "a dash" : `${String(problem.count)} dashes`} as punctuation; write ${quote(problem.to)}, or use a colon, parentheses, two sentences, or "to" for a range.`
    case "accent-bar":
      return `${named(fold, node)}: ${accentBarNote(problem)}`
    case "middle-dot":
      return `${named(fold, node)}: ${quote(problem.words)} joins labels with ${problem.count === 1 ? "a dot" : `${String(problem.count)} dots`}; write ${quote(problem.to)}, or put each label on its own line.`
  }
}

export function isMonoFont(fold: doom.Doom, font: string): boolean {
  const { theme, size, values } = doom.deckOf(fold)
  return doom.familyOf(font) === variablesOf(theme, size, values)["font.mono"]
}

export const spoken = (fold: doom.Doom, problem: Finding): boolean =>
  problem.code !== "off-font" || !isMonoFont(fold, problem.font)

export const worded = (fold: doom.Doom, problems: readonly Finding[]): readonly Problem[] =>
  problems.flatMap((problem) => (spoken(fold, problem) ? [{ ...problem, note: problemNote(fold, problem) }] : []))
