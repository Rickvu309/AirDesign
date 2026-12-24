import { type AdminOverview, type AdminPeople, type AdminPersonView } from "@airdesign/catalog"
import { PageToaster } from "@/components/ui/page-notice"
import { Skeleton } from "@/components/ui/skeleton"
import { adminCopy } from "@/copy/admin-copy"
import { AdminFrame } from "./admin-frame"
import type { AdminCreditDesk } from "./admin-load"
import { adminText, type AdminNavigate } from "./admin-nav"
import { AdminOverviewView } from "./admin-overview"
import { AdminPeopleView } from "./admin-people"
import { AdminPersonPage } from "./admin-person"

export type AdminPageData =
  | { readonly view: "overview" }
  | { readonly view: "people"; readonly people: AdminPeople | "loading" | "failed" }
  | { readonly view: "person"; readonly person: AdminPersonView | "loading" | "failed" }

function Waiting() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <Skeleton tone="line" className="h-8 w-48" />
      <Skeleton tone="line" className="h-64 w-full" />
    </div>
  )
}

function Failed({ words }: { words: string }) {
  return (
    <p role="alert" className={adminText.dense}>
      {words}
    </p>
  )
}

export function AdminView({
  overview,
  page,
  viewer,
  hideTeam,
  onHideTeam,
  navigate,
  desk,
}: {
  overview: AdminOverview
  page: AdminPageData
  viewer: string | null
  hideTeam: boolean
  onHideTeam: (next: boolean) => void
  navigate: AdminNavigate
  desk?: AdminCreditDesk | undefined
}) {
  return (
    <AdminFrame
      overview={overview}
      viewer={viewer}
      active={page.view === "overview" ? "overview" : "people"}
      navigate={navigate}
    >
      {page.view === "overview" ? (
        <AdminOverviewView data={overview} hideTeam={hideTeam} onHideTeam={onHideTeam} navigate={navigate} />
      ) : page.view === "people" ? (
        page.people === "loading" ? (
          <Waiting />
        ) : page.people === "failed" ? (
          <Failed words={adminCopy.pageFailed} />
        ) : (
          <AdminPeopleView data={page.people} hideTeam={hideTeam} onHideTeam={onHideTeam} navigate={navigate} />
        )
      ) : page.person === "loading" ? (
        <Waiting />
      ) : page.person === "failed" ? (
        <Failed words={adminCopy.noPerson} />
      ) : (
        <AdminPersonPage data={page.person} navigate={navigate} desk={desk} />
      )}
      <PageToaster />
    </AdminFrame>
  )
}
