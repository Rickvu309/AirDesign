import type { AdminOverview } from "@airdesign/catalog"
import { useEffect, useState } from "react"
import { toast } from "@/components/ui/toast"
import { AddCreditsDialog } from "./admin-add-credits"
import { showAdded } from "./admin-credits"
import {
  sampleOverview,
  sampleOverviewEmpty,
  sampleOverviewOff,
  sampleOverviewUnreachable,
  samplePeople,
  samplePerson,
  samplePersonCredited,
  samplePersonQuiet,
  sampleDesk,
} from "./admin-sample"
import { AdminView, type AdminPageData } from "./admin-page"

const viewer = "Ana Ruiz"

function sample(overview: AdminOverview, page: AdminPageData, desk = sampleDesk) {
  return function AdminScreen() {
    const [hideTeam, setHideTeam] = useState(true)
    return (
      <AdminView
        overview={overview}
        page={page}
        viewer={viewer}
        hideTeam={hideTeam}
        onHideTeam={setHideTeam}
        navigate={() => undefined}
        desk={desk}
      />
    )
  }
}

const PersonCredited = sample(sampleOverview, { view: "person", person: samplePersonCredited })
const PersonBare = sample(sampleOverview, { view: "person", person: samplePerson })

function AddCredits() {
  return (
    <>
      <PersonBare />
      <AddCreditsDialog
        name="Ana Ruiz"
        email="ana@example.com"
        balance={0}
        start={{ amount: "10.00", note: "Thanks for testing the chart tools" }}
        problem=""
        busy={false}
        onAdd={() => undefined}
        onClose={() => undefined}
      />
    </>
  )
}

function CreditsAdded() {
  useEffect(() => {
    const shown = showAdded(1000, "Ana Ruiz", () => undefined)
    return () => {
      toast.dismiss(shown)
    }
  }, [])
  return <PersonCredited />
}

export const screens = {
  "/screens/s95-01-admin-overview": sample(sampleOverview, { view: "overview" }),
  "/screens/s95-02-admin-overview-sources-off": sample(sampleOverviewOff, { view: "overview" }),
  "/screens/s95-03-admin-overview-unreachable": sample(sampleOverviewUnreachable, { view: "overview" }),
  "/screens/s95-04-admin-overview-empty": sample(sampleOverviewEmpty, { view: "overview" }),
  "/screens/s95-05-admin-people": sample(sampleOverview, { view: "people", people: samplePeople }),
  "/screens/s95-06-admin-people-empty": sample(sampleOverviewEmpty, {
    view: "people",
    people: { people: [], hidden: 0 },
  }),
  "/screens/s95-07-admin-person": sample(sampleOverview, { view: "person", person: samplePerson }),
  "/screens/s95-08-admin-person-quiet": sample(sampleOverviewOff, { view: "person", person: samplePersonQuiet }),
  "/screens/s95-09-admin-person-loading": sample(sampleOverview, { view: "person", person: "loading" }),
  "/screens/s95-10-admin-add-credits": AddCredits,
  "/screens/s95-11-admin-credits-added": CreditsAdded,
}
