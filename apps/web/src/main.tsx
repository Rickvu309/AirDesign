import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import App from "./App.tsx"
import { watchCrashes } from "./crash-report"
import { quietFocusUntilTab } from "./lib/quiet-focus"

quietFocusUntilTab(document.documentElement)

createRoot(document.getElementById("root")!, watchCrashes(window)).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
