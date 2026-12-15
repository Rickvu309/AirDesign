import type * as doom from "@airdesign/doom"
import { designCopy } from "@/copy/design-copy"
import { choiceDesc } from "@/design/control-desc"
import { ChoiceControl } from "@/design/controls/choice"
import type { Palette } from "@/design/color-choices"
import type { PanelControl } from "@/design/panel"
import { faceWrites, shownFace } from "../deck-session/face-writes"
import type { EditorClient } from "../deck-session/index"
import { DesignSection } from "./design-sections"

const faces = ["bust", "initials"] as const

export function FaceRow({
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
  const face = shownFace(view, block)
  if (face === undefined) return null
  const control: PanelControl = {
    trait: "appearance",
    field: "face",
    label: designCopy.face,
    kind: "choice",
    look: { name: { show: "above" }, options: {}, form: "segments" },
    desc: choiceDesc(faces),
    value: face,
    mixed: false,
    inherited: false,
    reset: null,
  }
  return (
    <DesignSection title={null}>
      <div data-face-row>
        <ChoiceControl
          control={control}
          palette={palette}
          onChange={(value) => {
            if (value !== "bust" && value !== "initials") return
            const made = faceWrites(client.view(), client.mint, block, value)
            if (made !== null) client.push(made.writes)
          }}
        />
      </div>
    </DesignSection>
  )
}
