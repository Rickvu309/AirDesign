const steps = {
  AgentWrites: "the agent's run lands one more edit",
  AgentWritesLate: "the agent writes in the run the undo ended, and is refused",
  Press: "the person presses Undo on the run",
  Send: "the tab sends the undo, and works it out again if the server refuses it",
  OtherElsewhere: "another run writes a layer in another slide",
  OtherTouches: "another run writes over the layer of the run's first edit",
}

const listed = (held) => (Array.isArray(held) ? held.length : (String(held).match(/\d/gu) ?? []).length)

export const title = "An Undo of an agent's run, fenced on what it touches while the agent and another run keep writing"
export const group = (v) => (v.told ? "Set aside" : v.undone ? "Undone" : "Running")
export const state = (v) =>
  `the run landed ${v.landed} edits and the server holds ${listed(v.held)} of them` +
  `${v.queued ? `; the undo waits after ${v.tries} reworks` : ""}${v.undone ? "; the run is undone" : ""}${v.fenced ? "; the agent's next write was refused" : ""}` +
  `${v.told ? "; the person was told the undo was set aside" : ""}`
export const step = (action) => steps[action] ?? null
export const colors = { Running: "blue", Undone: "green", "Set aside": "orange" }
