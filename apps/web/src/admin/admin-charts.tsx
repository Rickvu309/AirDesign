import type { AdminOverview } from "@airdesign/catalog"
import { adminCopy, adminDate, adminFunnelNote, adminShare, adminWeekBar } from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { adminText } from "./admin-nav"

const partialFill =
  "border border-primary bg-[repeating-linear-gradient(135deg,var(--primary)_0_1.5px,transparent_1.5px_6px)]"

export function WeekChart({ weeks }: { weeks: AdminOverview["weeks"] }) {
  const most = Math.max(0, ...weeks.map((week) => week.people))
  const step = Math.max(1, Math.ceil(most / 3))
  const ticks = [3, 2, 1, 0].map((at) => at * step)
  const top = step * 3
  return (
    <div className="flex gap-3">
      <div aria-hidden="true" className="flex h-48 flex-col justify-between pt-6 text-end">
        {ticks.map((tick) => (
          <span key={tick} className="-my-2 text-[length:var(--type-caption)] leading-4 text-faint tabular-nums">
            {tick}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative h-48">
          <div aria-hidden="true" className="absolute inset-x-0 top-6 bottom-0 flex flex-col justify-between">
            {ticks.map((tick) => (
              <div key={tick} className={cn("h-px", tick === 0 ? "bg-line" : "border-t border-dashed border-line")} />
            ))}
          </div>
          <ul className="relative flex h-full items-end gap-[6%] px-[4%] pt-6">
            {weeks.map((week) => (
              <li
                key={week.monday}
                aria-label={adminWeekBar(week.monday, week.people, week.partial)}
                className="relative flex h-full flex-1 flex-col items-center justify-end"
              >
                <span
                  aria-hidden="true"
                  style={{ bottom: `calc(${(week.people / top) * 100}% + var(--space-4))` }}
                  className="absolute whitespace-nowrap text-[length:var(--type-dense)] leading-ui-tight font-medium text-foreground tabular-nums"
                >
                  {week.partial ? `${week.people} ${adminCopy.soFar}` : week.people}
                </span>
                <div
                  data-week-bar={week.partial ? "partial" : "whole"}
                  className={cn(
                    "w-full max-w-14 rounded-t-[var(--shape-segment)]",
                    week.partial ? partialFill : "bg-primary",
                  )}
                  style={{ height: `${(week.people / top) * 100}%` }}
                />
              </li>
            ))}
          </ul>
        </div>
        <div aria-hidden="true" className="mt-2 flex gap-[6%] px-[4%]">
          {weeks.map((week) => (
            <span key={week.monday} className={cn(adminText.dense, "flex-1 text-center")}>
              {adminDate(week.monday)}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

export function Funnel({ funnel }: { funnel: AdminOverview["funnel"] }) {
  const steps = [
    { label: adminCopy.signedUp, count: funnel.signedUp },
    { label: adminCopy.madeDeck, count: funnel.madeDeck },
    { label: adminCopy.usedAira, count: funnel.usedAira },
    { label: adminCopy.connectedOwn, count: funnel.connected },
  ]
  return (
    <div className="flex flex-col gap-4">
      {steps.map((step) => (
        <div key={step.label}>
          <div className="mb-1.5 flex justify-between gap-3">
            <span className={adminText.body}>{step.label}</span>
            <span className={cn(adminText.dense, "tabular-nums")}>{adminShare(step.count, funnel.signedUp)}</span>
          </div>
          <div className="h-2 rounded-sm bg-line">
            <div
              className="h-2 rounded-sm bg-primary"
              style={{ width: `${funnel.signedUp === 0 ? 0 : (step.count / funnel.signedUp) * 100}%` }}
            />
          </div>
        </div>
      ))}
      <p className={adminText.dense}>
        {funnel.signedUp === 0 ? adminCopy.nobody : adminFunnelNote(funnel.signedUp, funnel.madeDeck, funnel.connected)}
      </p>
    </div>
  )
}
