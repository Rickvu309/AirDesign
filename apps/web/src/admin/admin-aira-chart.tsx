import type { AdminAira } from "@airdesign/catalog"
import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import { Button } from "@/components/ui/button"
import { adminAiraCopy, adminAxisMoney, adminDayCost, adminModelName } from "@/copy/admin-aira-copy"
import { adminDate, adminMoney } from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { costScale, labelledDays, modelColors, type ModelFill } from "./admin-aira-scale"
import { adminText } from "./admin-nav"
import { useScrub } from "./admin-scrub"
import { usePhone } from "./admin-phone-size"

type Day = AdminAira["daily"][number]

const steps: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 }

const totalOf = (day: Day) => day.costs.reduce((sum, each) => sum + each.cost, 0)

export function ModelSwatch({ fill }: { fill: ModelFill | undefined }) {
  return <span aria-hidden="true" style={fill} className="size-2.5 shrink-0 rounded-[var(--shape-swatch)]" />
}

export function AiraCostChart({ data }: { data: AdminAira }) {
  const [picked, setPicked] = useState<string | null>(null)
  const scrub = useScrub((at) => setPicked(data.daily[at]?.day ?? null))
  const days = useRef<HTMLUListElement>(null)
  useEffect(() => {
    const list = days.current
    const leave = () => setPicked(list?.querySelector<HTMLElement>("li:focus-within")?.dataset.day ?? null)
    list?.addEventListener("pointerleave", leave)
    return () => list?.removeEventListener("pointerleave", leave)
  }, [])
  const colors = modelColors(data.models.map((each) => each.model))
  const scale = costScale(Math.max(0, ...data.daily.map(totalOf)))
  const labelled = labelledDays(data.daily.length, usePhone())
  const day = data.daily.find((each) => each.day === picked)
  const amounts = data.models.map((each) => ({
    model: each.model,
    cost: day === undefined ? each.cost : (day.costs.find((cost) => cost.model === each.model)?.cost ?? 0),
  }))
  const lastDay = data.daily.length - 1
  function move(event: KeyboardEvent, from: number) {
    const by = steps[event.key]
    if (by === undefined) return
    event.preventDefault()
    days.current?.querySelectorAll("button")[Math.min(lastDay, Math.max(0, from + by))]?.focus()
  }
  const today = day !== undefined && day.day === data.to
  return (
    <div>
      <div aria-hidden="true" className="mb-4 flex min-h-5 flex-wrap items-center gap-x-5 gap-y-1.5">
        <span className={cn(adminText.body, "min-w-40 font-medium tabular-nums")}>
          {day === undefined
            ? `${adminDate(data.from)} to ${adminDate(data.to)}, ${adminMoney(data.cost.shown)}`
            : `${adminDate(day.day)}, ${adminMoney(totalOf(day))}${today ? ` ${adminAiraCopy.today}` : ""}`}
        </span>
        {amounts.map((each) => (
          <span key={each.model} className={cn(adminText.dense, "flex items-center gap-1.5 tabular-nums")}>
            <ModelSwatch fill={colors.get(each.model)} />
            {adminModelName(each.model)}
            <span className="text-foreground">{adminMoney(each.cost)}</span>
          </span>
        ))}
      </div>
      <div className="flex gap-3">
        <div aria-hidden="true" className="flex h-48 flex-col justify-between text-end">
          {scale.ticks.map((tick) => (
            <span key={tick} className="-my-2 text-[length:var(--type-caption)] leading-4 text-faint tabular-nums">
              {adminAxisMoney(tick)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-48">
            <div aria-hidden="true" className="absolute inset-0 flex flex-col justify-between">
              {scale.ticks.map((tick) => (
                <div key={tick} className="h-px bg-line" />
              ))}
            </div>
            <ul
              aria-label={adminAiraCopy.perDay}
              ref={days}
              {...scrub}
              className="relative flex touch-pan-y h-full items-end"
            >
              {data.daily.map((each, at) => (
                <li
                  key={each.day}
                  data-day={each.day}
                  onPointerEnter={() => setPicked(each.day)}
                  className={cn(
                    "h-full min-w-0 flex-1 rounded-t-[var(--shape-segment)]",
                    picked === each.day && "bg-black/4",
                  )}
                >
                  <Button
                    variant="slide-card"
                    size="bare"
                    aria-label={adminDayCost(each.day, each.costs)}
                    tabIndex={each.day === (day?.day ?? data.to) ? 0 : -1}
                    onFocus={() => setPicked(each.day)}
                    onBlur={() => setPicked(null)}
                    onKeyDown={(event) => move(event, at)}
                    className="size-full"
                  >
                    <span className="flex size-full flex-col items-center justify-end">
                      <span
                        style={{ height: `${(totalOf(each) / scale.top) * 100}%` }}
                        className="flex w-[70%] max-w-6 flex-col-reverse gap-0.5 overflow-hidden rounded-t-[var(--shape-segment)]"
                      >
                        {data.models.map(({ model }) => {
                          const cost = each.costs.find((part) => part.model === model)?.cost
                          return cost === undefined ? null : (
                            <span
                              key={model}
                              style={{ flexGrow: cost }}
                              className="block min-h-px basis-0 bg-background"
                            >
                              <span style={colors.get(model)} className="block h-full" />
                            </span>
                          )
                        })}
                      </span>
                    </span>{" "}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
          <div aria-hidden="true" className="mt-2 flex h-4">
            {data.daily.map((each, at) => (
              <span key={each.day} className="relative min-w-0 flex-1">
                {labelled(at) ? (
                  <span
                    className={cn(
                      adminText.dense,
                      "absolute whitespace-nowrap",
                      at === data.daily.length - 1 && data.daily.length > 7 ? "end-0" : "start-1/2 -translate-x-1/2",
                    )}
                  >
                    {adminDate(each.day)}
                  </span>
                ) : null}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
