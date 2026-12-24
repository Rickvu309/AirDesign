import type { AdminAira, AdminPeriod } from "@airdesign/catalog"
import type { ReactNode } from "react"
import {
  adminAiraCopy,
  adminAiraSpan,
  adminCostOver,
  adminFailedNote,
  adminFailedShare,
  adminModelName,
  adminMonthEnd,
  adminMonthSoFar,
  adminPeopleNote,
  adminSlowNote,
  adminTeamCost,
  adminTook,
} from "@/copy/admin-aira-copy"
import { adminCopy, adminMoney } from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { AiraCostChart, ModelSwatch } from "./admin-aira-chart"
import { modelColors } from "./admin-aira-scale"
import { adminText, displayName, followLink, personPath, type AdminNavigate } from "./admin-nav"
import { AdminHeader, AdminHideTeam, AdminPanel, AdminQuiet, AdminTag, AdminTile } from "./admin-parts"
import { AdminPeriodControl } from "./admin-period"

const number = "text-end tabular-nums"

function Table({ heads, children }: { heads: readonly string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="shadow-[inset_0_-1px_0_0_var(--line)]">
            {heads.map((head, at) => (
              <th
                key={head}
                className={cn(
                  adminText.dense,
                  "py-2 ps-4 font-medium whitespace-nowrap first:ps-0",
                  at === 0 ? "text-start" : "text-end",
                )}
              >
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

function Row({ name, cells }: { name: ReactNode; cells: readonly ReactNode[] }) {
  return (
    <tr className="shadow-[inset_0_-1px_0_0_var(--line)] last:shadow-none">
      <td className={cn(adminText.body, "py-2.5")}>{name}</td>
      {cells.map((cell, at) => (
        <td key={at} className={cn(adminText.body, number, "py-2.5 ps-4 whitespace-nowrap")}>
          {cell}
        </td>
      ))}
    </tr>
  )
}

function Models({ data }: { data: AdminAira }) {
  const colors = modelColors(data.models.map((each) => each.model))
  return (
    <Table
      heads={[
        adminAiraCopy.model,
        adminAiraCopy.cost,
        adminAiraCopy.turns,
        adminAiraCopy.failedShort,
        adminAiraCopy.stopped,
        adminAiraCopy.typical,
        adminAiraCopy.slow,
      ]}
    >
      {data.models.map((each) => (
        <Row
          key={each.model}
          name={
            <span className="flex items-center gap-2 whitespace-nowrap">
              <ModelSwatch fill={colors.get(each.model)} />
              {adminModelName(each.model)}
            </span>
          }
          cells={[
            adminMoney(each.cost),
            each.finished,
            each.failed,
            each.stopped,
            each.speed === null ? adminCopy.none : adminTook(each.speed.typical),
            each.speed === null ? adminCopy.none : adminTook(each.speed.slow),
          ]}
        />
      ))}
    </Table>
  )
}

function Costliest({ data, navigate }: { data: AdminAira; navigate: AdminNavigate }) {
  const follow = followLink(navigate)
  return (
    <Table heads={[adminCopy.person, adminAiraCopy.cost, adminAiraCopy.turns, adminAiraCopy.failedShort]}>
      {data.costliest.map((person) => (
        <Row
          key={person.email}
          name={
            <span className="flex items-center gap-2">
              <a
                href={personPath(person.email)}
                onClick={follow}
                title={person.email}
                className="max-w-44 truncate font-medium hover:underline"
              >
                {displayName(person)}
              </a>
              {person.team ? <AdminTag>{adminAiraCopy.team}</AdminTag> : null}
            </span>
          }
          cells={[adminMoney(person.cost), person.finished, person.failed]}
        />
      ))}
    </Table>
  )
}

export function AdminAiraView({
  data,
  days,
  onDays,
  hideTeam,
  onHideTeam,
  navigate,
}: {
  data: AdminAira
  days: AdminPeriod
  onDays: (days: AdminPeriod) => void
  hideTeam: boolean
  onHideTeam: (next: boolean) => void
  navigate: AdminNavigate
}) {
  const { turns, speed, people, month } = data
  const quiet = turns.finished === 0 && turns.open === 0
  return (
    <>
      <AdminHeader title={adminAiraCopy.aira} note={adminAiraSpan(data.from, data.to)}>
        <AdminPeriodControl days={days} onDays={onDays} />
        <AdminHideTeam hideTeam={hideTeam} hidden={data.hidden} onHideTeam={onHideTeam} />
      </AdminHeader>
      <div className="grid grid-cols-5 gap-3 max-xl:grid-cols-2 max-xl:[&>:last-child]:col-span-2">
        <AdminTile
          wholeNote
          label={adminCostOver(data.days)}
          value={adminMoney(data.cost.shown)}
          note={adminTeamCost(data.cost.team, hideTeam)}
        />
        <AdminTile
          wholeNote
          label={adminMonthSoFar(month.month)}
          value={adminMoney(month.shown)}
          note={adminMonthEnd(month.estimate)}
        />
        <AdminTile
          wholeNote
          label={adminAiraCopy.failed}
          value={turns.finished === 0 ? adminCopy.none : adminFailedShare(turns.failed, turns.finished)}
          note={adminFailedNote(turns)}
        />
        <AdminTile
          wholeNote
          label={adminAiraCopy.typicalTurn}
          value={speed === null ? adminCopy.none : adminTook(speed.typical)}
          note={speed === null ? adminAiraCopy.noAnswered : adminSlowNote(speed.slow)}
        />
        <AdminTile
          wholeNote
          label={adminAiraCopy.perPerson}
          value={people.used === 0 ? adminCopy.none : adminMoney(data.cost.shown / people.used)}
          note={
            people.used === 0
              ? adminAiraCopy.noOne
              : adminPeopleNote(people.used, people.reachedAllowance, people.allowance)
          }
        />
      </div>
      <AdminPanel title={adminAiraCopy.perDay} tag={adminCopy.database} className="mt-3">
        {quiet ? <AdminQuiet>{adminAiraCopy.noTurns}</AdminQuiet> : <AiraCostChart data={data} />}
      </AdminPanel>
      {quiet ? null : (
        <div className="mt-3 grid grid-cols-[3fr_2fr] items-start gap-3 max-xl:grid-cols-1">
          <AdminPanel title={adminAiraCopy.byModel} tag={adminCopy.database}>
            <Models data={data} />
          </AdminPanel>
          <AdminPanel title={adminAiraCopy.costMost} tag={adminCopy.database}>
            {data.costliest.length === 0 ? (
              <AdminQuiet>{adminAiraCopy.noFinished}</AdminQuiet>
            ) : (
              <Costliest data={data} navigate={navigate} />
            )}
          </AdminPanel>
        </div>
      )}
    </>
  )
}
