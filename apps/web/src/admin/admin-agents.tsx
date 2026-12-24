import type { AdminAgents, AdminAgentUse, AdminPeriod, AdminSource } from "@airdesign/catalog"
import { useRef, useState, type ReactNode } from "react"
import { flushSync } from "react-dom"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { adminCompared, adminCopy, adminShowMore } from "@/copy/admin-copy"
import {
  adminAgentsCopy,
  adminCallsBefore,
  adminNotTold,
  adminRefusalChange,
  adminRefusedBasis,
  adminRefusedBefore,
  adminRefusedShare,
  adminUsedOf,
} from "@/copy/admin-agents-copy"
import { cn } from "@/lib/class-names"
import { adminRow, adminText } from "./admin-nav"
import { AdminHeader, AdminHideTeam, AdminPanel, AdminQuiet, AdminTag, AdminTile } from "./admin-parts"
import { AdminPeriodControl } from "./admin-period"
import { AdminServicePanel, type AdminService } from "./admin-services"

type Compared = Pick<AdminAgentUse, "calls" | "refused" | "share" | "before">

const shownAtFirst = 4

const head = "pb-2 text-start text-[length:var(--type-dense)] leading-ui-tight font-medium text-muted-foreground"
const cell = "py-2.5 align-top text-[length:var(--type-body)] leading-5 text-foreground"
const number = "ps-4 text-end tabular-nums whitespace-nowrap"
const line = "shadow-[inset_0_-1px_0_0_var(--line)]"

function CallBar({ row, most }: { row: Compared; most: number }) {
  const width = (count: number) => ({ width: `${most === 0 ? 0 : (count / most) * 100}%` })
  return (
    <div aria-hidden="true" className="mt-1.5 flex h-1.5 gap-px">
      <span className="rounded-sm bg-primary" style={width(row.calls - row.refused)} />
      <span
        className={cn("rounded-sm", row.share === null ? "bg-muted-foreground" : "bg-negative")}
        style={width(row.refused)}
      />
    </div>
  )
}

function ShortList<Row>({ rows, children }: { rows: readonly Row[]; children: (shown: readonly Row[]) => ReactNode }) {
  const [all, setAll] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const showAll = () => {
    flushSync(() => setAll(true))
    list.current?.focus()
  }
  return (
    <>
      <div ref={list} tabIndex={-1} className="outline-none">
        {children(all ? rows : rows.slice(0, shownAtFirst))}
      </div>
      {all || rows.length <= shownAtFirst ? null : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="relative mt-3 max-md:after:absolute max-md:after:-inset-2"
          onClick={showAll}
        >
          {adminShowMore(rows.length, rows.length)}
        </Button>
      )}
    </>
  )
}

function UseTable<Row extends Compared>({
  label,
  rows,
  name,
  children,
}: {
  label: string
  rows: readonly Row[]
  name: (row: Row) => string
  children: (row: Row) => ReactNode
}) {
  if (rows.length === 0) return <AdminQuiet>{adminAgentsCopy.noCalls}</AdminQuiet>
  const most = Math.max(...rows.map((row) => row.calls))
  return (
    <ShortList rows={rows}>
      {(shown) => (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className={line}>
                <th className={head}>{label}</th>
                <th className={cn(head, number)}>{adminAgentsCopy.callsColumn}</th>
                <th className={cn(head, number, "max-xl:hidden")}>{adminAgentsCopy.before}</th>
                <th className={cn(head, number)}>{adminAgentsCopy.refused}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={name(row)} className={cn(line, "last:shadow-none")}>
                  <td className={cn(cell, "w-full max-w-0")}>
                    <div className="truncate" title={name(row)}>
                      {children(row)}
                    </div>
                    <CallBar row={row} most={most} />
                  </td>
                  <td className={cn(cell, number)}>{row.calls}</td>
                  <td className={cn(cell, number, "text-muted-foreground max-xl:hidden")}>
                    {row.before?.calls ?? adminCopy.none}
                  </td>
                  <td className={cn(cell, number)}>
                    <div>{adminRefusedShare(row)}</div>
                    <div className={adminText.dense}>{adminRefusedBasis(row)}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </ShortList>
  )
}

function Refusals({ refusals }: { refusals: AdminAgentUse["refusals"] }) {
  if (refusals.length === 0) return <AdminQuiet>{adminAgentsCopy.noRefusals}</AdminQuiet>
  return (
    <ShortList rows={refusals}>
      {(shown) => (
        <ul>
          {shown.map((each) => (
            <li key={each.code} className={adminRow}>
              <div className="min-w-0">
                <div className={cn(adminText.body, "line-clamp-2 min-[1440px]:line-clamp-1")} title={each.words}>
                  {each.words}
                </div>
                <div className={cn(adminText.dense, "mt-1 flex items-center gap-x-2")}>
                  <code className="shrink-0 whitespace-nowrap rounded-[var(--shape-swatch)] bg-muted px-1 font-mono text-[length:var(--type-caption)] text-foreground">
                    {each.code}
                  </code>
                  {each.agents.length === 0 ? null : <span className="truncate">{each.agents.join(", ")}</span>}
                </div>
              </div>
              <div className="shrink-0 text-end tabular-nums">
                <div className={cn(adminText.body, "font-medium")}>{each.count}</div>
                <div className={cn(adminText.dense, "mt-1")}>{adminRefusalChange(each.count, each.before)}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ShortList>
  )
}

function Connected({
  connected,
  used,
  waiting,
}: {
  connected: AdminAgents["connected"]
  used: AdminAgentUse["used"]
  waiting: boolean
}) {
  if (connected.agents.length === 0) return <AdminQuiet>{adminAgentsCopy.noAgents}</AdminQuiet>
  const usedBy = new Map(used?.agents.map((each) => [each.agent, each.used]))
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr className={line}>
          <th className={head}>{adminAgentsCopy.agent}</th>
          <th className={cn(head, number)}>{adminAgentsCopy.people}</th>
          <th className={cn(head, number)}>{adminAgentsCopy.used}</th>
        </tr>
      </thead>
      <tbody>
        {connected.agents.map((each) => (
          <tr key={each.agent} className={cn(line, "last:shadow-none")}>
            <td className={cn(cell, "w-full break-words")}>{each.agent}</td>
            <td className={cn(cell, number)}>{each.people}</td>
            <td className={cn(cell, number)}>
              {waiting ? (
                <Skeleton tone="line" className="ms-auto size-4" />
              ) : (
                (usedBy.get(each.agent) ?? adminCopy.none)
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function WaitingLine({ className }: { className: string }) {
  return (
    <div className="flex h-[1lh] items-center">
      <Skeleton tone="line" className={className} />
    </div>
  )
}

const waitingValue = <WaitingLine className="h-6 w-16" />
const waitingNote = <WaitingLine className="h-4 w-32" />

function Totals({
  connected,
  source,
  days,
}: {
  connected: number
  source: AdminService<AdminSource<AdminAgentUse>>["source"]
  days: AdminPeriod
}) {
  const waiting = source.state === "waiting"
  const use = source.state === "live" ? source.data : undefined
  const noValue = waiting ? waitingValue : adminCopy.none
  const noNote = waiting ? waitingNote : adminNotTold(adminCopy.sourceNames.posthog)
  const used = use?.used ?? null
  return (
    <div aria-busy={waiting} className="mb-3 grid grid-cols-3 gap-3 max-lg:grid-cols-1">
      <AdminTile
        label={adminAgentsCopy.calls}
        value={use?.calls ?? noValue}
        note={use === undefined ? noNote : adminCallsBefore(use.before, days)}
      />
      <AdminTile
        label={adminAgentsCopy.refused}
        value={use === undefined ? noValue : adminRefusedShare(use)}
        note={use === undefined ? noNote : `${adminRefusedBasis(use)}${adminRefusedBefore(use.before)}`}
      />
      <AdminTile
        label={adminAgentsCopy.connected}
        value={connected}
        note={waiting ? waitingNote : used === null ? adminAgentsCopy.usedUnknown : adminUsedOf(used.total, days)}
      />
    </div>
  )
}

export function AdminAgentsView({
  data: { at, period, hideTeam: teamHidden, hidden, connected },
  use,
  hideTeam,
  onHideTeam,
  days,
  onDays,
}: {
  data: AdminAgents
  use: AdminService<AdminSource<AdminAgentUse>>
  hideTeam: boolean
  onHideTeam: (next: boolean) => void
  days: AdminPeriod
  onDays: (days: AdminPeriod) => void
}) {
  const stale = days !== period.days || hideTeam !== teamHidden
  const service = stale ? { ...use, source: { state: "waiting" } as const } : use
  const { source } = service
  const asked = source.state === "waiting" || source.state === "live"
  return (
    <>
      <AdminHeader title={adminCopy.agents} note={adminCompared(at, period.days)}>
        <AdminPeriodControl days={days} onDays={onDays} />
        <AdminHideTeam hideTeam={hideTeam} hidden={hidden} onHideTeam={onHideTeam} />
      </AdminHeader>
      <Totals connected={connected.total} source={source} days={days} />
      <div className="grid grid-cols-2 gap-3 max-lg:grid-cols-1">
        <AdminServicePanel title={adminAgentsCopy.callsTitle} name="posthog" service={service} height="min-h-76">
          {(live) => (
            <UseTable label={adminAgentsCopy.agent} rows={live.agents} name={(row) => row.agent}>
              {(row) => row.agent}
            </UseTable>
          )}
        </AdminServicePanel>
        <AdminPanel title={adminAgentsCopy.connected}>
          <Connected
            connected={connected}
            waiting={source.state === "waiting"}
            used={source.state === "live" ? source.data.used : null}
          />
        </AdminPanel>
        {asked ? (
          <>
            <AdminServicePanel
              title={adminAgentsCopy.refusalsTitle}
              name="posthog"
              service={service}
              height="min-h-72 max-[1439px]:min-h-96"
            >
              {(live) => <Refusals refusals={live.refusals} />}
            </AdminServicePanel>
            <AdminServicePanel
              title={adminAgentsCopy.toolsTitle}
              name="posthog"
              service={service}
              height="min-h-72 max-[1439px]:min-h-96"
            >
              {(live) => (
                <UseTable label={adminAgentsCopy.tool} rows={live.tools} name={(row) => row.tool}>
                  {(row) => <AdminTag>{row.tool}</AdminTag>}
                </UseTable>
              )}
            </AdminServicePanel>
          </>
        ) : null}
      </div>
    </>
  )
}
