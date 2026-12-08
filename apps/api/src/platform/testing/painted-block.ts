import * as doom from "@airdesign/doom"
import type { LayoutFace } from "@airdesign/fonts"
import { block, type Style } from "@airdesign/taste"
import { fontShelf, shelfFolder } from "../../../../../tooling/pdf/font-shelf.mjs"
import { loadMeasure } from "../bake-measure.js"
import { FontSource } from "../font-source.js"

const ownCode = { doom, block, loadMeasure, FontSource }

export const looksOf = (styles: readonly Style[]) =>
  styles.flatMap(({ id, theme, variants }) => [
    { style: id, theme },
    ...variants.map(({ name, theme }) => ({ style: `${id}/${name}`, theme })),
  ])

export type ResolvedText = {
  readonly id: doom.NodeId
  readonly chars: string
  readonly lines: readonly doom.ResolvedLine[]
}

export function resolvedTexts(
  nodes: readonly doom.Resolved[],
  fold: doom.Doom,
  core: Pick<typeof doom, "readNodeId" | "propOf"> = doom,
): readonly ResolvedText[] {
  const found: ResolvedText[] = []
  const visit = (node: doom.Resolved) => {
    const id = core.readNodeId(node.id)
    if (id === undefined) throw new Error(`Invalid node id ${node.id}`)
    const text = core.propOf(fold.nodes.get(id), "text")
    if (text !== undefined && node.text !== null) found.push({ id, chars: text.chars, lines: node.text.lines })
    node.children.forEach(visit)
  }
  nodes.forEach(visit)
  return found
}

export function blockPainter(code: typeof ownCode = ownCode) {
  const offlineFonts = new code.FontSource(fontShelf(shelfFolder), async (url) => {
    throw new Error(`Missing offline font asset ${String(url)}`)
  })
  const ready = new Map<string, LayoutFace | null>()
  const paintedFaces = new Map<LayoutFace, doom.ResolvedFace>()
  return async ({
    name,
    theme,
    size,
    room,
    input,
  }: {
    readonly name: string
    readonly theme: doom.Theme
    readonly size: doom.Props["size"]
    readonly room: Partial<Pick<doom.Props["box"], "w" | "h">>
    readonly input: unknown
  }) => {
    const tree = code.block(name, input, { theme, size, room })
    const { props } = tree
    if (props === undefined || typeof props === "function") throw new Error(`${name} needs resolved props`)
    if (props.box === undefined) throw new Error(`${name} has no box`)
    const placed = { ...tree, props: { ...props, box: { ...props.box, x: 0, y: 0, ...room } } }
    const {
      doom: fold,
      slides: [slide],
    } = code.doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
    if (slide === undefined) throw new Error(`${name} needs a slide`)
    let painted: readonly doom.Resolved[] = []
    const measure = await code.loadMeasure(
      offlineFonts,
      fold,
      (drawing) => {
        painted = code.doom.resolveSlide(fold, slide, (...args) => drawing(...args))
      },
      () => false,
      { requireFonts: true, ready, painted: paintedFaces },
    )
    if (measure === "fonts") throw new Error(`${name} could not load offline fonts`)
    const actualWidth = room.w ?? props.box.w
    if (painted[0]?.box.w !== actualWidth)
      throw new Error(`${name} resolved at ${String(painted[0]?.box.w)} px instead of ${String(actualWidth)} px`)
    const texts = resolvedTexts(painted, fold, code.doom)
    const pending = texts.find(({ lines }) => lines.some((line) => line.pending))
    if (pending !== undefined) throw new Error(`${name} has pending fonts for ${pending.chars}`)
    return { fold, slide, actualWidth, measure, painted, texts }
  }
}
