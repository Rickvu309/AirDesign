import { lazy, Suspense, useEffect, useState } from "react"
import { OAuthAuthorize } from "./connect/oauth-authorize"
import { isOAuthConsentPath } from "./connect/oauth-consent-path"
import { AiraPage } from "./decks/aira-page"
import { Home, homeSection } from "./decks/home"
import { NotFoundPage } from "./decks/not-found-page"
import { AccountPage } from "./settings/account-page"
import { AgentsPage } from "./settings/agents-page"
import { settingsPaths } from "./account/settings-paths"
import { UsagePage } from "./settings/usage-page"
import { creatorAt, templateAt, templatePaths } from "./templates/template-routes"

import { AccountProfile } from "./account/account-profile"
import { signInAddress } from "./account/sign-in-address"
import { messengerRoute } from "./account/messenger-route"
import { useMessenger } from "./account/use-messenger"

const ScreenRoute = lazy(() => import("./screen-routes"))
const MobileDeckView = lazy(() =>
  import("./deck-view/deck-view").then((module) => ({ default: module.MobileDeckView })),
)
const CommunityPage = lazy(() =>
  import("./templates/community-page").then((module) => ({ default: module.CommunityPage })),
)
const TemplatePreviewPage = lazy(() =>
  import("./templates/template-preview-page").then((module) => ({ default: module.TemplatePreviewPage })),
)
const CreatorProfilePage = lazy(() =>
  import("./templates/creator-profile-page").then((module) => ({ default: module.CreatorProfilePage })),
)
const Editor = lazy(() => import("./editor/editor").then((module) => ({ default: module.Editor })))

const phone = "(pointer: coarse) and (width < 48rem), (pointer: coarse) and (height <= 36rem) and (width <= 64rem)"

function routeAt(path: string) {
  return { path, mobile: window.matchMedia?.(phone).matches ?? false }
}

function signIn() {
  window.location.assign(signInAddress(window.location))
}

function currentPath(): string {
  return window.location.pathname.replace(/\/$/, "") || "/"
}

function AppRoutes() {
  const [{ path: requestedPath, mobile }, setRoute] = useState(() => routeAt(currentPath()))
  const path =
    mobile && (requestedPath === "/s" || requestedPath === "/trash" || requestedPath === "/aira") ? "/" : requestedPath
  useEffect(() => {
    if (path === requestedPath) return
    window.history.replaceState(window.history.state, "", path)
    setRoute({ path, mobile })
  }, [path, requestedPath, mobile])
  useEffect(() => {
    const reload = () => window.location.reload()
    window.addEventListener("popstate", reload)
    return () => window.removeEventListener("popstate", reload)
  }, [])
  useMessenger(path, messengerRoute(path, mobile) && !isOAuthConsentPath(window.location.pathname))
  function navigate(next: string) {
    window.history.pushState(null, "", next)
    setRoute(routeAt(next))
  }
  if (path === "/" || path === "/all" || path === "/trash")
    return <Home key={mobile ? "mobile" : "desktop"} mobile={mobile} section={homeSection(path)} navigate={navigate} />
  if (path === "/aira") return <AiraPage navigate={navigate} />
  if (path === templatePaths.community)
    return (
      <Suspense>
        <CommunityPage navigate={navigate} />
      </Suspense>
    )
  const template = templateAt(path)
  if (template !== undefined)
    return (
      <Suspense>
        <TemplatePreviewPage key={template} id={template} navigate={navigate} />
      </Suspense>
    )
  const creator = creatorAt(path)
  if (creator !== undefined)
    return (
      <Suspense>
        <CreatorProfilePage key={creator} handle={creator} navigate={navigate} />
      </Suspense>
    )
  if (path === settingsPaths.account) return <AccountPage navigate={navigate} />
  if (path === settingsPaths.agents) return <AgentsPage navigate={navigate} />
  if (path === settingsPaths.usage) return <UsagePage navigate={navigate} />
  const editorPath = /^\/s(?:\/([A-Za-z0-9_-]{1,64}))?$/.exec(path)
  const deck = editorPath?.[1]
  if (mobile && deck !== undefined)
    return (
      <Suspense>
        <MobileDeckView key={deck} id={deck} onSignIn={signIn} />
      </Suspense>
    )
  if (editorPath !== null)
    return (
      <Suspense>
        <Editor id={editorPath[1] ?? null} />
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

export default function App() {
  const path = currentPath()
  if (path.startsWith("/screens") || isOAuthConsentPath(window.location.pathname)) return <AppRoutes />
  return (
    <AccountProfile>
      <AppRoutes />
    </AccountProfile>
  )
}
