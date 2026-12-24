import type { AdminReturnRow, AdminReturning } from "@airdesign/catalog"
import { useRef, useState, type KeyboardEvent } from "react"
import { Button } from "@/components/ui/button"
import {
  adminCopy,
  adminDate,
  adminLeftOut,
  adminOutOf,
  adminPercent,
  adminPlural,
  adminWeekEdited,
  adminWeekMissed,
  adminWeekName,
  adminWeekSince,
} from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { adminText, type AdminNavigate } from "./admin-nav"
import { AdminQuiet, PeopleNamed } from "./admin-parts"

const day = 86_400_000
const enoughForPercent = 10
const steps: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
}

type Place = { readonly row: number; readonly week: number }

function weekOf(row: AdminReturnRow, week: number) {
  const on = (days: number) => new Date(Date.parse(row.from) + (week * 7 + days) * day).toISOString().slice(0, 10)
  return {
    signedUp: row.from,
    from: on(0),
    to: on(6),
    people: row.people,
    back: row.back[week] ?? 0,
    partial: week === row.back.length - 1,
  }
}

function Dots({ row, week }: { row: AdminReturnRow; week: number }) {
  return (
    <span className="flex max-w-12 flex-wrap justify-center gap-1">
      {row.who.map((person) => (
        <span
          key={person.email}
          data-dot={person.weeks.includes(week) ? "back" : "away"}
          className={cn(
            "size-1.5 rounded-full border",
            person.weeks.includes(week) ? "border-primary bg-primary" : "border-field-edge",
          )}
        />
      ))}
    </span>
  )
}

function WeekPeople({ row, week, navigate }: { row: AdminReturnRow; week: number; navigate: AdminNavigate }) {
  const line = weekOf(row, week)
  const came = row.who.filter((person) => person.weeks.includes(week))
  const missed = row.who.filter((person) => !person.weeks.includes(week))
  const away = row.people - line.back
  return (
    <>
      <PeopleNamed who={came} more={line.back - came.length} navigate={navigate} />
      {away === 0 ? null : (
        <div className="mt-3">
          <p className={adminText.dense}>{adminWeekMissed(line.partial)}</p>
          <PeopleNamed who={missed} more={away - missed.length} navigate={navigate} />
        </div>
      )}
    </>
  )
}

export function ReturningGrid({ returning, navigate }: { returning: AdminReturning; navigate: AdminNavigate }) {
  const [chosen, setChosen] = useState<Place | null>(null)
  const table = useRef<HTMLTableElement>(null)
  const { weeks } = returning
  const most = Math.max(0, ...weeks.map((row) => row.back.length))
  const left = adminLeftOut(returning.undated, returning.earlier)
  const stop = chosen ?? { row: 0, week: 0 }
  const row = chosen === null ? undefined : weeks[chosen.row]
  const picked = chosen === null || row === undefined ? undefined : { row, week: chosen.week }
  function move(event: KeyboardEvent, from: Place) {
    const by = steps[event.key]
    if (by === undefined || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    const row = Math.min(weeks.length - 1, Math.max(0, from.row + by[0]))
    const week = Math.min((weeks[row]?.back.length ?? 1) - 1, Math.max(0, from.week + by[1]))
    setChosen({ row, week })
    table.current?.querySelector<HTMLButtonElement>(`[data-week="${String(row)}-${String(week)}"]`)?.focus()
  }
  return (
    <div>
      {weeks.length === 0 ? (
        <>
          <AdminQuiet>{adminCopy.noReturning}</AdminQuiet>
          {left === "" ? null : <p className={cn(adminText.dense, "mt-1")}>{left}</p>}
        </>
      ) : (
        <>
          <div className="-mx-1 scroll-ps-24 overflow-x-auto">
            <table ref={table} className="border-separate border-spacing-1">
              <thead>
                <tr className={adminText.dense}>
                  <th
                    scope="col"
                    className="sticky start-0 z-1 bg-background pe-3 pb-1 text-start font-normal whitespace-nowrap"
                  >
                    {adminCopy.signedUpIn}
                  </th>
                  {Array.from({ length: most }, (_, week) => (
                    <th key={week} scope="col" className="min-w-16 pb-1 text-center font-normal whitespace-nowrap">
                      {adminWeekSince(week)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {weeks.map((row, at) => (
                  <tr key={row.from}>
                    <th
                      scope="row"
                      className="sticky start-0 z-1 bg-background pe-3 text-start font-normal whitespace-nowrap"
                    >
                      <span className={cn(adminText.body, "block")}>{adminDate(row.from)}</span>
                      <span className={adminText.dense}>{adminPlural(row.people, "person", "people")}</span>
                    </th>
                    {row.back.map((back, week) => {
                      const line = weekOf(row, week)
                      const pressed = chosen?.row === at && chosen.week === week
                      const share = row.people < enoughForPercent ? null : back / row.people
                      return (
                        <td key={line.from} className="p-0">
                          <Button
                            variant="slide-card"
                            size="bare"
                            data-week={`${String(at)}-${String(week)}`}
                            aria-label={adminWeekName(line)}
                            aria-pressed={pressed}
                            tabIndex={stop.row === at && stop.week === week ? 0 : -1}
                            onClick={() => setChosen(pressed ? null : { row: at, week })}
                            onKeyDown={(event) => move(event, { row: at, week })}
                            className="h-14 w-full min-w-16"
                          >
                            <span
                              className={cn(
                                "relative flex size-full flex-col items-center justify-center gap-1 overflow-hidden rounded-[var(--shape-control)] border border-line group-hover/button:border-muted-foreground",
                                line.partial && "border-dashed border-field-edge",
                                pressed &&
                                  "border-solid border-primary ring-1 ring-primary group-hover/button:border-primary",
                              )}
                            >
                              {share === null ? null : (
                                <span
                                  aria-hidden="true"
                                  className="absolute inset-0 bg-primary"
                                  style={{ opacity: share * 0.4 }}
                                />
                              )}
                              <span className={cn(adminText.body, "relative font-medium tabular-nums")}>{back}</span>
                              <span className={cn(adminText.dense, "relative leading-4 tabular-nums")}>
                                {share === null ? <Dots row={row} week={week} /> : adminPercent(back, row.people)}
                              </span>
                            </span>
                          </Button>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={cn(adminText.dense, "mt-2")}>{adminCopy.chooseWeek}</p>
          {left === "" ? null : <p className={cn(adminText.dense, "mt-1")}>{left}</p>}
          <div className={cn(picked !== undefined && "mt-3 border-t border-line pt-3")}>
            <p aria-live="polite" className={cn(adminText.body, "font-medium")}>
              {picked === undefined ? null : adminWeekEdited(weekOf(picked.row, picked.week))}
            </p>
            {picked === undefined ? null : <WeekPeople {...picked} navigate={navigate} />}
          </div>
        </>
      )}
    </div>
  )
}

type Split = AdminReturning["agentSplit"]["none"][number]

function Share({ people, back, percents }: Split & { percents: boolean }) {
  return (
    <td className="py-2 ps-3 text-end whitespace-nowrap tabular-nums">
      <span className={people === 0 ? adminText.dense : adminText.body}>
        {people === 0 ? adminCopy.none : adminOutOf(back, people)}
      </span>
      {percents ? (
        <span className={cn(adminText.dense, "inline-block min-w-10")}>
          {people < enoughForPercent ? null : adminPercent(back, people)}
        </span>
      ) : null}
    </td>
  )
}

export function ReturnedByAgent({ agentSplit }: { agentSplit: AdminReturning["agentSplit"] }) {
  if (agentSplit.none.length === 0) return <AdminQuiet>{adminCopy.noWholeWeek}</AdminQuiet>
  const percents = [...agentSplit.connected, ...agentSplit.none].some((share) => share.people >= enoughForPercent)
  return (
    <>
      <table className="w-full">
        <thead>
          <tr className={adminText.dense}>
            <td />
            <th scope="col" className="pb-1 text-end font-normal">
              {adminCopy.withAgent}
            </th>
            <th scope="col" className="pb-1 text-end font-normal">
              {adminCopy.withoutAgent}
            </th>
          </tr>
        </thead>
        <tbody>
          {agentSplit.none.map((none, week) => (
            <tr key={week} className="shadow-[inset_0_1px_0_0_var(--line)]">
              <th scope="row" className={cn(adminText.body, "py-2 text-start font-normal")}>
                {adminWeekSince(week)}
              </th>
              <Share {...(agentSplit.connected[week] ?? { people: 0, back: 0 })} percents={percents} />
              <Share {...none} percents={percents} />
            </tr>
          ))}
        </tbody>
      </table>
      <p className={cn(adminText.dense, "mt-3")}>{adminCopy.byAgentNote}</p>
    </>
  )
}
