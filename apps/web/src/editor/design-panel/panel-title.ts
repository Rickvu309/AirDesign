import { designCopy } from "@/copy/design-copy"
import { optionWord } from "@/copy/option-copy"
import type { PanelModel, PanelSection } from "@/design/panel"

const controls = (sections: readonly PanelSection[]) => sections.flatMap((section) => section.strips.flat())

export function panelTitle({ kind, word, nodes, sections, frame }: PanelModel): string {
  if (kind === "many") return designCopy.selected(nodes.length)
  const named = word ?? kind
  if (named === "frame" && frame === "auto") return designCopy.autoFrame
  if (named === "shape") {
    const preset = controls(sections).find(
      (control) => control.trait === "geometry" && control.field === "preset",
    )?.value
    if (typeof preset === "string") return preset === "rect" ? designCopy.square : optionWord("shape.preset", preset)
  }
  if (named === "text" || named === "picture" || named === "icon") return designCopy.titles[named]
  return designCopy.panels[named]
}
