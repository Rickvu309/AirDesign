import type { AdminOverview } from "@airdesign/catalog"
import { useEffect, useState } from "react"
import { toast } from "@/components/ui/toast"
import { AddCreditsDialog } from "./admin-add-credits"
import { showAdded } from "./admin-credits"
import { withHandled } from "./admin-feedback-lists"
import { sampleFeedback, sampleFeedbackHard } from "./admin-feedback-sample"
import { sampleChanges } from "./admin-changes-sample"
import { sampleAira, sampleAiraEmpty } from "./admin-aira-sample"
import {
  sampleAgents,
  sampleAgentsEmpty,
  sampleAgentUse,
  sampleAgentUseEmpty,
  sampleAgentUseOff,
  sampleAgentUseWaiting,
} from "./admin-agents-sample"
import {
  sampleOverview,
  sampleOverviewEmpty,
  sampleOverviewMonth,
  sampleOverviewQuarter,
  samplePeople,
  samplePerson,
  samplePersonBusy,
  samplePersonCredited,
  samplePersonQuiet,
  samplePersonServices,
  samplePersonServicesQuiet,
  sampleServices,
  sampleServicesEmpty,
  sampleServicesOff,
  sampleServicesUnreachable,
  sampleServicesWaiting,
  sampleDesk,
  sampleStorage,
  sampleStorageSignals,
  sampleStorageSignalsFirst,
} from "./admin-sample"
import { sampleWaitlist } from "./admin-waitlist-sample"
import {
  sampleHealth,
  sampleHealthServices,
  sampleHealthServicesOff,
  sampleHealthServicesTrouble,
  sampleHealthServicesWaiting,
} from "./admin-health-sample"
import type { HealthServices } from "./admin-health"
import { AdminView, type AdminPageData } from "./admin-page"

const viewer = "Ana Ruiz"

function sample(
  page: AdminPageData,
  services = sampleServices,
  people = sampleOverview.people,
  open = sampleOverview.openFeedback,
) {
  return function AdminScreen() {
    const [hideTeam, setHideTeam] = useState(true)
    const [shown, setShown] = useState(page)
    return (
      <AdminView
        people={people}
        openFeedback={open}
        database={{ state: "live", again: () => undefined }}
        services={services}
        again={() => undefined}
        page={shown}
        viewer={viewer}
        hideTeam={hideTeam}
        onHideTeam={setHideTeam}
        navigate={() => undefined}
        desk={sampleDesk}
        onHandled={(id, handled) =>
          setShown((held) =>
            held.view === "feedback" && typeof held.feedback === "object"
              ? { ...held, feedback: withHandled(held.feedback, id, handled) }
              : held,
          )
        }
      />
    )
  }
}

const PersonCredited = sample({
  view: "person",
  person: samplePersonCredited,
  services: samplePersonServices,
})
const PersonBare = sample({ view: "person", person: samplePerson, services: samplePersonServices })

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

function overviewPage(overview: AdminOverview): AdminPageData {
  return { view: "overview", overview, days: overview.period.days, onDays: () => undefined }
}

const overview = overviewPage(sampleOverview)

const health = (services: HealthServices): AdminPageData => ({ view: "health", health: sampleHealth, services })
function agentsPage(use = sampleAgentUse, agents = sampleAgents): AdminPageData {
  return { view: "agents", agents, use, days: agents.period.days, onDays: () => undefined }
}

export const screens = {
  "/screens/s95-01-admin-overview": sample(overview),
  "/screens/s95-02-admin-overview-sources-off": sample(overview, sampleServicesOff),
  "/screens/s95-03-admin-overview-unreachable": sample(overview, sampleServicesUnreachable),
  "/screens/s95-04-admin-overview-empty": sample(overviewPage(sampleOverviewEmpty), sampleServicesEmpty, 0, 0),
  "/screens/s95-05-admin-people": sample({ view: "people", people: samplePeople }),
  "/screens/s95-06-admin-people-empty": sample(
    { view: "people", people: { people: [], hidden: 0 } },
    sampleServicesEmpty,
    0,
    0,
  ),
  "/screens/s95-07-admin-person": sample({ view: "person", person: samplePerson, services: samplePersonServices }),
  "/screens/s95-08-admin-person-quiet": sample(
    { view: "person", person: samplePersonQuiet, services: samplePersonServicesQuiet },
    sampleServicesOff,
  ),
  "/screens/s95-09-admin-person-loading": sample({
    view: "person",
    person: "loading",
    services: samplePersonServices,
  }),
  "/screens/s95-10-admin-add-credits": AddCredits,
  "/screens/s95-11-admin-credits-added": CreditsAdded,
  "/screens/s95-12-admin-overview-waiting": sample(overview, sampleServicesWaiting),
  "/screens/s95-15-admin-feedback": sample({ view: "feedback", feedback: sampleFeedback, links: sampleServices.links }),
  "/screens/s95-16-admin-feedback-hard-words": sample({
    view: "feedback",
    feedback: sampleFeedbackHard,
    links: sampleServices.links,
  }),
  "/screens/s95-17-admin-feedback-empty": sample(
    {
      view: "feedback",
      feedback: { hidden: 0, open: { total: 0, items: [] }, handled: { total: 0, items: [] } },
      links: sampleServices.links,
    },
    sampleServicesEmpty,
    0,
    0,
  ),
  "/screens/s95-13-admin-overview-30-days": sample(overviewPage(sampleOverviewMonth)),
  "/screens/s95-14-admin-overview-90-days": sample(overviewPage(sampleOverviewQuarter)),
  "/screens/s95-18-admin-aira": sample({ view: "aira", aira: sampleAira, days: 30, onDays: () => undefined }),
  "/screens/s95-19-admin-aira-empty": sample(
    { view: "aira", aira: sampleAiraEmpty, days: 30, onDays: () => undefined },
    sampleServicesEmpty,
    0,
    0,
  ),
  "/screens/s95-40-admin-waitlist": sample({ view: "waitlist", waitlist: sampleWaitlist }),
  "/screens/s95-41-admin-waitlist-empty": sample(
    { view: "waitlist", waitlist: { waiting: [], hidden: 0 } },
    sampleServicesEmpty,
    0,
    0,
  ),
  "/screens/s95-29-admin-person-busy": sample({
    view: "person",
    person: samplePersonBusy,
    services: samplePersonServices,
  }),
  "/screens/s95-30-admin-health": sample(health(sampleHealthServices)),
  "/screens/s95-31-admin-health-trouble": sample(health(sampleHealthServicesTrouble)),
  "/screens/s95-32-admin-health-waiting": sample(health(sampleHealthServicesWaiting), sampleServicesWaiting),
  "/screens/s95-33-admin-health-off": sample(health(sampleHealthServicesOff), sampleServicesOff),
  "/screens/s95-20-admin-storage": sample({ view: "storage", storage: sampleStorage, signals: sampleStorageSignals }),
  "/screens/s95-21-admin-storage-first-day": sample({
    view: "storage",
    storage: sampleStorage,
    signals: sampleStorageSignalsFirst,
  }),
  "/screens/s95-22-admin-storage-unreachable": sample({
    view: "storage",
    storage: sampleStorage,
    signals: {
      source: { state: "unreachable", reason: "down", worked: "2026-12-22T21:10:00Z" },
      again: () => undefined,
    },
  }),
  "/screens/s95-23-admin-storage-failed": sample({
    view: "storage",
    storage: "failed",
    signals: sampleStorageSignals,
  }),
  "/screens/s95-24-admin-storage-waiting": sample({
    view: "storage",
    storage: sampleStorage,
    signals: { source: { state: "waiting" }, again: () => undefined },
  }),
  "/screens/s95-25-admin-agents": sample(agentsPage()),
  "/screens/s95-26-admin-agents-waiting": sample(agentsPage(sampleAgentUseWaiting), sampleServicesWaiting),
  "/screens/s95-27-admin-agents-posthog-off": sample(agentsPage(sampleAgentUseOff), sampleServicesOff),
  "/screens/s95-28-admin-agents-empty": sample(
    agentsPage(sampleAgentUseEmpty, sampleAgentsEmpty),
    sampleServicesEmpty,
    0,
  ),
  "/screens/s95-34-admin-changes": sample({ view: "changes", changes: sampleChanges }),
  "/screens/s95-35-admin-changes-empty": sample(
    { view: "changes", changes: { total: 0, items: [] } },
    sampleServicesEmpty,
    0,
    0,
  ),
}
