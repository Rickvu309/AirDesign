import { Button } from "@/components/ui/button"
import { AiraIcon } from "@/aira-body/aira-icon"
import { EditorIcon } from "@/components/ui/editor-icons"

export function PanelSwitch({
  active,
  onPick,
}: {
  active: "agent" | "design"
  onPick?: (panel: "agent" | "design") => void
}) {
  const agent = active === "agent"
  return (
    <div
      className="inline-flex h-8 items-center rounded-lg bg-line p-0.5"
      role="group"
      aria-label="Panel"
      data-keeps-selection
    >
      <Button
        type="button"
        variant="panel-tab"
        size="compact"
        aria-pressed={agent}
        className="gap-1.5"
        {...(onPick === undefined ? {} : { onClick: () => onPick("agent") })}
      >
        <AiraIcon size={14} className={agent ? "text-primary" : "text-quiet"} oneColour={!agent} />
        Agent
      </Button>
      <Button
        type="button"
        variant="panel-tab"
        size="compact"
        aria-pressed={!agent}
        className="gap-1.5"
        {...(onPick === undefined ? {} : { onClick: () => onPick("design") })}
      >
        <EditorIcon name="sliders" size={14} />
        Design
      </Button>
    </div>
  )
}
