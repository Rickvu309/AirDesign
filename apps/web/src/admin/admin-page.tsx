import type { AdminFeedback } from "@airdesign/catalog"
import { useEffect, useReducer, useRef, useState, type ReactNode } from "react"
import { useAccountProfile } from "@/account/account-profile"
import {
  useAgentUse,
  useAnswer,
  useFeedbackLinks,
  useHealthServices,
  useOverviewServices,
  usePersonServices,
  useStorageSignals,
} from "./admin-answers"
import { withHandled } from "./admin-feedback-lists"
import { useKeptPlace } from "./admin-kept-place"
import { adminLoader, type AdminLoader } from "./admin-load"
import { adminRoute } from "./admin-nav"
import { adminPeriodAddress, readAdminPeriod } from "./admin-period"
import { keepTrail } from "./admin-trail"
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
  const [days, setDays] = useState(() => readAdminPeriod(window.location.search))
  const [, readAddress] = useReducer((reads: number) => reads + 1, 0)
  const viewer = useAccountProfile()?.name ?? null
  const route = adminRoute(path)
  const email = route?.view === "person" ? route.email : null
  const people = useAnswer(route?.view === "people" ? String(hideTeam) : null, () => load.people(hideTeam), true)
  const waitlist = useAnswer(route?.view === "waitlist" ? String(hideTeam) : null, () => load.waitlist(hideTeam), true)
  const shownPeriod = `${String(hideTeam)} ${String(days)}`
  const onAgents = route?.view === "agents"
  const agents = useAnswer(onAgents ? shownPeriod : null, () => load.agents(hideTeam, days), true)
  const agentUse = useAgentUse(load, hideTeam, days, onAgents)
  const person = useAnswer(email, () => load.person(hideTeam, email ?? ""), false)
  const health = useAnswer(route?.view === "health" ? "health" : null, () => load.health(), false)
  const healthServices = useHealthServices(load, route?.view === "health")
  const overview = useAnswer(shownPeriod, () => load.overview(hideTeam, days), true)
  const feedback = useAnswer(route?.view === "feedback" ? String(hideTeam) : null, () => load.feedback(hideTeam), true)
  const changes = useAnswer(route?.view === "changes" ? "changes" : null, () => load.changes(), true)
  const heldFeedback = useRef<AdminFeedback>(undefined)
  useEffect(() => {
    heldFeedback.current = feedback.last
  }, [feedback.last])
  const links = useFeedbackLinks(load, hideTeam, feedback.last)
  const airaKey = route?.view === "aira" ? shownPeriod : null
  const aira = useAnswer(airaKey, () => load.aira(hideTeam, days), true)
  const personServices = usePersonServices(load, hideTeam, email, person.last?.timeline)
  const services = useOverviewServices(load, hideTeam, days, overview.last?.feedback)
  const counted =
    route?.view === "overview" ? overview.last : route?.view === "aira" ? aira.last : onAgents ? agents.last : undefined
  const periodAddress = counted === undefined ? null : adminPeriodAddress(path, days)
  useEffect(() => {
    if (periodAddress !== null) window.history.replaceState(window.history.state, "", periodAddress)
  }, [periodAddress])
  const { back, leave } = useKeptPlace(path)
  const follow = (asked: string) => {
    const next = leave(asked)
    if (route?.view !== "person") keepTrail([])
    const [address = next, search] = next.split("?")
    navigate(address)
    if (search !== undefined) {
      window.history.replaceState(null, "", next)
      readAddress()
    } else if (next === path && periodAddress !== null) window.history.replaceState(null, "", periodAddress)
  }
  const onStorage = route?.view === "storage"
  const storage = useAnswer(onStorage ? "storage" : null, () => load.storage(), true)
  const storageSignals = useStorageSignals(load, onStorage && services.posthog.source.state !== "waiting")
  if (route === undefined) return notFound
  const asked = { overview, people, waitlist, agents, feedback, person, aira, health, storage, changes }[route.view]
  if (
    [overview, people, waitlist, agents, feedback, person, aira, health, storage, changes].every(
      (answer) => answer.last === undefined,
    )
  )
    return overview.state === "loading" || asked.state === "loading" ? null : notFound
  const page: AdminPageData =
    route.view === "overview"
      ? { view: "overview", overview: overview.state, days, onDays: setDays }
      : route.view === "people"
        ? { view: "people", people: people.state }
        : route.view === "feedback"
          ? { view: "feedback", feedback: feedback.state, links }
          : route.view === "aira"
            ? { view: "aira", aira: aira.state, days, onDays: setDays }
            : route.view === "health"
              ? { view: "health", health: health.state, services: healthServices }
              : route.view === "storage"
                ? { view: "storage", storage: storage.state, signals: storageSignals }
                : route.view === "agents"
                  ? { view: "agents", agents: agents.state, use: agentUse, days, onDays: setDays }
                  : route.view === "changes"
                    ? { view: "changes", changes: changes.state }
                    : route.view === "waitlist"
                      ? { view: "waitlist", waitlist: waitlist.state }
                      : { view: "person", person: person.state, services: personServices }
  return (
    <AdminView
      people={overview.last?.people}
      openFeedback={overview.last?.openFeedback}
      database={{
        state: overview.failed ? "unanswered" : overview.state === "loading" ? "waiting" : "live",
        again: overview.again,
      }}
      services={services}
      page={page}
      again={asked.again}
      viewer={viewer}
      back={back}
      hideTeam={hideTeam}
      onHideTeam={setHideTeam}
      navigate={follow}
      desk={{
        ...load,
        takeBack: async (ask) => {
          const result = await load.takeBack(ask)
          changes.again()
          return result
        },
      }}
      onHandled={(id, handled) => {
        changes.again()
        feedback.revise((held) => withHandled(held, id, handled))
        const open = heldFeedback.current && withHandled(heldFeedback.current, id, handled).open.total
        overview.revise((held) => ({
          ...held,
          openFeedback: open ?? held.openFeedback,
          feedback: handled === null ? held.feedback : held.feedback.filter((item) => item.id !== id),
        }))
      }}
    />
  )
}
