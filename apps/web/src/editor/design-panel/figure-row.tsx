import type * as doom from "@airdesign/doom"
import { useEffect, useRef, useState } from "react"
import { designCopy } from "@/copy/design-copy"
import { NumberField } from "@/design/controls/number"
import type { Palette } from "@/design/color-choices"
import type { PanelControl } from "@/design/panel"
import { type FigurePose, type LiveFigure, liveFigure, poseOf, wrapped } from "@/editing/figure-turn"
import { figureWrites, type EditorClient } from "../deck-session/index"
import { DesignSection } from "./design-sections"

const editorCanvas = "[data-editor-canvas]"
const settle = (done: () => void) => requestAnimationFrame(() => requestAnimationFrame(done))

const field = (name: string, label: string, value: number, low: number, high: number): PanelControl => ({
  trait: "box",
  field: name,
  label,
  kind: name === "azimuth" ? "angle" : "percent",
  look: { name: { show: "inside" }, options: {}, form: "list" },
  desc: { kind: "number", unit: "count", min: low, max: high },
  value,
  mixed: false,
  inherited: false,
  reset: null,
})

export function FigureRow({
  client,
  view,
  block,
  palette,
}: {
  readonly client: EditorClient
  readonly view: doom.Doom
  readonly block: doom.NodeId
  readonly palette: Palette
}) {
  const stored = poseOf(view, block)
  const [draft, setDraft] = useState<FigurePose | null>(null)
  const live = useRef<LiveFigure | null>(null)
  useEffect(
    () => () => {
      live.current?.end()
      live.current = null
    },
    [block],
  )
  if (stored === undefined) return null
  const shown = draft ?? stored
  const drafted = (pose: FigurePose) => {
    const root = document.querySelector(editorCanvas)
    if (live.current === null && root !== null) live.current = liveFigure(root, client.view(), block) ?? null
    live.current?.draw(pose)
    setDraft(pose)
  }
  const written = (pose: FigurePose) => {
    setDraft(null)
    const made = figureWrites(client.view(), client.mint, block, pose)
    if (made !== null) client.push(made.writes)
    const held = live.current
    live.current = null
    if (held !== null) settle(held.end)
  }
  const angle = (degrees: number) => ({ ...shown, azimuth: wrapped(degrees) })
  const apart = (percent: number) => ({ ...shown, apart: percent / 100 })
  return (
    <DesignSection title={designCopy.figure}>
      <div className="grid grid-cols-2 gap-2" data-figure-row>
        <NumberField
          control={field("azimuth", designCopy.figureAngle, shown.azimuth, -100_000, 100_000)}
          palette={palette}
          unit={designCopy.degrees}
          kind="angle"
          onChange={(value) => written(angle(value as number))}
          onDraft={(value) => drafted(angle(value))}
        />
        <NumberField
          control={field("apart", designCopy.figureApart, Math.round(shown.apart * 100), 0, 100)}
          palette={palette}
          unit={designCopy.percent}
          kind="percent"
          onChange={(value) => written(apart(value as number))}
          onDraft={(value) => drafted(apart(value))}
        />
      </div>
    </DesignSection>
  )
}
