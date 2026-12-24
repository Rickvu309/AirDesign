import type { AdminPeople, AdminPerson } from "@airdesign/catalog"
import { ArrowDownIcon, ArrowUpIcon, Search } from "lucide-react"
import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { adminCopy, adminNoMatch, adminPeopleCount } from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { adminText, displayName, followLink, personPath, type AdminNavigate } from "./admin-nav"
import { AdminAvatar, AdminHeader, AdminHideTeam, AdminQuiet } from "./admin-parts"
import { peopleColumns, StageMark, type PeopleColumn } from "./admin-people-columns"
import { PeopleFilters } from "./admin-people-filters"
import {
  everyone,
  filtered,
  peopleAddress,
  peopleAskRead,
  peopleList,
  sortedBy,
  type PeopleAsk,
  type PeopleSort,
} from "./admin-people-list"
import { rowHeight, useRowsInView } from "./admin-rows"
import { openingFrom } from "./admin-trail"

const cell = "truncate px-3 md:first:ps-5 text-[length:var(--type-body)] leading-5 text-foreground"
const [nameColumn, ...valueColumns] = peopleColumns

function phoneLook(column: PeopleColumn, sort: PeopleSort): string | undefined {
  if (column === nameColumn) return undefined
  const beside = sort === "name" ? everyone.sort : sort
  return column.sort === beside ? "max-md:w-34" : "max-md:hidden"
}

function Head({ column, ask, onAsk }: { column: PeopleColumn; ask: PeopleAsk; onAsk: (next: PeopleAsk) => void }) {
  const sorted = ask.sort === column.sort
  const Arrow = ask.direction === "up" ? ArrowUpIcon : ArrowDownIcon
  return (
    <th
      scope="col"
      aria-sort={sorted ? (ask.direction === "up" ? "ascending" : "descending") : undefined}
      className={cn(
        "sticky top-0 z-10 max-md:top-[calc(3rem+env(safe-area-inset-top))] bg-background px-0.5 py-0 md:first:ps-2.5 font-medium shadow-[inset_0_-1px_0_0_var(--line)]",
        column.width,
        phoneLook(column, ask.sort),
      )}
    >
      <Button
        type="button"
        variant={sorted ? "ghost" : "muted"}
        size="compact"
        title={column.means}
        onClick={() => onAsk(sortedBy(ask, column.sort))}
        className={cn("my-1 w-full max-md:h-9", column.number ? "justify-end" : "justify-start")}
      >
        {column.label}
        {sorted ? <Arrow aria-hidden="true" className={column.number ? "order-first" : undefined} /> : null}
      </Button>
    </th>
  )
}

function Row({
  person,
  index,
  sort,
  navigate,
}: {
  person: AdminPerson
  index: number
  sort: PeopleSort
  navigate: AdminNavigate
}) {
  const href = personPath(person.email)
  return (
    <tr
      aria-rowindex={index + 2}
      style={{ height: rowHeight }}
      onClick={(event) => {
        if (!(event.target instanceof Element) || event.target.closest("a") === null) navigate(href)
      }}
      className="cursor-pointer shadow-[inset_0_-1px_0_0_var(--line)] last:shadow-none hover:bg-muted/60 active:bg-muted"
    >
      <td className={cell}>
        <div className="flex items-center gap-3">
          <AdminAvatar name={displayName(person)} />
          <div className="min-w-0">
            <a
              href={href}
              onClick={followLink(navigate)}
              className="block scroll-mt-16 max-md:scroll-mt-28 truncate font-medium hover:underline"
            >
              {displayName(person)}
            </a>
            <div className={cn(adminText.dense, "flex items-center gap-2")}>
              <span className={sort === "stage" ? "hidden" : "shrink-0 md:hidden"}>
                <StageMark stage={person.stage} />
              </span>
              <span className="truncate" title={person.email}>
                {person.email}
              </span>
            </div>
          </div>
        </div>
      </td>
      {valueColumns.map((column) => (
        <td key={column.sort} className={cn(cell, column.number && "text-end tabular-nums", phoneLook(column, sort))}>
          {column.show(person)}
        </td>
      ))}
    </tr>
  )
}

function Gap({ rows }: { rows: number }) {
  return rows === 0 ? null : (
    <tr aria-hidden="true">
      <td className="p-0" style={{ height: rows * rowHeight }} />
    </tr>
  )
}

function PeopleTable({
  shown,
  ask,
  onAsk,
  navigate,
}: {
  shown: readonly AdminPerson[]
  ask: PeopleAsk
  onAsk: (next: PeopleAsk) => void
  navigate: AdminNavigate
}) {
  const { body, from, to } = useRowsInView(shown.length)
  return (
    <table aria-rowcount={shown.length + 1} className="w-full table-fixed border-collapse md:max-[1439px]:min-w-285">
      <thead>
        <tr>
          {nameColumn === undefined ? null : <Head column={nameColumn} ask={ask} onAsk={onAsk} />}
          {valueColumns.map((column) => (
            <Head key={column.sort} column={column} ask={ask} onAsk={onAsk} />
          ))}
        </tr>
      </thead>
      <tbody ref={body}>
        <Gap rows={from} />
        {shown.slice(from, to).map((person, at) => (
          <Row key={person.email} person={person} index={from + at} sort={ask.sort} navigate={navigate} />
        ))}
        <Gap rows={shown.length - to} />
      </tbody>
    </table>
  )
}

function askInAddress() {
  const address = window.location.search
  return { address, ask: peopleAskRead(address) }
}

function useAddressAsk() {
  const [kept, setKept] = useState(askInAddress)
  const current = kept.address === window.location.search ? kept : askInAddress()
  if (current !== kept) setKept(current)
  const onAsk = (ask: PeopleAsk) => {
    window.history.replaceState(window.history.state, "", peopleAddress(ask))
    setKept({ address: window.location.search, ask })
  }
  return { ask: current.ask, onAsk }
}

export function AdminPeopleView({
  data,
  hideTeam,
  onHideTeam,
  navigate,
}: {
  data: AdminPeople
  hideTeam: boolean
  onHideTeam: (next: boolean) => void
  navigate: AdminNavigate
}) {
  const { ask, onAsk } = useAddressAsk()
  const list = useMemo(() => peopleList(data.people, ask), [data.people, ask])
  const count = adminPeopleCount(list.shown.length, data.people.length)
  const open = openingFrom(list.shown, navigate)
  return (
    <>
      <AdminHeader
        title={adminCopy.people}
        note={ask.stage === undefined ? count : `${count}. ${adminCopy.stageMeans[ask.stage]}.`}
      >
        <label className="flex h-9 max-md:h-11 w-72 items-center gap-2 rounded-[var(--shape-card)] border border-line bg-background px-3 text-[length:var(--type-dense)] max-md:w-full">
          <Search aria-hidden="true" className="size-4 shrink-0 text-faint" />
          <Input
            type="search"
            variant="embedded"
            aria-label={adminCopy.search}
            placeholder={adminCopy.search}
            value={ask.search}
            onChange={(event) => onAsk({ ...ask, search: event.target.value })}
            className="flex-1"
          />
        </label>
        <AdminHideTeam hideTeam={hideTeam} hidden={data.hidden} onHideTeam={onHideTeam} />
      </AdminHeader>
      <PeopleFilters ask={ask} list={list} onAsk={onAsk} />
      <div className="relative overflow-clip rounded-[var(--shape-card)] border border-line bg-background md:max-[1439px]:overflow-x-auto">
        {list.shown.length > 0 ? (
          <PeopleTable shown={list.shown} ask={ask} onAsk={onAsk} navigate={open} />
        ) : (
          <div className="flex flex-col items-start gap-3 px-5 py-6">
            <AdminQuiet>
              {data.people.length === 0
                ? adminCopy.nobody
                : ask.search.trim() === ""
                  ? adminCopy.nobodyFits
                  : adminNoMatch(ask.search.trim())}
            </AdminQuiet>
            {filtered(ask) ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onAsk({ ...everyone, sort: ask.sort, direction: ask.direction })}
              >
                {adminCopy.clearFilters}
              </Button>
            ) : null}
          </div>
        )}
      </div>
    </>
  )
}
