import { adminWaitlists, type AdminWaitingRow, type AdminWaitlist } from "@airdesign/catalog"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { adminCopy, adminCopyEmails, adminDay } from "@/copy/admin-copy"
import { adminWaitingCount, adminWaitlistCopy } from "@/copy/admin-waitlist-copy"
import { cn } from "@/lib/class-names"
import { adminText, displayName, followLink, personPath, type AdminNavigate } from "./admin-nav"
import { AdminAvatar, AdminCopy, AdminHeader, AdminHideTeam, AdminQuiet } from "./admin-parts"
import { openingFrom } from "./admin-trail"

const head = "px-3 py-2.5 text-start text-[length:var(--type-dense)] leading-ui-tight font-medium text-muted-foreground"
const cell = "px-3 py-3 text-[length:var(--type-body)] leading-5 text-foreground"

type ListFilter = "all" | (typeof adminWaitlists)[number]

const filters: readonly { readonly id: ListFilter; readonly label: string }[] = [
  { id: "all", label: adminWaitlistCopy.all },
  ...adminWaitlists.map((id) => ({ id, label: adminWaitlistCopy.names[id] })),
]

function onList(row: AdminWaitingRow, filter: ListFilter) {
  return row.lists.filter((each) => filter === "all" || each.list === filter)
}

function waitingOn(rows: readonly AdminWaitingRow[], filter: ListFilter): AdminWaitingRow[] {
  const latest = (row: AdminWaitingRow) =>
    Math.max(...onList(row, filter).map((each) => Date.parse(each.joined ?? "1970-01-01")))
  return rows.filter((row) => onList(row, filter).length > 0).sort((a, b) => latest(b) - latest(a))
}

function Person({ row, navigate }: { row: AdminWaitingRow; navigate: AdminNavigate }) {
  const name = displayName({ name: row.account?.name ?? "", email: row.email })
  return (
    <div className="flex items-center gap-3">
      <span className="max-md:hidden">
        <AdminAvatar name={name} />
      </span>
      <div className="min-w-0">
        {row.account === null ? (
          <div className="truncate">{row.email}</div>
        ) : (
          <a
            href={personPath(row.email)}
            onClick={followLink(navigate)}
            className="block truncate font-medium hover:underline"
          >
            {name}
          </a>
        )}
        <div className={cn(adminText.dense, "truncate")}>
          {row.account === null ? adminWaitlistCopy.noAccount : row.email}
        </div>
      </div>
    </div>
  )
}

function Joined({ row, list }: { row: AdminWaitingRow; list: (typeof adminWaitlists)[number] }) {
  const waiting = row.lists.find((each) => each.list === list)
  if (waiting === undefined) return null
  return waiting.joined === null ? (
    <span className="text-muted-foreground">{adminWaitlistCopy.dateNotKept}</span>
  ) : (
    adminDay(waiting.joined)
  )
}

export function AdminWaitlistView({
  data,
  hideTeam,
  onHideTeam,
  navigate,
}: {
  data: AdminWaitlist
  hideTeam: boolean
  onHideTeam: (next: boolean) => void
  navigate: AdminNavigate
}) {
  const [filter, setFilter] = useState<ListFilter>("all")
  const shown = waitingOn(data.waiting, filter)
  const open = openingFrom(
    shown.filter((row) => row.account !== null),
    navigate,
  )
  const emails = shown.map((row) => row.email).join(", ")
  return (
    <>
      <AdminHeader title={adminWaitlistCopy.title} note={adminWaitingCount(shown.length)}>
        <AdminHideTeam hideTeam={hideTeam} hidden={data.hidden} onHideTeam={onHideTeam} />
      </AdminHeader>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <div role="group" aria-label={adminWaitlistCopy.title} className="flex flex-wrap gap-1.5">
          {filters.map((each) => (
            <Button
              key={each.id}
              type="button"
              variant="chip"
              size="chip"
              className="gap-1.5"
              aria-pressed={filter === each.id}
              onClick={() => setFilter(each.id)}
            >
              {each.label}
              <span className="tabular-nums opacity-70">{waitingOn(data.waiting, each.id).length}</span>
            </Button>
          ))}
        </div>
        {shown.length === 0 ? null : (
          <div className="ms-auto">
            <AdminCopy text={emails} label={adminCopyEmails(shown.length)} />
          </div>
        )}
      </div>
      <div className="rounded-[var(--shape-card)] border border-line bg-background px-2">
        <table className="w-full table-fixed border-collapse">
          <thead>
            <tr className="shadow-[inset_0_-1px_0_0_var(--line)]">
              <th className={head}>{adminCopy.person}</th>
              {adminWaitlists.map((list) => (
                <th key={list} className={cn(head, "w-44 max-md:w-23")}>
                  {adminWaitlistCopy.joined[list]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.email} className="shadow-[inset_0_-1px_0_0_var(--line)] last:shadow-none">
                <td className={cell}>
                  <Person row={row} navigate={open} />
                </td>
                {adminWaitlists.map((list) => (
                  <td key={list} className={cn(cell, "tabular-nums")}>
                    <Joined row={row} list={list} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 ? (
          <div className="px-3 py-6">
            <AdminQuiet>{adminWaitlistCopy.nobodyWaiting}</AdminQuiet>
          </div>
        ) : null}
      </div>
    </>
  )
}
