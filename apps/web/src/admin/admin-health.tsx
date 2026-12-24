import { adminHealthServices, type AdminHealth, type AdminHealthServices, type AdminSource } from "@airdesign/catalog"
import { TriangleAlert } from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { adminCopy, adminDay } from "@/copy/admin-copy"
import {
  adminChecked,
  adminCommit,
  adminNextDeploy,
  adminDeployLine,
  adminDeployNote,
  adminErrorNote,
  adminFault,
  adminHealthCopy,
  adminLastWorked,
  adminLiveSince,
  adminLook,
  adminNewCount,
  adminNotConnected,
  adminPastTwo,
  adminStartedAt,
  adminTryAgain,
  adminUnanswered,
  adminWorking,
} from "@/copy/admin-health-copy"
import { cn } from "@/lib/class-names"
import { longestPause, PauseChart } from "./admin-health-chart"
import { adminReach, adminRow, adminText } from "./admin-nav"
import { ShipRow } from "./admin-overview"
import { AdminHeader, AdminLink, AdminPanel, AdminQuiet, AdminTag, AdminTile } from "./admin-parts"
import { AdminServicePanel, sourceDot, sourceWords, type AdminService } from "./admin-services"

type Name = keyof AdminHealthServices
type Live<Of extends Name> =
  Extract<AdminHealthServices[Of], { state: "live" }> extends { data: infer Data } ? Data : never

export type HealthServices = { readonly [Of in Name]: AdminService<AdminHealthServices[Of]> }

function liveData<Data>(service: AdminService<AdminSource<Data>>) {
  return service.source.state === "live" ? service.source.data : undefined
}

export type Database = { readonly state: "live" | "waiting" | "unanswered"; readonly again: () => void }

type Check = { readonly label: string; readonly value: ReactNode; readonly note: string; readonly look: boolean }

function unknownNote({ source }: HealthServices[Name], name: Name): string {
  return source.state === "waiting"
    ? adminHealthCopy.checking
    : `${adminHealthCopy.names[name]}: ${sourceWords(source)}`
}

const pending = (
  <span className="flex h-8 items-center">
    <Skeleton tone="line" className="h-4 w-16" />
  </span>
)

function unknown(service: HealthServices[Name], name: Name) {
  return {
    value: service.source.state === "waiting" ? pending : adminHealthCopy.unavailable,
    note: unknownNote(service, name),
    look: false,
  }
}

function runningCheck(health: AdminHealth, deploys: Live<"github"> | undefined): Check {
  const newest = deploys?.newest ?? undefined
  const other = newest !== undefined && (newest.commit !== deploys?.live?.commit || newest.state === "failed")
  return {
    label: adminHealthCopy.running,
    value: health.commit === null ? health.version : adminCommit(health.commit),
    note:
      newest !== undefined && other && (deploys?.live || newest.state === "failed")
        ? adminNextDeploy(newest.commit, newest.state)
        : deploys?.live
          ? adminLiveSince(health.version, deploys.live.at)
          : adminStartedAt(health.version, health.started),
    look: other && (newest.state === "failed" || (newest.state === "live" && deploys?.live !== null)),
  }
}

function servicesCheck(services: HealthServices): Check {
  const states = adminHealthServices.map((name) => ({ name, source: services[name].source }))
  const connected = states.filter(({ source }) => source.state !== "off")
  const broken = connected.find(({ source }) => source.state === "unreachable" || source.state === "unanswered")
  const waiting = connected.some(({ source }) => source.state === "waiting")
  return {
    label: adminHealthCopy.services,
    value: waiting
      ? pending
      : connected.length === 0
        ? adminHealthCopy.noServices
        : adminWorking(connected.filter(({ source }) => source.state === "live").length, connected.length),
    note:
      broken !== undefined
        ? `${adminHealthCopy.names[broken.name]}: ${sourceWords(broken.source)}`
        : waiting
          ? adminHealthCopy.checking
          : adminNotConnected(states.flatMap(({ name, source }) => (source.state === "off" ? [name] : []))),
    look: broken !== undefined,
  }
}

function checksOf(health: AdminHealth, services: HealthServices): readonly Check[] {
  const errors = liveData(services.sentry)
  const delays = liveData(services.posthog)
  const heldToday = delays?.days.at(-1)?.held ?? 0
  return [
    runningCheck(health, liveData(services.github)),
    {
      label: adminHealthCopy.newErrors,
      ...(errors === undefined
        ? unknown(services.sentry, "sentry")
        : { value: errors.sinceDeploy, note: adminHealthCopy.since[errors.from], look: errors.sinceDeploy > 0 }),
    },
    {
      label: adminHealthCopy.longestToday,
      ...(delays === undefined
        ? unknown(services.posthog, "posthog")
        : {
            value: longestPause(delays),
            note: delays.days.at(-1)?.longest == null ? adminHealthCopy.noPauses : adminPastTwo(heldToday),
            look: heldToday > 0,
          }),
    },
    servicesCheck(services),
  ]
}

function Verdict({
  checks,
  services,
  database,
}: {
  checks: readonly Check[]
  services: HealthServices
  database: Database
}) {
  const states = adminHealthServices.map((name) => services[name].source.state)
  const looks = checks.filter((check) => check.look).length
  const lost = database.state === "unanswered"
  const waiting = !lost && (database.state === "waiting" || states.includes("waiting"))
  const blind =
    liveData(services.sentry)?.from !== "deploy" ||
    liveData(services.github)?.live == null ||
    liveData(services.posthog)?.days.at(-1)?.longest == null
  const words = lost
    ? adminHealthCopy.database
    : waiting
      ? adminHealthCopy.checking
      : looks > 0
        ? adminLook(looks)
        : blind
          ? adminHealthCopy.partly
          : adminHealthCopy.good
  return (
    <div
      tabIndex={-1}
      className="mb-3 flex min-h-14 items-center outline-none max-sm:min-h-17 gap-3 rounded-[var(--shape-card)] border border-line bg-background px-5 py-3 text-[length:var(--type-section)] leading-5 font-semibold text-foreground"
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-2.5 shrink-0 rounded-full",
          waiting ? sourceDot.waiting : lost || looks > 0 ? "bg-negative" : blind ? sourceDot.off : "bg-positive",
        )}
      />
      <p role="status" className="flex-1">
        {words}
      </p>
      {lost ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="relative max-md:after:absolute max-md:after:-inset-2"
          onClick={(event) => {
            event.currentTarget.parentElement?.focus()
            database.again()
          }}
        >
          {adminCopy.tryAgain}
        </Button>
      ) : null}
    </div>
  )
}

function CheckTile({ check }: { check: Check }) {
  return (
    <AdminTile
      label={
        <span className="flex items-center gap-1.5">
          {check.label}
          {check.look ? (
            <TriangleAlert role="img" aria-label={adminHealthCopy.look} className="size-3.5 text-danger-text" />
          ) : null}
        </span>
      }
      value={check.value}
      note={<span className="block min-h-[2lh]">{check.note}</span>}
    />
  )
}

function ErrorList({ data }: { data: Live<"sentry"> }) {
  if (data.issues.length === 0) return <AdminQuiet>{adminHealthCopy.noErrors}</AdminQuiet>
  return (
    <ul>
      {data.issues.map((issue) => (
        <li key={issue.link} className={adminRow}>
          <div className="relative min-w-0">
            <a
              href={issue.link}
              target="_blank"
              rel="noreferrer"
              title={issue.title}
              className={cn(adminText.body, adminReach, "block truncate hover:underline")}
            >
              {issue.title}
            </a>
            <div className={cn(adminText.dense, "mt-0.5 flex items-center gap-1.5")}>
              {issue.sinceDeploy ? <AdminTag>{adminHealthCopy.startedAfter[data.from]}</AdminTag> : null}
              <span className="truncate">
                {issue.where === "" ? issue.project : `${issue.project}, ${issue.where}`}
              </span>
            </div>
          </div>
          <div className={cn(adminText.dense, "shrink-0 text-end tabular-nums")}>
            <div>{adminErrorNote(issue.people, issue.events)}</div>
            <div className="mt-0.5">{adminDay(issue.seen)}</div>
          </div>
        </li>
      ))}
    </ul>
  )
}

function ServiceRow({ name, service: { source, again } }: { name: Name; service: HealthServices[Name] }) {
  const broken = source.state === "unreachable" || source.state === "unanswered"
  return (
    <li
      tabIndex={-1}
      className={cn(adminRow, "min-h-12 items-center outline-none first:pt-2.5 last:pb-2.5")}
      data-health-service={name}
    >
      <div className="flex min-w-0 flex-1 gap-x-4 gap-y-0.5 max-lg:flex-col">
        <div className={cn(adminText.body, "flex w-56 shrink-0 items-center gap-2")}>
          <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", sourceDot[source.state])} />
          {adminHealthCopy.names[name]}
          <span className={adminText.dense}>{sourceWords(source)}</span>
        </div>
        <p className={cn(adminText.dense, "min-w-0 self-center max-lg:self-start max-lg:ps-3.5")}>
          {source.state === "unreachable"
            ? `${adminFault(name, source.reason)} ${adminLastWorked(source.worked)}`
            : source.state === "unanswered"
              ? adminUnanswered(name)
              : adminHealthCopy.uses[name]}
        </p>
      </div>
      <div className="flex w-20 shrink-0 justify-end">
        {broken ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="relative max-md:after:absolute max-md:after:-inset-2"
            aria-label={adminTryAgain(name)}
            onClick={(event) => {
              event.currentTarget.closest("li")?.focus()
              again()
            }}
          >
            {adminCopy.tryAgain}
          </Button>
        ) : source.state === "live" && source.link !== undefined ? (
          <AdminLink href={source.link}>{adminCopy.open}</AdminLink>
        ) : null}
      </div>
    </li>
  )
}

function DeployList({ data, commit }: { data: Live<"github">; commit: string | null }) {
  const { live, newest } = data
  const next = newest !== null && (newest.commit !== live?.commit || newest.state === "failed") ? newest : null
  return (
    <ul>
      {next === null ? null : (
        <ShipRow
          ok={next.state === "running" ? undefined : next.state === "live"}
          title={adminDeployLine(next.commit, next.state)}
          note={adminDeployNote(next.at, next.state)}
          link={next.link}
        />
      )}
      {live === null ? (
        <li className={adminRow}>
          <AdminQuiet>
            {commit === null
              ? adminHealthCopy.noVersion
              : newest === null
                ? adminHealthCopy.noDeploy
                : adminHealthCopy.unknownDeploy}
          </AdminQuiet>
        </li>
      ) : (
        <ShipRow
          ok
          title={adminDeployLine(live.commit, "live")}
          note={adminDeployNote(live.at, "live")}
          link={live.link}
        />
      )}
    </ul>
  )
}

export function AdminHealthView({
  data,
  services,
  database,
}: {
  data: AdminHealth
  services: HealthServices
  database: Database
}) {
  const checks = checksOf(data, services)
  return (
    <>
      <AdminHeader title={adminHealthCopy.health} note={adminChecked(data.at)} />
      <Verdict checks={checks} services={services} database={database} />
      <div className="grid grid-cols-4 gap-3 max-lg:grid-cols-2">
        {checks.map((check) => (
          <CheckTile key={check.label} check={check} />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 max-lg:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-3">
          <AdminServicePanel
            title={adminHealthCopy.errors}
            name="sentry"
            service={services.sentry}
            count={(errors) => adminNewCount(errors.sinceDeploy)}
            height="min-h-70"
          >
            {(errors) => <ErrorList data={errors} />}
          </AdminServicePanel>
          <AdminServicePanel title={adminHealthCopy.deploys} name="github" service={services.github} height="min-h-30">
            {(deploys) => <DeployList data={deploys} commit={data.commit} />}
          </AdminServicePanel>
        </div>
        <AdminServicePanel
          title={adminHealthCopy.pausesTitle}
          name="posthog"
          service={services.posthog}
          height="min-h-100"
        >
          {(delays) => <PauseChart data={delays} />}
        </AdminServicePanel>
      </div>
      <AdminPanel title={adminHealthCopy.services} className="mt-3">
        <ul>
          {adminHealthServices.map((name) => (
            <ServiceRow key={name} name={name} service={services[name]} />
          ))}
        </ul>
      </AdminPanel>
    </>
  )
}
