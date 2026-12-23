import { useEffect, useEffectEvent, useState, type ReactNode } from "react"
import { useAccountProfile } from "@/account/account-profile"
import { adminLoader, type AdminLoader } from "./admin-load"
import { adminRoute } from "./admin-nav"
import { AdminView, type AdminPageData } from "./admin-view"

export { AdminView, type AdminPageData }

type Answer<Data> = { readonly key: string; readonly data: Data | undefined }

function useAnswer<Data>(key: string | null, run: () => Promise<Data | undefined>): Answer<Data> | null {
  const [answer, setAnswer] = useState<Answer<Data> | null>(null)
  const ask = useEffectEvent(run)
  useEffect(() => {
    if (key === null) return
    let live = true
    void ask().then((data) => {
      if (live) setAnswer({ key, data })
    })
    return () => {
      live = false
    }
  }, [key])
  return answer
}

function shown<Data>(answer: Answer<Data> | null, key: string, keepStale: boolean): Data | "loading" | "failed" {
  if (answer === null) return "loading"
  if (answer.key === key) return answer.data ?? "failed"
  return keepStale ? (answer.data ?? "loading") : "loading"
}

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
  const overview = useAnswer(String(hideTeam), () => load.overview(hideTeam))
  const peopleKey = route?.view === "people" ? `people ${String(hideTeam)}` : null
  const people = useAnswer(peopleKey, () => load.people(hideTeam))
  const personKey = route?.view === "person" ? `${route.email} ${String(hideTeam)}` : null
  const person = useAnswer(personKey, () => load.person(hideTeam, route?.view === "person" ? route.email : ""))
  if (route === undefined) return notFound
  if (overview === null) return null
  if (overview.data === undefined) return notFound
  const page: AdminPageData =
    route.view === "overview"
      ? route
      : route.view === "people"
        ? { view: "people", people: shown(people, peopleKey ?? "", true) }
        : { view: "person", person: shown(person, personKey ?? "", false) }
  return (
    <AdminView
      overview={overview.data}
      page={page}
      viewer={viewer}
      hideTeam={hideTeam}
      onHideTeam={setHideTeam}
      navigate={navigate}
      desk={load}
    />
  )
}
