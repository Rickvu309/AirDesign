import type { AdminBar, AdminOverview } from "@airdesign/catalog"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { useRef, useState, type KeyboardEvent } from "react"
import { Button } from "@/components/ui/button"
import {
  adminBarName,
  adminBarPeople,
  adminCopy,
  adminDate,
  adminFunnelNote,
  adminMorePeople,
  adminShare,
  adminUndated,
} from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { adminText, displayName, followLink, personPath, type AdminNavigate } from "./admin-nav"
import { AdminAvatar, AdminQuiet } from "./admin-parts"

const partialFill =
  "border border-primary bg-[repeating-linear-gradient(135deg,var(--primary)_0_1.5px,transparent_1.5px_6px)]"
const manyBars = 14
const steps: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 }

function BarPeople({ bar, navigate }: { bar: AdminBar; navigate: AdminNavigate }) {
  const follow = followLink(navigate)
  const more = bar.people - bar.who.length
  return (
    <>
      <p className={cn(adminText.body, "font-medium")}>{adminBarPeople(bar)}</p>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
        {bar.who.map((person) => (
          <li key={person.email} className="min-w-0">
            <a
              href={personPath(person.email)}
              title={person.email}
              onClick={follow}
              className={cn(adminText.body, "flex min-w-0 items-center gap-2 hover:underline")}
            >
              <AdminAvatar name={displayName(person)} />
              <span className="truncate">{displayName(person)}</span>
            </a>
          </li>
        ))}
      </ul>
      {more > 0 ? <p className={cn(adminText.dense, "mt-2")}>{adminMorePeople(more)}</p> : null}
    </>
  )
}

export function PeriodChart({ bars, navigate }: { bars: AdminOverview["bars"]; navigate: AdminNavigate }) {
  const [chosen, setChosen] = useState<number | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const most = Math.max(0, ...bars.map((bar) => bar.people))
  const step = Math.max(1, Math.ceil(most / 3))
  const ticks = [3, 2, 1, 0].map((at) => at * step)
  const top = step * 3
  const last = bars.length - 1
  const many = bars.length > manyBars
  const named = many ? 7 : bars.length > 7 ? 3 : 1
  const gap = many ? "gap-0.5 sm:gap-1" : "gap-1.5 sm:gap-3"
  const bar = chosen === null ? undefined : bars[chosen]
  function move(event: KeyboardEvent, from: number) {
    const by = steps[event.key]
    if (by === undefined) return
    event.preventDefault()
    const next = Math.min(last, Math.max(0, from + by))
    setChosen(next)
    list.current?.querySelectorAll("button")[next]?.focus()
  }
  return (
    <div>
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
            <ul ref={list} className={cn("relative flex h-full px-[2%]", gap)}>
              {bars.map((each, at) => (
                <li key={each.from} className="h-full min-w-0 flex-1">
                  <Button
                    variant="slide-card"
                    size="bare"
                    aria-label={adminBarName(each)}
                    aria-pressed={at === chosen}
                    tabIndex={at === (chosen ?? last) ? 0 : -1}
                    onClick={() => setChosen(at === chosen ? null : at)}
                    onKeyDown={(event) => move(event, at)}
                    className="relative size-full"
                  >
                    <span className="block size-full rounded-t-[var(--shape-segment)] pt-6 group-hover/button:bg-muted/60">
                      <span className="relative flex size-full flex-col items-center justify-end">
                        {many && each.people === 0 ? null : (
                          <span
                            style={{ bottom: `calc(${String((each.people / top) * 100)}% + var(--space-4))` }}
                            className={cn(
                              "absolute font-medium text-foreground tabular-nums",
                              many
                                ? "text-[length:var(--type-caption)] leading-4"
                                : "text-[length:var(--type-dense)] leading-ui-tight",
                            )}
                          >
                            {each.people}
                          </span>
                        )}
                        <span
                          data-bar={each.partial ? "partial" : "whole"}
                          className={cn(
                            "block w-full max-w-14 rounded-t-[var(--shape-segment)]",
                            each.partial ? partialFill : "bg-primary",
                            chosen !== null && at !== chosen && "opacity-35",
                          )}
                          style={{ height: `${String((each.people / top) * 100)}%` }}
                        />
                      </span>
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          </div>
          <div aria-hidden="true" className={cn("mt-2 flex px-[2%]", gap)}>
            {bars.map((each, at) => (
              <span
                key={each.from}
                className={cn(
                  adminText.dense,
                  "flex min-w-0 flex-1 justify-center text-center",
                  named > 1 && "whitespace-nowrap",
                )}
              >
                {(last - at) % named === 0 ? adminDate(each.from) : null}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-4 flex min-h-10 items-start justify-between gap-3 border-t border-line pt-3">
        <div aria-live="polite" className="min-w-0 flex-1">
          {bar === undefined ? (
            <AdminQuiet>{adminCopy.chooseBar}</AdminQuiet>
          ) : (
            <BarPeople bar={bar} navigate={navigate} />
          )}
        </div>
        {chosen === null ? null : (
          <div className="-my-1 flex shrink-0">
            <Button
              variant="ghost"
              size="icon"
              aria-label={adminCopy.barBefore}
              disabled={chosen === 0}
              onClick={() => setChosen(chosen - 1)}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={adminCopy.barAfter}
              disabled={chosen === last}
              onClick={() => setChosen(chosen + 1)}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

export function Funnel({ funnel }: { funnel: AdminOverview["funnel"] }) {
  const stages = [
    { label: adminCopy.signedUp, count: funnel.signedUp },
    { label: adminCopy.madeDeck, count: funnel.madeDeck },
    { label: adminCopy.usedAira, count: funnel.usedAira },
    { label: adminCopy.connectedOwn, count: funnel.connected },
  ]
  return (
    <div className="flex flex-col gap-4">
      {stages.map((step) => (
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
        {funnel.signedUp === 0
          ? adminCopy.nobodyNew
          : adminFunnelNote(funnel.signedUp, funnel.madeDeck, funnel.connected)}
        {funnel.undated === 0 ? null : ` ${adminUndated(funnel.undated)}`}
      </p>
    </div>
  )
}
