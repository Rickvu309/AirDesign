import type {
  AdminAgentUse,
  AdminFeedback,
  AdminHealthServices,
  AdminOverviewServices,
  AdminPeriod,
  AdminPersonServices,
  AdminSource,
  AdminTimeline,
} from "@airdesign/catalog"
import { useEffect, useEffectEvent, useState } from "react"
import type { AdminLoader } from "./admin-load"
import type { HealthServices } from "./admin-health"
import type { AdminService, IssueLinks, OverviewServices, PersonServices } from "./admin-services"
import type { StorageSignals } from "./admin-storage"

type Settled<Data> = { readonly key: string; readonly data: Data | undefined }

export type Answer<Data> = {
  readonly state: Data | "loading" | "failed"
  readonly last: Data | undefined
  readonly failed: boolean
  readonly again: () => void
  readonly revise: (change: (data: Data) => Data) => void
}

export function useAnswer<Data extends object>(
  key: string | null,
  run: () => Promise<Data | undefined>,
  keepStale: boolean,
): Answer<Data> {
  const [turn, setTurn] = useState(0)
  const [settled, setSettled] = useState<Settled<Data> | null>(null)
  const [last, setLast] = useState<(Settled<Data> & { readonly data: Data; readonly revised: boolean }) | null>(null)
  const ask = useEffectEvent(run)
  useEffect(() => {
    if (key === null) return
    let live = true
    void ask().then((data) => {
      if (!live) return
      setSettled({ key, data })
      if (data !== undefined) setLast({ key, data, revised: false })
    })
    return () => {
      live = false
      setSettled(null)
    }
  }, [key, turn])
  const revised = last?.revised === true && last.key === key ? last.data : undefined
  return {
    state:
      settled?.key === key
        ? (settled.data ?? revised ?? "failed")
        : ((keepStale ? last?.data : undefined) ?? "loading"),
    last: last?.data,
    failed: settled?.key === key && settled.data === undefined,
    again: () => setTurn((past) => past + 1),
    revise: (change) => {
      setLast((held) => (held === null ? held : { ...held, data: change(held.data), revised: true }))
      setSettled(null)
      setTurn((past) => past + 1)
    },
  }
}

function served<Data extends object>(answer: Answer<Data>): AdminService<Data> {
  const { state, again } = answer
  const source =
    state === "loading"
      ? ({ state: "waiting" } as const)
      : state === "failed"
        ? ({ state: "unanswered" } as const)
        : state
  return { source, again }
}

const noLinks: IssueLinks = new Map()

function linked(answer: Answer<AdminOverviewServices["linear"]>): IssueLinks {
  return typeof answer.state === "string"
    ? noLinks
    : new Map(answer.state.links.map(({ issue, link }) => [issue, link]))
}

type Feedback = readonly { readonly issue: string | null }[] | undefined

function issuesIn(feedback: Feedback): string | null {
  const issues = (feedback ?? []).flatMap(({ issue }) => (issue === null ? [] : [issue])).sort()
  return issues.length === 0 ? null : issues.join(" ")
}

export function useOverviewServices(
  load: AdminLoader,
  hideTeam: boolean,
  days: AdminPeriod,
  feedback: Feedback,
): OverviewServices {
  function ask<Name extends keyof AdminOverviewServices>(name: Name) {
    return () => load.service(name, hideTeam, days)
  }
  return {
    sentry: served(useAnswer("sentry", ask("sentry"), true)),
    posthog: served(useAnswer(`posthog ${String(hideTeam)} ${String(days)}`, ask("posthog"), false)),
    visits: served(useAnswer(`visits ${String(days)}`, ask("visits"), false)),
    github: served(useAnswer("github", ask("github"), true)),
    intercom: served(useAnswer("intercom", ask("intercom"), true)),
    links: linked(useAnswer(issuesIn(feedback), ask("linear"), true)),
  }
}

export function useHealthServices(load: AdminLoader, shown: boolean): HealthServices {
  const key = shown ? "health" : null
  function ask<Name extends keyof AdminHealthServices>(name: Name) {
    return () => load.healthService(name)
  }
  return {
    sentry: served(useAnswer(key, ask("sentry"), false)),
    posthog: served(useAnswer(key, ask("posthog"), false)),
    github: served(useAnswer(key, ask("github"), false)),
    intercom: served(useAnswer(key, ask("intercom"), false)),
    linear: served(useAnswer(key, ask("linear"), false)),
  }
}

export function useStorageSignals(load: AdminLoader, ready: boolean): StorageSignals {
  return served(useAnswer(ready ? "storage" : null, () => load.storageSignals(), true))
}

export function useFeedbackLinks(load: AdminLoader, hideTeam: boolean, page: AdminFeedback | undefined): IssueLinks {
  const issues = issuesIn(page && [...page.open.items, ...page.handled.items])
  return linked(useAnswer(issues, () => load.feedbackLinks(hideTeam), true))
}

export function usePersonServices(
  load: AdminLoader,
  hideTeam: boolean,
  email: string | null,
  timeline: AdminTimeline | undefined,
): PersonServices {
  const feedback = timeline?.entries.flatMap((entry) =>
    entry.kind === "feedback" ? [{ issue: entry.issue ?? null }] : [],
  )
  function ask<Name extends keyof AdminPersonServices>(name: Name) {
    return () => load.personService(name, hideTeam, email ?? "")
  }
  return {
    sentry: served(useAnswer(email, ask("sentry"), false)),
    posthog: served(useAnswer(email, ask("posthog"), false)),
    intercom: served(useAnswer(email, ask("intercom"), false)),
    links: linked(useAnswer(email === null ? null : issuesIn(feedback), ask("linear"), true)),
  }
}

export function useAgentUse(
  load: AdminLoader,
  hideTeam: boolean,
  days: AdminPeriod,
  open: boolean,
): AdminService<AdminSource<AdminAgentUse>> {
  const key = open ? `${String(hideTeam)} ${String(days)}` : null
  return served(useAnswer(key, () => load.agentUse(hideTeam, days), false))
}
