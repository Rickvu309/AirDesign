import { type AdminPeople, type AdminPerson } from "@airdesign/catalog"
import { Search } from "lucide-react"
import { useState } from "react"
import { Input } from "@/components/ui/input"
import { adminCopy, adminDay, adminMoney, adminNoMatch, adminPeopleCount, adminWhen } from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { adminText, displayName, followLink, personPath, type AdminNavigate } from "./admin-nav"
import { AdminAvatar, AdminHeader, AdminHideTeam, AdminQuiet, AdminTag } from "./admin-parts"

function newestFirst(people: readonly AdminPerson[]): AdminPerson[] {
  return [...people].sort((a, b) => (b.lastActive ?? "").localeCompare(a.lastActive ?? ""))
}

const head = "px-3 py-2.5 text-start text-[length:var(--type-dense)] leading-ui-tight font-medium text-muted-foreground"
const cell = "px-3 py-3 text-[length:var(--type-body)] leading-5 text-foreground"
const number = "text-end tabular-nums"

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
  const [search, setSearch] = useState("")
  const needle = search.trim().toLowerCase()
  const shown = newestFirst(data.people).filter(
    (person) =>
      needle === "" || person.name.toLowerCase().includes(needle) || person.email.toLowerCase().includes(needle),
  )
  const follow = followLink(navigate)
  return (
    <>
      <AdminHeader title={adminCopy.people} note={adminPeopleCount(data.people.length)}>
        <label className="flex h-9 w-72 items-center gap-2 rounded-[var(--shape-card)] border border-line bg-background px-3 text-[length:var(--type-dense)] max-md:w-full">
          <Search aria-hidden="true" className="size-4 shrink-0 text-faint" />
          <Input
            type="search"
            variant="embedded"
            aria-label={adminCopy.search}
            placeholder={adminCopy.search}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="flex-1"
          />
        </label>
        <AdminHideTeam hideTeam={hideTeam} hidden={data.hidden} onHideTeam={onHideTeam} />
      </AdminHeader>
      <div className="overflow-x-auto rounded-[var(--shape-card)] border border-line bg-background px-2">
        <table className="w-full min-w-225 border-collapse">
          <thead>
            <tr className="shadow-[inset_0_-1px_0_0_var(--line)]">
              <th className={head}>{adminCopy.person}</th>
              <th className={head}>{adminCopy.signedUp}</th>
              <th className={head}>{adminCopy.lastActive}</th>
              <th className={cn(head, number)}>{adminCopy.decks}</th>
              <th className={cn(head, number)}>{adminCopy.slides}</th>
              <th className={cn(head, number)}>{adminCopy.airaTurns}</th>
              <th className={cn(head, number)}>{adminCopy.airaCost}</th>
              <th className={head}>{adminCopy.theirAgents}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((person) => {
              const href = personPath(person.email)
              return (
                <tr
                  key={person.email}
                  onClick={(event) => {
                    if (!(event.target instanceof Element) || event.target.closest("a") === null) navigate(href)
                  }}
                  className="cursor-pointer shadow-[inset_0_-1px_0_0_var(--line)] last:shadow-none hover:bg-muted/60"
                >
                  <td className={cell}>
                    <div className="flex items-center gap-3">
                      <AdminAvatar name={displayName(person)} />
                      <div className="min-w-0">
                        <a href={href} onClick={follow} className="block truncate font-medium hover:underline">
                          {displayName(person)}
                        </a>
                        <div className={cn(adminText.dense, "truncate")}>{person.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className={cn(cell, person.signedUp === null && "text-muted-foreground")}>
                    {person.signedUp === null ? adminCopy.beforeDates : adminDay(person.signedUp)}
                  </td>
                  <td className={cell}>{person.lastActive === null ? adminCopy.none : adminWhen(person.lastActive)}</td>
                  <td className={cn(cell, number)}>{person.decks}</td>
                  <td className={cn(cell, number)}>{person.slides}</td>
                  <td className={cn(cell, number)}>{person.airaTurns}</td>
                  <td className={cn(cell, number)}>
                    {person.airaCost === 0 ? adminCopy.none : adminMoney(person.airaCost)}
                  </td>
                  <td className={cell}>
                    {person.agents.length === 0 ? (
                      adminCopy.none
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {person.agents.map((agent) => (
                          <AdminTag key={agent}>{agent}</AdminTag>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {shown.length === 0 ? (
          <div className="px-3 py-6">
            <AdminQuiet>{data.people.length === 0 ? adminCopy.nobody : adminNoMatch(search.trim())}</AdminQuiet>
          </div>
        ) : null}
      </div>
    </>
  )
}
