import type { Run } from "@airdesign/catalog"
import { Bell } from "lucide-react"
import { Button } from "@/components/ui/button"
import { airaCopy, airaFileCopy } from "@/copy/aira-copy"
import { checkedCount } from "@/aira/aira-run"
import { useOpenProduct } from "@/lib/open-product"
import "./aira-plan-dock.css"

export function AiraPlanDock({
  run,
  checking,
  onNotify,
}: {
  readonly run: Run
  readonly checking?: string | undefined
  readonly onNotify?: (() => void) | undefined
}) {
  const product = useOpenProduct()
  const done = checkedCount(run)
  const total = run.rows.length
  const latest = run.rows.findIndex((row) => row.state === "checking" && row.key === checking)
  const current = latest >= 0 ? latest : run.rows.findIndex((row) => row.state === "checking")
  const planned = run.rows.findIndex((row) => row.state === "planned")
  const label =
    current >= 0
      ? airaFileCopy[product].checkingSlide(current + 1)
      : planned >= 0
        ? airaCopy.buildingSlides(planned + 1, total)
        : airaFileCopy[product].slidesChecked(done)
  return (
    <div className="flex min-w-0 shrink-0 flex-col gap-1.5 border-b border-line px-3 pt-2.5 pb-2" data-aira-plan>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium tabular-nums">{label}</span>
        {onNotify === undefined ? null : (
          <Button type="button" variant="panel-choice" size="xs" className="h-7 gap-1.5" onClick={onNotify}>
            <Bell className="size-3.5" aria-hidden="true" />
            {airaCopy.notifyWhenDone}
          </Button>
        )}
      </div>
      <progress
        className="aira-run-progress h-1 w-full appearance-none overflow-hidden rounded-full bg-line"
        aria-label={airaFileCopy[product].checkedProgress}
        value={done}
        max={total}
      />
    </div>
  )
}
