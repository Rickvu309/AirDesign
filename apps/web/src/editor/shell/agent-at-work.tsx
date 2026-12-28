import * as doom from "@airdesign/doom"
import { useSyncExternalStore } from "react"
import { agentRunWords, agentShownName } from "@/copy/agent-runs-copy"
import { sameIds, useDoomSlice, type LiveView } from "@/lib/doom-slice"
import type { EditingRuns } from "@/editing/use-editing-now"
import { useOpenProduct } from "@/lib/open-product"
import type { AiraTarget } from "@/aira/aira-target"
import { Tiles } from "@/components/ui/tiles"
import { aroundPlaced, type SlideGeometry } from "@/editing/slide-geometry"

function slideNumberOf(view: doom.Doom, slide: doom.NodeId | undefined): number | undefined {
  const at = slide === undefined ? -1 : doom.slidesOf(view).findIndex((each) => each.id === slide)
  return at < 0 ? undefined : at + 1
}

export function AgentAtWork({
  view,
  editing,
  slide,
  onOpen,
}: {
  readonly view: doom.Doom
  readonly editing: ReadonlySet<string>
  readonly slide: doom.NodeId
  readonly onOpen: () => void
}) {
  const product = useOpenProduct()
  const live = doom.liveRuns(view).filter((run) => editing.has(run.id))
  const [only] = live
  if (only === undefined) return null
  const names = [...new Set(live.map((run) => agentShownName(run.name)))]
  const at = { here: live.length === 1 && only.slide === slide, slide: slideNumberOf(view, only.slide) }
  return (
    <button
      type="button"
      data-agent-at-work=""
      className="pointer-events-auto flex min-w-0 items-center gap-1.5 rounded-[var(--shape-control)] text-quiet outline-hidden [transition:color_var(--ease-micro)] hover:text-foreground focus-visible:text-foreground"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={onOpen}
    >
      <Tiles size={15} />
      <span className="truncate">{agentRunWords[product].editing(names, at)}</span>
    </button>
  )
}

const runsShown = (view: doom.Doom) => [
  ...doom.liveRuns(view).map((run) => `${run.id} ${run.name} ${run.slide ?? ""}`),
  ...doom.slidesOf(view).map((each) => each.id),
]

export function LiveAgentAtWork({
  client,
  editingRuns,
  slide,
  onOpen,
}: {
  readonly client: LiveView
  readonly editingRuns: EditingRuns
  readonly slide: doom.NodeId
  readonly onOpen: () => void
}) {
  useDoomSlice(client, runsShown, sameIds)
  const editing = useSyncExternalStore(editingRuns.subscribe, editingRuns.runs)
  return <AgentAtWork view={client.view()} editing={editing} slide={slide} onOpen={onOpen} />
}

const chip = { size: 35, gap: 8 } as const

export function AiraOnLayers({
  on,
  geometry,
  selected,
  scale,
}: {
  readonly on: AiraTarget | undefined
  readonly geometry: SlideGeometry
  readonly selected: readonly doom.NodeId[]
  readonly scale: number
}) {
  const placed = on?.layers.flatMap((id) => geometry.byId.get(id as doom.NodeId) ?? []) ?? []
  const around = aroundPlaced(placed)
  if (around === null) return null
  const left = around.left * scale
  const top = around.top * scale
  const bottom = around.bottom * scale
  const above = top >= chip.size + chip.gap
  return (
    <>
      {placed.some(({ id }) => selected.includes(id)) ? null : (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute rounded-xs ring-1 ring-primary"
          style={{ left, top, width: (around.right - around.left) * scale, height: bottom - top }}
        />
      )}
      <span
        data-aira-on-layers=""
        className="pointer-events-none absolute grid place-items-center rounded-[var(--shape-card)] bg-white shadow-[var(--shadow-pill)]"
        style={{
          left,
          top: above ? top - chip.size - chip.gap : bottom + chip.gap,
          width: chip.size,
          height: chip.size,
        }}
      >
        <Tiles size={19} />
      </span>
    </>
  )
}
