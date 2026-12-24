import { adminStages } from "@airdesign/catalog"
import { adminCopy, adminCopyEmails } from "@/copy/admin-copy"
import { peopleColumns } from "./admin-people-columns"
import { sortedBy, type PeopleAsk, type PeopleList } from "./admin-people-list"
import { AdminChoice, AdminChoices, AdminCopy, AdminFilterRow } from "./admin-parts"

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
      <AdminFilterRow>
        <AdminChoices label={adminCopy.stage}>
          <AdminChoice
            pressed={ask.stage === undefined}
            count={counts.all}
            onPress={() => onAsk({ ...ask, stage: undefined })}
          >
            {adminCopy.everyone}
          </AdminChoice>
          {adminStages.map((stage) => (
            <AdminChoice
              key={stage}
              pressed={ask.stage === stage}
              count={counts[stage]}
              onPress={() => onAsk({ ...ask, stage })}
            >
              {adminCopy.stages[stage]}
            </AdminChoice>
          ))}
        </AdminChoices>
        <AdminChoice
          look="chip"
          pressed={ask.aira}
          count={counts.aira}
          onPress={() => onAsk({ ...ask, aira: !ask.aira })}
        >
          {adminCopy.usesAira}
        </AdminChoice>
        <AdminChoice
          look="chip"
          pressed={ask.agent}
          count={counts.agent}
          onPress={() => onAsk({ ...ask, agent: !ask.agent })}
        >
          {adminCopy.hasAgent}
        </AdminChoice>
      </AdminFilterRow>
      <div className="ms-auto flex items-center gap-2 max-md:ms-0 max-md:w-full max-md:justify-between">
        <div className="md:hidden">
          <select
            aria-label={adminCopy.sortBy}
            value={ask.sort}
            onChange={(event) => {
              const column = peopleColumns.find((each) => each.sort === event.target.value)
              if (column !== undefined) onAsk(sortedBy(ask, column.sort))
            }}
            className="h-11 rounded-lg border border-line bg-background px-2 text-[length:var(--type-dense)] text-foreground"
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
