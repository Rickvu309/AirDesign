import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import App from "./App.tsx"
import { startChristmas } from "./christmas/season"
import { watchCrashes } from "./crash-report"
import { watchChunks } from "./lib/newer-build"
import { quietFocusUntilTab } from "./lib/quiet-focus"
import { startReplay } from "./replay"
import { startSentry, withSentry } from "./sentry"
import { buildSettings } from "./lib/build-settings"

startSentry(buildSettings.sentry, navigator, location)
void startReplay(buildSettings.replay, navigator, location)
quietFocusUntilTab(document.documentElement)
watchChunks()
startChristmas(() => import("./christmas-dressing/dressing").then(({ dressing }) => dressing), navigator)

createRoot(document.getElementById("root")!, withSentry(watchCrashes(window))).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
