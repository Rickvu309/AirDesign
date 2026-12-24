import { adminStages } from "@airdesign/catalog"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { adminCopy, adminCopyEmails } from "@/copy/admin-copy"
import { peopleColumns } from "./admin-people-columns"
import { sortedBy, type PeopleAsk, type PeopleList } from "./admin-people-list"
import { AdminCopy } from "./admin-parts"

function Choice({
  look,
  pressed,
  count,
  onPress,
  children,
}: {
  look: "panel-tab" | "chip"
  pressed: boolean
  count: number
  onPress: () => void
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      variant={look}
      size={look === "chip" ? "chip" : "sm"}
      className="gap-1.5 max-md:h-9"
      aria-pressed={pressed}
      onClick={onPress}
    >
      {children}
      <span className="font-normal tabular-nums opacity-70">{count}</span>
    </Button>
  )
}

export function PeopleFilters({
  ask,
  list,
  onAsk,
}: {
  ask: PeopleAsk
  list: PeopleList
  onAsk: (next: PeopleAsk) => void
}) {
  const { counts, shown } = list
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label={adminCopy.stage}
        className="flex flex-wrap items-center gap-0.5 rounded-lg bg-line/60 p-0.5"
      >
        <Choice
          look="panel-tab"
          pressed={ask.stage === undefined}
          count={counts.all}
          onPress={() => onAsk({ ...ask, stage: undefined })}
        >
          {adminCopy.everyone}
        </Choice>
        {adminStages.map((stage) => (
          <Choice
            key={stage}
            look="panel-tab"
            pressed={ask.stage === stage}
            count={counts[stage]}
            onPress={() => onAsk({ ...ask, stage })}
          >
            {adminCopy.stages[stage]}
          </Choice>
        ))}
      </div>
      <Choice look="chip" pressed={ask.aira} count={counts.aira} onPress={() => onAsk({ ...ask, aira: !ask.aira })}>
        {adminCopy.usesAira}
      </Choice>
      <Choice look="chip" pressed={ask.agent} count={counts.agent} onPress={() => onAsk({ ...ask, agent: !ask.agent })}>
        {adminCopy.hasAgent}
      </Choice>
      <div className="ms-auto flex items-center gap-2 max-md:ms-0 max-md:w-full max-md:justify-between">
        <div className="md:hidden">
          <select
            aria-label={adminCopy.sortBy}
            value={ask.sort}
            onChange={(event) => {
              const column = peopleColumns.find((each) => each.sort === event.target.value)
              if (column !== undefined) onAsk(sortedBy(ask, column.sort))
            }}
            className="h-9 rounded-lg border border-line bg-background px-2 text-[length:var(--type-dense)] text-foreground"
          >
            {peopleColumns.map((column) => (
              <option key={column.sort} value={column.sort}>
                {column.label}
              </option>
            ))}
          </select>
        </div>
        <AdminCopy
          text={shown.map((person) => person.email).join(", ")}
          label={adminCopyEmails(shown.length)}
          disabled={shown.length === 0}
        />
      </div>
    </div>
  )
}
