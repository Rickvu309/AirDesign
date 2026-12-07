import * as doom from "@airdesign/doom"
import { type IconProblem, type LineProblem, variablesOf } from "@airdesign/taste"

import type { PictureProblem } from "./picture-quality.js"

type DroppedEdits = {
  readonly code: "block-edits-dropped"
  readonly node: doom.NodeId
  readonly layers: readonly doom.NodeId[]
}

export type Finding = doom.LayoutProblem | PictureProblem | doom.ThemeProblem | IconProblem | LineProblem | DroppedEdits
export type Problem = Finding & { readonly note: string }

function named(fold: doom.Doom, id: doom.NodeId): string {
  const label = doom.propOf(fold.nodes.get(id), "name")
  return label ? `${label} (${id})` : id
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

export function problemNote(fold: doom.Doom, problem: Finding): string {
  const { node } = problem
  switch (problem.code) {
    case "block-edits-dropped":
      return "The block update removed layers with hand edits. Tell the person and offer to undo the update."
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
      return `${named(fold, node)}: the thin rule ${named(fold, problem.with)} runs through its words; use fewer words or a wider box so they clear the rule.`
    case "line-behind-box":
      return `${named(fold, node)} runs through ${named(fold, problem.with)}. Route the line around that box or move the box clear.`
    case "line-crossing":
      return `${named(fold, node)} crosses ${named(fold, problem.with)} ${problem.count === 1 ? "once" : `${String(problem.count)} times`}. Reroute one line or reorder the boxes so the lines clear each other.`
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
      return `${node}: text at ${String(problem.size)} px is under the ${String(problem.min)} px a room can read on this slide.`
    case "lone-word":
      return problem.extra > 0
        ? `${node}: Shorten the text or widen its box by ${String(problem.extra)} px to keep the last word with the rest.`
        : `${node}: Shorten the text to keep the last word with the rest.`
    case "broken-word":
      return `${node}: "${problem.word}" breaks across two lines; give the box room for its longest word or use fewer words.`
    case "off-scale":
      return `${node}: size ${String(problem.size)} is off the deck's type scale; the nearest text style is ${problem.style} (${String(problem.to)}).`
    case "off-palette":
      return `${node}: ${problem.color} is not a theme colour, so a new template will not recolour it; the nearest is ${problem.to} (${doom.deckOf(fold).theme.colors[problem.to]}).`
    case "off-font":
      return `${node}: ${problem.font} is not the deck's heading or body font (${problem.to.join(", ")}).`
    case "missing-image":
      return `${named(fold, node)}: it is a place for a picture and holds none; give it a picture, or remove it.`
    case "low-resolution":
      return `${named(fold, node)}: its picture is drawn at ${String(problem.scale)} times its own pixels, past the ${String(problem.max)} that stays sharp; give it a larger picture or make the layer smaller.`
    case "icon-off-style":
      return `${named(fold, node)}: the ${problem.style} style uses no icons; remove this icon and let the words say what it meant.`
  }
}

export function isMonoFont(fold: doom.Doom, font: string): boolean {
  const { theme, size } = doom.deckOf(fold)
  return doom.familyOf(font) === variablesOf(theme, size)["font.mono"]
}

export const worded = (fold: doom.Doom, problems: readonly Finding[]): readonly Problem[] =>
  problems.flatMap((problem) =>
    problem.code === "off-font" && isMonoFont(fold, problem.font)
      ? []
      : [{ ...problem, note: problemNote(fold, problem) }],
  )
