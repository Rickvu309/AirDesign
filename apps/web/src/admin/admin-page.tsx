import { useState, type ReactNode } from "react"
import { useAccountProfile } from "@/account/account-profile"
import { useAnswer, useHealthServices, useOverviewServices, usePersonServices } from "./admin-answers"
import { adminLoader, type AdminLoader } from "./admin-load"
import { adminRoute } from "./admin-nav"
import { AdminView, type AdminPageData } from "./admin-view"

export { AdminView, type AdminPageData }

const defaultLoader = adminLoader()

export function AdminPage({
  path,
  navigate,
  notFound,
  load = defaultLoader,
}: {
  path: string
  navigate: (path: string) => void
  notFound: ReactNode
  load?: AdminLoader
}) {
  const [hideTeam, setHideTeam] = useState(true)
  const viewer = useAccountProfile()?.name ?? null
  const route = adminRoute(path)
  const email = route?.view === "person" ? route.email : null
  const people = useAnswer(route?.view === "people" ? String(hideTeam) : null, () => load.people(hideTeam), true)
  const person = useAnswer(email, () => load.person(hideTeam, email ?? ""), false)
  const health = useAnswer(route?.view === "health" ? "health" : null, () => load.health(), false)
  const healthServices = useHealthServices(load, route?.view === "health")
  const overview = useAnswer(String(hideTeam), () => load.overview(hideTeam), true)
  const personServices = usePersonServices(load, hideTeam, email, person.last?.feedback)
  const services = useOverviewServices(load, hideTeam, overview.last?.feedback)
  if (route === undefined) return notFound
  const asked = { overview, people, person, health }[route.view]
  if ([overview, people, person, health].every((answer) => answer.last === undefined))
    return overview.state === "loading" || asked.state === "loading" ? null : notFound
  const page: AdminPageData =
    route.view === "overview"
      ? { view: "overview", overview: overview.state }
      : route.view === "people"
        ? { view: "people", people: people.state }
        : route.view === "health"
          ? { view: "health", health: health.state, services: healthServices }
          : { view: "person", person: person.state, services: personServices }
  return (
    <AdminView
      people={overview.last?.people}
      database={{
        state: overview.state === "loading" ? "waiting" : overview.state === "failed" ? "unanswered" : "live",
        again: overview.again,
      }}
      services={services}
      page={page}
      again={asked.again}
      viewer={viewer}
      hideTeam={hideTeam}
      onHideTeam={setHideTeam}
      navigate={navigate}
      desk={load}
    />
  )
}
