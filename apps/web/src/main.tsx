import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import App from "./App.tsx"
import { watchCrashes } from "./crash-report"
import { watchChunks } from "./lib/newer-build"
import { quietFocusUntilTab } from "./lib/quiet-focus"
import { startReplay } from "./replay"
import { startSentry, withSentry } from "./sentry"

startSentry(import.meta.env, navigator, location)
void startReplay(import.meta.env, navigator, location)
quietFocusUntilTab(document.documentElement)
watchChunks()

createRoot(document.getElementById("root")!, withSentry(watchCrashes(window))).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
