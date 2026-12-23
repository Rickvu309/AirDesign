import type { AdminOverview } from "@airdesign/catalog"
import { useState } from "react"
import {
  sampleOverview,
  sampleOverviewEmpty,
  sampleOverviewOff,
  sampleOverviewUnreachable,
  samplePeople,
  samplePerson,
  samplePersonQuiet,
} from "./admin-sample"
import { AdminView, type AdminPageData } from "./admin-page"

const viewer = "Ana Ruiz"

function sample(overview: AdminOverview, page: AdminPageData) {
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
      />
    )
  }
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
}
