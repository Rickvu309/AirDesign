import type { AdminHealthServices } from "@airdesign/catalog"
import { useEffect, useRef, useState } from "react"
import { adminDate } from "@/copy/admin-copy"
import { adminHealthCopy, adminPause, adminPauseCause, adminPauseDay, adminPausePeriod } from "@/copy/admin-health-copy"
import { cn } from "@/lib/class-names"
import { adminText } from "./admin-nav"
import { AdminQuiet } from "./admin-parts"
import { useScrub } from "./admin-scrub"

type Delays = Extract<AdminHealthServices["posthog"], { state: "live" }>["data"]

const second = 1_000
const noticed = 2 * second
const shownPauses = 3

export function PauseChart({ data }: { data: Delays }) {
  const [picked, setPicked] = useState<string | null>(null)
  const scrub = useScrub((at) => setPicked(data.days[at]?.day ?? null))
  const days = useRef<HTMLUListElement>(null)
  useEffect(() => {
    const list = days.current
    const leave = () => setPicked(null)
    list?.addEventListener("pointerleave", leave)
    return () => list?.removeEventListener("pointerleave", leave)
  }, [])
  const longest = Math.max(0, ...data.days.map((each) => each.longest ?? 0))
  const reported = data.days.some((each) => each.longest !== null)
  const step = Math.max(second, Math.ceil(longest / 3 / second) * second)
  const ticks = [3, 2, 1, 0].map((at) => at * step)
  const top = step * 3
  const day = data.days.find((each) => each.day === picked)
  const [first, last] = [data.days[0]?.day ?? "", data.days.at(-1)?.day ?? ""]
  return (
    <div>
      <p className={adminText.dense}>{adminHealthCopy.pausesWhy}</p>
      <p aria-hidden="true" className={cn(adminText.body, "mt-3 mb-4 truncate font-medium tabular-nums")}>
        {day === undefined
          ? adminPausePeriod(first, last, reported ? longest : null)
          : adminPauseDay(day.day, day.longest, day.held)}
      </p>
      <div className="flex gap-3">
        <div aria-hidden="true" className="flex h-60 flex-col justify-between text-end">
          {ticks.map((tick) => (
            <span key={tick} className="-my-2 text-[length:var(--type-caption)] leading-4 text-faint tabular-nums">
              {tick === 0 ? "0" : `${tick / second} s`}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-60">
            <div aria-hidden="true" className="absolute inset-0 flex flex-col justify-between">
              {ticks.map((tick) => (
                <div key={tick} className="h-px bg-line" />
              ))}
            </div>
            <ul
              ref={days}
              aria-label={adminHealthCopy.pausesTitle}
              {...scrub}
              className="relative flex h-full touch-pan-y items-end"
            >
              {data.days.map((each) => (
                <li
                  key={each.day}
                  aria-label={adminPauseDay(each.day, each.longest, each.held)}
                  onPointerEnter={() => setPicked(each.day)}
                  className={cn(
                    "flex h-full min-w-0 flex-1 items-end justify-center rounded-t-[var(--shape-segment)]",
                    picked === each.day && "bg-black/4",
                  )}
                >
                  {each.longest === null ? null : (
                    <div
                      aria-hidden="true"
                      data-pause={each.longest >= noticed ? "long" : "short"}
                      style={{ height: `${(each.longest / top) * 100}%` }}
                      className={cn(
                        "min-h-0.5 w-[70%] max-w-6 rounded-t-[var(--shape-segment)]",
                        each.longest >= noticed ? "bg-negative" : "bg-primary",
                      )}
                    />
                  )}
                </li>
              ))}
            </ul>
          </div>
          <div aria-hidden="true" className={cn(adminText.dense, "mt-2 flex justify-between")}>
            <span>{adminDate(first)}</span>
            <span>{adminDate(last)}</span>
          </div>
        </div>
      </div>
      <div className="mt-4 border-t border-line pt-3">
        {data.pauses.length === 0 ? (
          <AdminQuiet>{reported ? adminHealthCopy.noLongPause : adminHealthCopy.noReports}</AdminQuiet>
        ) : (
          <ul className="flex flex-col gap-1">
            {data.pauses.slice(0, shownPauses).map((pause) => (
              <li
                key={`${pause.at}${pause.route}`}
                title={adminPauseCause(pause.at, pause.lasted, pause.route, pause.tool)}
                className={cn(adminText.dense, "truncate tabular-nums")}
              >
                {adminPauseCause(pause.at, pause.lasted, pause.route, pause.tool)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export function longestPause(data: Delays): string {
  const longest = data.days.at(-1)?.longest ?? null
  return longest === null ? adminHealthCopy.unavailable : adminPause(longest)
}
