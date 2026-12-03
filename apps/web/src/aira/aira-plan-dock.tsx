import type { Run } from "@airdesign/catalog"
import { Button } from "@/components/ui/button"
import { airaCopy } from "@/copy/aira-copy"
import { checkedCount } from "@/aira/aira-run"
import { RunThumbnails, type RunSlides } from "@/aira/aira-run-views"
import "./aira-plan-dock.css"

export function AiraPlanDock({
  run,
  slides,
  checking,
  onNotify,
}: {
  readonly run: Run
  readonly slides?: RunSlides | undefined
  readonly checking?: string | undefined
  readonly onNotify?: (() => void) | undefined
}) {
  const done = checkedCount(run)
  const total = run.rows.length
  const latest = run.rows.findIndex((row) => row.state === "checking" && row.key === checking)
  const current = latest >= 0 ? latest : run.rows.findIndex((row) => row.state === "checking")
  const planned = run.rows.findIndex((row) => row.state === "planned")
  const label =
    current >= 0
      ? airaCopy.checkingSlide(current + 1)
      : planned >= 0
        ? airaCopy.buildingSlides(planned + 1, total)
        : airaCopy.slidesChecked(done)
  return (
    <div className="flex min-w-0 shrink-0 flex-col gap-1.5 border-b border-line px-3 pt-2.5 pb-2" data-aira-plan>
      <span className="text-xs font-medium tabular-nums">{label}</span>
      <progress
        className="aira-run-progress h-1 w-full appearance-none overflow-hidden rounded-full bg-line"
        aria-label={airaCopy.checkedProgress}
        value={done}
        max={total}
      />
      <RunThumbnails
        slides={slides}
        current={run.rows[current]?.slide}
        items={run.rows.flatMap(({ slide, state, looked }) => (slide === undefined ? [] : [{ slide, state, looked }]))}
      />
      {onNotify === undefined ? null : (
        <div className="border-t border-line px-2 py-1">
          <Button type="button" variant="ghost" size="xs" onClick={onNotify}>
            {airaCopy.notifyWhenDone}
          </Button>
        </div>
      )}
    </div>
  )
}
