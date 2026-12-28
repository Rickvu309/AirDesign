import * as doom from "@airdesign/doom"
import type { PanelModel, PanelSection } from "@/design/panel"
import { choiceDesc, type Desc } from "@/design/control-desc"
import { doomControl } from "./design-controls"
import { borderSections } from "./design-model-border"
import { fillSections } from "./design-model-fills"
import { textSections } from "./design-model-text"
import { kindOf, wordOf } from "@/design/layer-kind"
import { boxCopy } from "@/copy/box-copy"
import { geometryCopy } from "@/copy/geometry-copy"
import { linkCopy, linkFileCopy } from "@/copy/link-copy"
import { shownShape } from "./design-shape-values"
import { propOf } from "@airdesign/doom"
import { designCopy } from "@/copy/design-copy"
import { wholeFraction } from "./design-values"
import type { CaretText, LinkedWords } from "../text/index"

export type ModelInput = {
  readonly view: doom.Doom
  readonly id: doom.NodeId
  readonly theme: doom.Theme
  readonly slides: readonly doom.NodeId[]
  readonly caret?: CaretText | null | undefined
  readonly words?: LinkedWords | null | undefined
  readonly pictureAlpha?: boolean | undefined
}

const alignments = ["left", "center", "right", "top", "middle", "bottom"]
const distributions = ["horizontal", "vertical"]

function alignmentSection(): PanelSection {
  const align = doomControl({ trait: "box", field: "align" }, boxCopy.align, choiceDesc(alignments), {
    value: undefined,
  })
  const distribute = doomControl({ trait: "box", field: "distribute" }, boxCopy.distribute, choiceDesc(distributions), {
    value: undefined,
  })
  return { trait: "alignment", label: null, strips: [[align, distribute]] }
}

function linkSection(input: ModelInput): PanelSection[] {
  const words = input.caret?.node === input.id ? input.caret.words : input.words
  const mixed = words?.mixed === true
  const product = doom.deckProduct(input.view)
  const held = words == null ? propOf(input.view.nodes.get(input.id), "link") : words.link
  const slide = held !== undefined && input.slides.includes(held as doom.NodeId)
  const target = held === undefined ? undefined : slide ? { kind: "slide", slide: held } : { kind: "url", url: held }
  const control = doomControl(
    { trait: "link", field: "target" },
    linkFileCopy[product].target,
    { kind: "link" },
    { value: target, mixed },
    { slides: input.slides },
  )
  return [{ trait: "link", label: linkCopy.section, strips: [[control]] }]
}

const adjustDesc: Desc = {
  kind: "named",
  item: { kind: "number", unit: "count", min: -2_147_483_647, max: 2_147_483_647 },
  max: 8,
}

function geometrySection(view: doom.Doom, id: doom.NodeId): PanelSection[] {
  const node = view.nodes.get(id)
  if (node?.type !== "shape") return []
  const shown = shownShape(propOf(node, "geometry"))
  if (shown === null) return []
  const preset = doomControl({ trait: "geometry", field: "preset" }, geometryCopy.shape, choiceDesc(doom.shapeNames), {
    value: shown.preset,
  })
  const named = Object.keys(shown.adjust).some((name) => geometryCopy.adjust(shown.preset, name) !== undefined)
  const adjust = doomControl(
    { trait: "geometry", field: "adjust" },
    geometryCopy.shape,
    adjustDesc,
    { value: shown.adjust },
    { parent: { preset: shown.preset } },
  )
  const strips = named ? [[preset], [adjust]] : [[preset]]
  return [{ trait: "geometry", label: geometryCopy.section, strips }]
}

const opacityDesc: Desc = { kind: "number", unit: "fraction", min: 0, max: wholeFraction }

function appearanceSection(view: doom.Doom, id: doom.NodeId): PanelSection {
  const held = propOf(view.nodes.get(id), "opacity") ?? 1
  const opacity = doomControl({ trait: "appearance", field: "opacity" }, designCopy.opacity, opacityDesc, {
    value: Math.round(held * wholeFraction),
  })
  return { trait: "appearance", label: designCopy.appearance, strips: [[opacity]] }
}

export function nodeModel(input: ModelInput): PanelModel {
  const { view, id } = input
  const kind = kindOf(view, id)
  const layout = propOf(view.nodes.get(id), "layout")
  const drawn = kind === "shape" || kind === "frame" || kind === "connector" || kind === "picture"
  return {
    node: id,
    nodes: [id],
    kind,
    word: wordOf(view, id),
    ...(layout !== undefined && layout.mode !== "none" ? { frame: "auto" as const } : {}),
    sections: [
      alignmentSection(),
      appearanceSection(view, id),
      ...textSections(input, kind),
      ...fillSections(input, kind),
      ...(drawn ? borderSections(input, kind) : []),
      ...(kind === "text" ? linkSection(input) : []),
      ...geometrySection(view, id),
    ],
  }
}
