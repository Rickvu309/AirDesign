import type { AdminSource, AdminStorage, AdminStorageData } from "@airdesign/catalog"
import type { ReactNode } from "react"
import {
  adminCopy,
  adminCounted,
  adminDate,
  adminEventsNote,
  adminFilesNote,
  adminGrowth,
  adminRows,
  adminSize,
  adminSizeDay,
  adminStorageRead,
  adminTable,
} from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { adminRow, adminText, displayName, followLink, personPath, type AdminNavigate } from "./admin-nav"
import { AdminHeader, AdminPanel, AdminQuiet, AdminTag, AdminTile } from "./admin-parts"
import { AdminServicePanel, type AdminService } from "./admin-services"
import { storageGrowth, type StorageGrowth } from "./admin-storage-growth"

export type StorageSignals = AdminService<AdminSource<AdminStorageData>>

const shownTables = 12

type Bar = {
  readonly key: string
  readonly name: ReactNode
  readonly note?: string
  readonly value: string
  readonly size: number
}

function Bars({ bars }: { bars: readonly Bar[] }) {
  const most = Math.max(1, ...bars.map((bar) => bar.size))
  return (
    <ul className="flex flex-col gap-3.5">
      {bars.map((bar) => (
        <li key={bar.key}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3">
            <span className={cn(adminText.body, "min-w-0 truncate")}>{bar.name}</span>
            <span className={cn(adminText.dense, "shrink-0 tabular-nums")}>
              {bar.note === undefined ? null : <span className="max-sm:hidden">{bar.note}</span>}
              <span className="ms-3 font-medium text-foreground">{bar.value}</span>
            </span>
          </div>
          <div aria-hidden="true" className="h-2 rounded-sm bg-line">
            <div className="h-2 rounded-sm bg-primary" style={{ width: `${(bar.size / most) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function tableBars({ tables, database }: AdminStorage): Bar[] {
  const shown = tables.slice(0, shownTables)
  const rest = Math.max(0, database - shown.reduce((sum, table) => sum + table.bytes, 0))
  return [
    ...shown.map((table) => ({
      key: table.name,
      name: <span title={table.name}>{adminTable(table.name)}</span>,
      note: adminRows(table.rows),
      value: adminSize(table.bytes),
      size: table.bytes,
    })),
    {
      key: "rest",
      name: adminCopy.everythingElse,
      value: adminSize(rest),
      size: rest,
    },
  ]
}

function Swatch({ className, children }: { className: string; children: string }) {
  return (
    <span className={cn(adminText.dense, "flex items-center gap-1.5")}>
      <span aria-hidden="true" className={cn("size-2.5 rounded-[var(--shape-swatch)]", className)} />
      {children}
    </span>
  )
}

function GrowthChart({ days }: { days: StorageGrowth["days"] }) {
  const top = Math.max(1, ...days.map((each) => each.database ?? 0))
  const last = days.length - 1
  return (
    <div>
      <div className="flex gap-4">
        <Swatch className="bg-primary">{adminCopy.editHistory}</Swatch>
        <Swatch className="bg-primary/35">{adminCopy.everythingElse}</Swatch>
      </div>
      <ul className="mt-3 flex h-56 items-end gap-1 border-b border-line pt-6">
        {days.map((each, at) =>
          each.database === null ? (
            <li key={each.day} aria-label={adminSizeDay(each.day, null)} className="h-full min-w-0 flex-1" />
          ) : (
            <li
              key={each.day}
              title={adminSizeDay(each.day, each)}
              aria-label={adminSizeDay(each.day, each)}
              className="group relative flex h-full min-w-0 flex-1 flex-col justify-end"
            >
              {at === 0 || at === last ? (
                <span
                  aria-hidden="true"
                  style={{ bottom: `calc(${(each.database / top) * 100}% + var(--space-4))` }}
                  className={cn(
                    "absolute text-[length:var(--type-dense)] leading-ui-tight font-medium whitespace-nowrap text-foreground tabular-nums",
                    at === 0 ? "start-0" : "end-0",
                  )}
                >
                  {adminSize(each.database)}
                </span>
              ) : null}
              <span
                data-day-bar=""
                className="flex flex-col gap-0.5 overflow-hidden rounded-t-[var(--shape-segment)] group-hover:opacity-80"
                style={{ height: `${(each.database / top) * 100}%` }}
              >
                <span className="min-h-0 flex-1 bg-primary/35" />
                <span
                  className="shrink-0 bg-primary"
                  style={{ height: `${Math.min(1, each.edits / Math.max(1, each.database)) * 100}%` }}
                />
              </span>
            </li>
          ),
        )}
      </ul>
      <div aria-hidden="true" className={cn(adminText.dense, "mt-2 flex justify-between")}>
        <span>{adminDate(days[0]!.day)}</span>
        <span>{adminCopy.today}</span>
      </div>
    </div>
  )
}

function Held({ title, note, bytes }: { title: string; note: string; bytes: number }) {
  return (
    <li className={adminRow}>
      <div className="min-w-0">
        <div className={adminText.body}>{title}</div>
        <div className={cn(adminText.dense, "mt-0.5 leading-5")}>{note}</div>
      </div>
      <div className={cn(adminText.body, "shrink-0 font-medium tabular-nums")}>{adminSize(bytes)}</div>
    </li>
  )
}

export function AdminStorageView({
  data,
  signals,
  navigate,
}: {
  data: AdminStorage
  signals: StorageSignals
  navigate: AdminNavigate
}) {
  const follow = followLink(navigate)
  const { source } = signals
  const growth = source.state === "live" ? storageGrowth(data, source.data.readings) : undefined
  const { history, pictures, originals } = data
  return (
    <>
      <AdminHeader title={adminCopy.storage} note={adminStorageRead(data.at, data.took)} />
      <div className="grid grid-cols-3 gap-3 max-md:grid-cols-1">
        <AdminTile
          label={adminCopy.database}
          value={adminSize(data.database)}
          note={
            growth === undefined
              ? source.state === "waiting"
                ? adminCopy.checkingGrowth
                : adminCopy.growthUnknown
              : adminGrowth(growth.since)
          }
        />
        <AdminTile
          label={adminCopy.uploadedFiles}
          value={adminSize(originals.bytes)}
          note={adminFilesNote(originals.files)}
        />
        <AdminTile
          label={adminCopy.eventsMonth}
          value={source.state === "live" ? adminCounted(source.data.events.total) : adminCopy.none}
          note={
            source.state === "live"
              ? adminEventsNote(source.data.events.total, source.data.events.free, source.data.at)
              : source.state === "waiting"
                ? adminCopy.askingEvents
                : source.state === "off"
                  ? adminCopy.eventsOff
                  : adminCopy.eventsUnknown
          }
        />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 max-lg:grid-cols-1">
        <AdminPanel title={adminCopy.databaseParts} tag={adminCopy.database}>
          <Bars bars={tableBars(data)} />
        </AdminPanel>
        <div className="flex min-w-0 flex-col gap-3">
          <AdminServicePanel title={adminCopy.databaseByDay} name="posthog" service={signals} height="min-h-72">
            {() =>
              growth === undefined || growth.since === null ? (
                <AdminQuiet>{adminCopy.noReadings}</AdminQuiet>
              ) : (
                <GrowthChart days={growth.days} />
              )
            }
          </AdminServicePanel>
          <AdminPanel title={adminCopy.insideStorage} tag={adminCopy.database} className="flex-1">
            <ul>
              <Held title={adminCopy.pastUndo} note={adminCopy.pastUndoNote} bytes={history.past.bytes} />
              <Held title={adminCopy.picturesInEdits} note={adminCopy.picturesNote} bytes={pictures.history.bytes} />
              <Held
                title={adminCopy.picturesInLayers}
                note={adminCopy.picturesLayersNote}
                bytes={pictures.layers.bytes}
              />
              <Held title={adminCopy.unusedFiles} note={adminCopy.unusedNote} bytes={originals.unused.bytes} />
            </ul>
          </AdminPanel>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 max-lg:grid-cols-1">
        <AdminPanel title={adminCopy.mostStored} tag={adminCopy.database}>
          {data.people.length === 0 ? (
            <AdminQuiet>{adminCopy.nothingStored}</AdminQuiet>
          ) : (
            <Bars
              bars={data.people.map((person) => ({
                key: person.email,
                name: (
                  <span className="flex min-w-0 items-center gap-2">
                    <a
                      href={personPath(person.email)}
                      title={person.email}
                      onClick={follow}
                      className="min-w-0 truncate hover:underline"
                    >
                      {displayName(person)}
                    </a>
                    {person.team ? <AdminTag>{adminCopy.team}</AdminTag> : null}
                  </span>
                ),
                value: adminSize(person.bytes),
                size: person.bytes,
              }))}
            />
          )}
        </AdminPanel>
        <AdminServicePanel title={adminCopy.eventsByName} name="posthog" service={signals} height="min-h-40">
          {({ events }) =>
            events.names.length === 0 ? (
              <AdminQuiet>{adminCopy.noEvents}</AdminQuiet>
            ) : (
              <Bars
                bars={events.names.map(({ name, count }) => ({
                  key: name,
                  name,
                  value: adminCounted(count),
                  size: count,
                }))}
              />
            )
          }
        </AdminServicePanel>
      </div>
    </>
  )
}
