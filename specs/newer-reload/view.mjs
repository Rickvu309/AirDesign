const steps = {
  ShipServer: "the API moves to the new format",
  ShipWeb: "the web bundle moves to the new format and a higher reload stamp",
  Grab: "the person starts a gesture, a text edit, an agent run or present mode",
  LetGo: "the gesture ends in an edit, which the tab queues and starts writing to the device",
  Store: "the device commits the oldest write",
  Send: "the server takes the first unsent edit, and answers newer if the tab's code is older",
  Read: "a read answers newer, so the tab stops reading and sending",
  Reload:
    "the quiet tab reloads onto the web bundle, or a cached page of its own code, and opens its edits from the device",
  GiveUp: "the tab already reloaded from this code, so it stays and says so once",
  Press: "the person presses Reload, which waits for the device like the tab does",
}

const list = (edits) => (edits.length === 0 ? "none" : edits.join(","))

export const title = "An older tab reloads onto newer code at a quiet moment and loses no edit"

export const state = (v) =>
  `code ${String(v.code)}, web ${String(v.web)}, server ${String(v.server)}; unsent ${list(v.queue)}, ` +
  `device ${list(v.device)}${v.writes.length > 0 ? ` (${String(v.writes.length)} writing)` : ""}; ` +
  `taken ${list([...v.taken].sort())}${v.newer ? "; heard newer" : ""}${v.stuck ? "; says so" : ""}` +
  `${v.busy ? "; busy" : ""}`

export const step = (action) => steps[action] ?? null

export const group = (v) => (v.stuck ? "Stuck" : v.newer ? "Newer" : v.code < v.server ? "Behind" : "Current")

export const colors = { Current: "blue", Behind: "orange", Newer: "red", Stuck: "purple" }
