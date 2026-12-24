import type { AdminNeed, AdminOverview, AdminPersonNeeds } from "@airdesign/catalog"
import { Gauge, MessageSquare, Moon, TriangleAlert, UserPlus, type LucideIcon } from "lucide-react"
import { useRef, useState } from "react"
import { flushSync } from "react-dom"
import { Button } from "@/components/ui/button"
import { adminCopy, adminDay, adminNeed, adminQuote, adminShowMore } from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { adminText, displayName, followLink, personPath, type AdminNavigate } from "./admin-nav"
import { openingFrom } from "./admin-trail"
import { AdminAvatar, AdminPanel, AdminQuiet } from "./admin-parts"

const shownAtFirst = 5

const icons: Record<AdminNeed["kind"], LucideIcon> = {
  feedback: MessageSquare,
  "aira-failed": TriangleAlert,
  allowance: Gauge,
  "never-started": UserPlus,
  quiet: Moon,
}

function Need({ need }: { need: AdminNeed }) {
  const Icon = icons[need.kind]
  return (
    <li className="flex items-start gap-2">
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className={adminText.body}>{adminNeed(need)}</p>
        {need.kind === "feedback" ? (
          <p className={cn(adminText.dense, "mt-0.5 line-clamp-2 [overflow-wrap:anywhere]")}>
            {adminQuote(need.words)}
          </p>
        ) : null}
      </div>
    </li>
  )
}

function PersonRow({ person, navigate }: { person: AdminPersonNeeds; navigate: AdminNavigate }) {
  const name = displayName(person)
  const newest = person.needs[0]
  return (
    <li className="relative -mx-2 grid grid-cols-[13rem_minmax(0,1fr)_auto] gap-x-6 gap-y-2 rounded-[var(--shape-card)] px-2 py-3 hover:bg-muted/60 max-md:grid-cols-[minmax(0,1fr)_auto]">
      <div className="flex min-w-0 items-center gap-3 self-start">
        <AdminAvatar name={name} />
        <div className="min-w-0">
          <a
            href={personPath(person.email)}
            onClick={followLink(navigate)}
            className={cn(adminText.body, "block truncate font-medium after:absolute after:inset-0")}
          >
            {name}
          </a>
          <div className={cn(adminText.dense, "truncate")}>{person.email}</div>
        </div>
      </div>
      <ul className="flex min-w-0 flex-col gap-1.5 max-md:order-last max-md:col-span-2 max-md:ps-11">
        {person.needs.map((need) => (
          <Need key={need.kind} need={need} />
        ))}
      </ul>
      <span className={cn(adminText.dense, "pt-0.5 text-end tabular-nums")}>
        {newest === undefined || newest.kind === "allowance" ? adminCopy.thisWeek : adminDay(newest.at)}
      </span>
    </li>
  )
}

export function NeedsYou({ needsYou, navigate }: { needsYou: AdminOverview["needsYou"]; navigate: AdminNavigate }) {
  const [all, setAll] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  const showAll = () => {
    flushSync(() => setAll(true))
    list.current?.children[shownAtFirst]?.querySelector("a")?.focus()
  }
  const people = all ? needsYou.people : needsYou.people.slice(0, shownAtFirst)
  return (
    <AdminPanel
      title={adminCopy.needsYou}
      count={needsYou.total === 0 ? undefined : String(needsYou.total)}
      tag={adminCopy.database}
      className="mb-3"
    >
      {people.length === 0 ? (
        <AdminQuiet>{adminCopy.nobodyNeedsYou}</AdminQuiet>
      ) : (
        <ul ref={list} className="-my-1">
          {people.map((person) => (
            <PersonRow key={person.email} person={person} navigate={openingFrom(people, navigate)} />
          ))}
        </ul>
      )}
      {all || needsYou.people.length <= shownAtFirst ? null : (
        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={showAll}>
          {adminShowMore(needsYou.people.length, needsYou.total)}
        </Button>
      )}
    </AdminPanel>
  )
}
