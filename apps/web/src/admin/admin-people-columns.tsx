import type { AdminPerson, AdminStage } from "@airdesign/catalog"
import type { ReactNode } from "react"
import { adminCopy, adminDay, adminMoney, adminWhen } from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { AdminTag } from "./admin-parts"
import type { PeopleSort } from "./admin-people-list"

const stageDots: Record<AdminStage, string> = {
  new: "bg-primary",
  active: "bg-positive",
  quiet: "bg-faint",
  "never-started": "border border-faint",
}

export function StageMark({ stage }: { stage: AdminStage }) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", stageDots[stage])} />
      {adminCopy.stages[stage]}
    </span>
  )
}

function Muted({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <span title={title} className="text-muted-foreground">
      {children}
    </span>
  )
}

const none = <Muted>{adminCopy.none}</Muted>

function counted(count: number) {
  return count === 0 ? <Muted>0</Muted> : count
}

function Agents({ agents }: { agents: readonly string[] }) {
  const [first, ...rest] = agents
  if (first === undefined) return none
  return (
    <span className="flex items-center gap-1" title={agents.join(", ")}>
      <span className="min-w-0 truncate">
        <AdminTag>{first}</AdminTag>
      </span>
      {rest.length === 0 ? null : (
        <AdminTag>
          <span aria-hidden="true">{`+${rest.length}`}</span>
          <span className="sr-only">{rest.join(", ")}</span>
        </AdminTag>
      )}
    </span>
  )
}

export type PeopleColumn = {
  readonly sort: PeopleSort
  readonly label: string
  readonly means?: string
  readonly width: string
  readonly number?: true
  readonly show: (person: AdminPerson) => ReactNode
}

export const peopleColumns: readonly PeopleColumn[] = [
  { sort: "name", label: adminCopy.person, width: "", show: () => null },
  { sort: "stage", label: adminCopy.stage, width: "md:w-32", show: (person) => <StageMark stage={person.stage} /> },
  {
    sort: "signed-up",
    label: adminCopy.signedUp,
    width: "md:w-26",
    show: ({ signedUp }) =>
      signedUp === null ? <Muted title={adminCopy.beforeDates}>{adminCopy.none}</Muted> : adminDay(signedUp),
  },
  {
    sort: "last-active",
    label: adminCopy.lastActive,
    width: "md:w-30",
    show: ({ lastActive }) => (lastActive === null ? none : adminWhen(lastActive)),
  },
  {
    sort: "active-days",
    label: adminCopy.activeDays,
    means: adminCopy.activeDaysMean,
    width: "md:w-27",
    number: true,
    show: (person) => counted(person.activeDays),
  },
  { sort: "decks", label: adminCopy.decks, width: "md:w-19", number: true, show: (person) => counted(person.decks) },
  {
    sort: "aira-turns",
    label: adminCopy.airaTurns,
    width: "md:w-26",
    number: true,
    show: (person) => counted(person.airaTurns),
  },
  {
    sort: "aira-cost",
    label: adminCopy.airaCost,
    width: "md:w-26",
    number: true,
    show: ({ airaCost }) => (airaCost === 0 ? none : adminMoney(airaCost)),
  },
  {
    sort: "agents",
    label: adminCopy.theirAgents,
    width: "md:w-36",
    show: (person) => <Agents agents={person.agents} />,
  },
]
