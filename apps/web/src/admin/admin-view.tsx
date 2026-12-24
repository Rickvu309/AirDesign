import {
  adminPaths,
  type AdminAgents,
  type AdminAgentUse,
  type AdminAira,
  type AdminChanges,
  type AdminFeedback,
  type AdminFeedbackItem,
  type AdminHealth,
  type AdminOverview,
  type AdminPeople,
  type AdminPeriod,
  type AdminPersonView,
  type AdminSource,
  type AdminStorage,
  type AdminWaitlist,
} from "@airdesign/catalog"
import { Button } from "@/components/ui/button"
import { PageToaster } from "@/components/ui/page-notice"
import { Skeleton } from "@/components/ui/skeleton"
import { adminAiraCopy } from "@/copy/admin-aira-copy"
import { adminCopy } from "@/copy/admin-copy"
import { AdminAgentsView } from "./admin-agents"
import { AdminChangesPage } from "./admin-changes"
import { AdminFeedbackPage } from "./admin-feedback"
import { AdminAiraView } from "./admin-aira"
import { AdminFrame } from "./admin-frame"
import type { AdminDesk } from "./admin-load"
import { adminText, displayName, type AdminNavigate } from "./admin-nav"
import { AdminHealthView, type Database, type HealthServices } from "./admin-health"
import { AdminOverviewView } from "./admin-overview"
import { AdminHeader } from "./admin-parts"
import { AdminPeopleView } from "./admin-people"
import { AdminPeriodControl } from "./admin-period"
import { AdminPersonPage } from "./admin-person"
import type { AdminService, IssueLinks, OverviewServices, PersonServices } from "./admin-services"
import { AdminStorageView, type StorageSignals } from "./admin-storage"
import { AdminWaitlistView } from "./admin-waitlist"

type Asked<Data> = Data | "loading" | "failed"

export type AdminPageData =
  | {
      readonly view: "overview"
      readonly overview: Asked<AdminOverview>
      readonly days: AdminPeriod
      readonly onDays: (days: AdminPeriod) => void
    }
  | {
      readonly view: "agents"
      readonly agents: Asked<AdminAgents>
      readonly use: AdminService<AdminSource<AdminAgentUse>>
      readonly days: AdminPeriod
      readonly onDays: (days: AdminPeriod) => void
    }
  | { readonly view: "people"; readonly people: Asked<AdminPeople> }
  | { readonly view: "waitlist"; readonly waitlist: Asked<AdminWaitlist> }
  | { readonly view: "feedback"; readonly feedback: Asked<AdminFeedback>; readonly links: IssueLinks }
  | {
      readonly view: "aira"
      readonly aira: Asked<AdminAira>
      readonly days: AdminPeriod
      readonly onDays: (days: AdminPeriod) => void
    }
  | { readonly view: "health"; readonly health: Asked<AdminHealth>; readonly services: HealthServices }
  | { readonly view: "storage"; readonly storage: Asked<AdminStorage>; readonly signals: StorageSignals }
  | { readonly view: "changes"; readonly changes: Asked<AdminChanges> }
  | { readonly view: "person"; readonly person: Asked<AdminPersonView>; readonly services: PersonServices }

function Waiting() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <Skeleton tone="line" className="h-8 w-48" />
      <Skeleton tone="line" className="h-64 w-full" />
    </div>
  )
}

function Failed({ words = adminCopy.pageFailed, again }: { words?: string; again: () => void }) {
  return (
    <div>
      <p role="alert" className={adminText.dense}>
        {words}
      </p>
      <Button type="button" variant="outline" size="sm" className="mt-3 max-md:h-11" onClick={again}>
        {adminCopy.tryAgain}
      </Button>
    </div>
  )
}

export function AdminView({
  people,
  openFeedback,
  database,
  services,
  page,
  again,
  viewer,
  back = adminPaths.people,
  hideTeam,
  onHideTeam,
  navigate,
  desk,
  onHandled,
}: {
  people: number | undefined
  openFeedback: number | undefined
  database: Database
  services: OverviewServices
  page: AdminPageData
  again: () => void
  viewer: string | null
  back?: string
  hideTeam: boolean
  onHideTeam: (next: boolean) => void
  navigate: AdminNavigate
  desk: AdminDesk
  onHandled: (id: string, handled: AdminFeedbackItem["handled"]) => void
}) {
  const team = { hideTeam, onHideTeam }
  return (
    <AdminFrame
      people={people}
      openFeedback={
        page.view === "feedback" && typeof page.feedback === "object" ? page.feedback.open.total : openFeedback
      }
      database={database.state}
      services={services}
      viewer={viewer}
      active={page.view === "person" ? "people" : page.view}
      inside={
        page.view !== "person" ? undefined : typeof page.person === "object" ? displayName(page.person.person) : ""
      }
      back={back}
      navigate={navigate}
      findPeople={() => desk.people(false)}
    >
      {page.view === "overview" ? (
        page.overview === "loading" ? (
          <Waiting />
        ) : page.overview === "failed" ? (
          <>
            <AdminHeader title={adminCopy.overview}>
              <AdminPeriodControl days={page.days} onDays={page.onDays} />
            </AdminHeader>
            <Failed again={again} />
          </>
        ) : (
          <AdminOverviewView
            data={page.overview}
            services={services}
            days={page.days}
            onDays={page.onDays}
            {...team}
            navigate={navigate}
          />
        )
      ) : page.view === "agents" ? (
        page.agents === "loading" ? (
          <Waiting />
        ) : page.agents === "failed" ? (
          <>
            <AdminHeader title={adminCopy.agents}>
              <AdminPeriodControl days={page.days} onDays={page.onDays} />
            </AdminHeader>
            <Failed again={again} />
          </>
        ) : (
          <AdminAgentsView data={page.agents} use={page.use} days={page.days} onDays={page.onDays} {...team} />
        )
      ) : page.view === "people" ? (
        page.people === "loading" ? (
          <Waiting />
        ) : page.people === "failed" ? (
          <Failed again={again} />
        ) : (
          <AdminPeopleView data={page.people} {...team} navigate={navigate} />
        )
      ) : page.view === "waitlist" ? (
        page.waitlist === "loading" ? (
          <Waiting />
        ) : page.waitlist === "failed" ? (
          <Failed again={again} />
        ) : (
          <AdminWaitlistView data={page.waitlist} {...team} navigate={navigate} />
        )
      ) : page.view === "feedback" ? (
        page.feedback === "loading" ? (
          <Waiting />
        ) : page.feedback === "failed" ? (
          <Failed again={again} />
        ) : (
          <AdminFeedbackPage
            data={page.feedback}
            links={page.links}
            {...team}
            navigate={navigate}
            desk={desk}
            onHandled={onHandled}
          />
        )
      ) : page.view === "aira" ? (
        page.aira === "loading" ? (
          <Waiting />
        ) : page.aira === "failed" ? (
          <>
            <AdminHeader title={adminAiraCopy.aira}>
              <AdminPeriodControl days={page.days} onDays={page.onDays} />
            </AdminHeader>
            <Failed again={again} />
          </>
        ) : (
          <AdminAiraView data={page.aira} days={page.days} onDays={page.onDays} {...team} navigate={navigate} />
        )
      ) : page.view === "health" ? (
        page.health === "loading" ? (
          <Waiting />
        ) : page.health === "failed" ? (
          <Failed again={again} />
        ) : (
          <AdminHealthView data={page.health} services={page.services} database={database} />
        )
      ) : page.view === "storage" ? (
        page.storage === "loading" ? (
          <Waiting />
        ) : page.storage === "failed" ? (
          <Failed words={adminCopy.storageFailed} again={again} />
        ) : (
          <AdminStorageView data={page.storage} signals={page.signals} navigate={navigate} />
        )
      ) : page.view === "changes" ? (
        page.changes === "loading" ? (
          <Waiting />
        ) : page.changes === "failed" ? (
          <Failed again={again} />
        ) : (
          <AdminChangesPage data={page.changes} navigate={navigate} />
        )
      ) : page.person === "loading" ? (
        <Waiting />
      ) : page.person === "failed" ? (
        <p role="alert" className={adminText.dense}>
          {adminCopy.noPerson}
        </p>
      ) : (
        <AdminPersonPage data={page.person} services={page.services} navigate={navigate} desk={desk} />
      )}
      <PageToaster />
    </AdminFrame>
  )
}
