import { sizesAddressRead } from "@/lib/slide-address"
import { loadFontLayout } from "@airdesign/fonts"
import { Suspense, useEffect, useEffectEvent, useState } from "react"
import { OAuthAuthorize } from "./connect/oauth-authorize"
import { isOAuthConsentPath } from "./connect/oauth-consent-path"
import { AiraPage } from "./decks/aira-page"
import { Home, homeSection } from "./decks/home"
import { NotFoundPage } from "./decks/not-found-page"
import { AccountPage } from "./settings/account-page"
import { AgentsPage } from "./settings/agents-page"
import { settingsPaths } from "./account/settings-paths"
import { UsagePage } from "./settings/usage-page"
import { CommunityPage } from "./templates/community-page"
import { CreatorProfilePage } from "./templates/creator-profile-page"
import { TemplatePreviewPage } from "./templates/template-preview-page"
import { creatorAt, templateAt, templatePaths } from "./templates/template-routes"

import { AccountProfile } from "./account/account-profile"
import { FirstShow, type FirstFile } from "./first-show"
import { signInAddress } from "./account/sign-in-address"
import { updateMessenger } from "./account/messenger"
import { messengerRoute } from "./account/messenger-route"
import { useMessenger } from "./account/use-messenger"
import { followDeckLinks } from "./lib/deck-links"
import { PageToaster } from "@/components/ui/page-notice"
import { newFileStart } from "./lib/new-file"
import { useScreenLayout } from "./lib/screen-layout"
import { lazyPage } from "./page-load-failed"

const ScreenRoute = lazyPage(() => import("./screen-routes").then((module) => module.default))
const MobileDeckView = lazyPage(() => import("./deck-view/mobile-deck-view").then((module) => module.default))
const editorModule = () => import("./editor/editor")
const Editor = lazyPage(() => {
  void loadFontLayout().catch(() => undefined)
  return editorModule().then((module) => module.Editor)
})
const AdminPage = lazyPage(() => import("./admin/admin-page").then((module) => module.AdminPage))
const PresentPage = lazyPage(() => import("./editor/present-page").then((module) => module.PresentPage))

function afterPaint(run: () => void): () => void {
  let idle: number | undefined
  const frame = requestAnimationFrame(() => {
    idle = requestIdleCallback(run, { timeout: 1_000 })
  })
  return () => {
    cancelAnimationFrame(frame)
    if (idle !== undefined) cancelIdleCallback(idle)
  }
}

function signIn() {
  window.location.assign(signInAddress(window.location))
}

const filmAsked = () => newFileStart(window.location.search).product === "motion"

function currentPath(): string {
  return window.location.pathname.replace(/\/$/, "") || "/"
}

function useRoute() {
  const layout = useScreenLayout()
  const [route, setRoute] = useState(() => ({ path: currentPath(), layout, fromAira: false }))
  const switched = route.layout !== layout
  const requestedPath = switched ? currentPath() : route.path
  const fromAira = switched ? route.layout === "aira" && layout === "editor" : route.fromAira
  const aira = layout === "aira"
  const elsewhere = requestedPath === "/s" ? !filmAsked() : requestedPath === "/trash" || requestedPath === "/aira"
  const path = aira && elsewhere ? "/" : requestedPath
  useEffect(() => {
    if (path !== requestedPath) window.history.replaceState(window.history.state, "", path)
    if (path !== route.path || layout !== route.layout) setRoute({ path, layout, fromAira })
  }, [path, requestedPath, layout, route, fromAira])
  useEffect(() => {
    const reload = () => window.location.reload()
    window.addEventListener("popstate", reload)
    return () => window.removeEventListener("popstate", reload)
  }, [])
  function navigate(next: string) {
    if (!messengerRoute(new URL(next, window.location.origin).pathname)) updateMessenger(false)
    window.history.pushState(null, "", next)
    setRoute({ path: currentPath(), layout, fromAira: false })
  }
  return { path, layout, fromAira, navigate }
}

type Route = ReturnType<typeof useRoute>

function AppRoutes({ path, layout, fromAira, navigate, open, onFirstFile }: Route & FirstFile) {
  const aira = layout === "aira"
  useMessenger(path, messengerRoute(path) && !isOAuthConsentPath(window.location.pathname))
  const openDeck = useEffectEvent(navigate)
  const section = homeSection(path)
  const home = !aira && section !== undefined && section !== "trash"
  const [listed, setListed] = useState(false)
  useEffect(() => {
    if (home && listed) return afterPaint(() => void editorModule().catch(() => undefined))
  }, [home, listed])
  useEffect(() => {
    if (!home) return
    let latest: string | undefined
    return followDeckLinks(document, (deckPath) => {
      latest = deckPath
      void editorModule().then(
        () => {
          if (latest !== deckPath) return
          latest = undefined
          openDeck(deckPath)
        },
        () => window.location.assign(deckPath),
      )
    })
  }, [home])
  const presented = /^\/p\/([A-Za-z0-9_-]{1,64})$/.exec(path)?.[1]
  if (presented !== undefined)
    return (
      <Suspense>
        <PresentPage key={presented} token={presented} />
      </Suspense>
    )
  if (section !== undefined)
    return (
      <>
        <Home
          key={layout}
          mobile={aira}
          section={section}
          navigate={navigate}
          onListed={() => setListed(true)}
          {...(onFirstFile === undefined ? {} : { onFirstFile })}
        />
        <PageToaster />
      </>
    )
  if (path === "/aira") return <AiraPage navigate={navigate} />
  if (path === templatePaths.community) return <CommunityPage navigate={navigate} />
  const template = templateAt(path)
  if (template !== undefined) return <TemplatePreviewPage key={template} id={template} navigate={navigate} />
  const creator = creatorAt(path)
  if (creator !== undefined) return <CreatorProfilePage key={creator} handle={creator} navigate={navigate} />
  if (path === "/admin" || path.startsWith("/admin/"))
    return (
      <Suspense>
        <AdminPage path={path} navigate={navigate} notFound={<NotFoundPage kind="address" />} />
      </Suspense>
    )
  if (path === settingsPaths.account) return <AccountPage navigate={navigate} />
  if (path === settingsPaths.agents) return <AgentsPage navigate={navigate} />
  if (path === settingsPaths.usage) return <UsagePage navigate={navigate} />
  const editorPath = /^\/s(?:\/([A-Za-z0-9_-]{1,64}))?$/.exec(path)
  const deck = editorPath?.[1]
  if (aira && editorPath !== null)
    return (
      <Suspense>
        <MobileDeckView key={deck} id={deck ?? null} onSignIn={signIn} />
      </Suspense>
    )
  if (editorPath !== null)
    return (
      <Suspense>
        <Editor
          id={editorPath[1] ?? null}
          {...(open === undefined ? {} : { open })}
          start={{ fromAira, sizes: sizesAddressRead(window.location.search) }}
        />
      </Suspense>
    )
  if (isOAuthConsentPath(window.location.pathname)) return <OAuthAuthorize />
  if (path === "/screens" || path.startsWith("/screens/"))
    return (
      <Suspense>
        <ScreenRoute path={path} />
      </Suspense>
    )
  return <NotFoundPage kind="address" />
}

function Visit() {
  const route = useRoute()
  return (
    <FirstShow path={route.path} wide={route.layout === "editor"} navigate={route.navigate}>
      {(first) => <AppRoutes {...route} {...first} />}
    </FirstShow>
  )
}

function Unnamed() {
  return <AppRoutes {...useRoute()} />
}

export default function App() {
  const path = currentPath()
  if (path.startsWith("/screens") || isOAuthConsentPath(window.location.pathname)) return <Unnamed />
  return (
    <AccountProfile>
      <Visit />
    </AccountProfile>
  )
}
