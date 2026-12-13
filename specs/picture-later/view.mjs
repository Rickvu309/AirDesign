const steps = {
  TurnA: "the person turns the figure and lets go",
  PrintA: "this tab's print answers",
  TurnB: "another tab turns the figure",
  PrintB: "the other tab's print answers",
  Undo: "the person presses Ctrl+Z",
  Redo: "the person presses Ctrl+Shift+Z",
  Close: "the person closes the tab",
  Heal: "an editor opened later draws the waiting picture",
}

export const title = "A figure's turn is saved at release and its picture follows"

export const state = (v) =>
  `pose ${v.pose}, picture of ${v.pose === v.pic ? "that pose" : `pose ${v.pic}`}` +
  `${v.wait === 0 ? "" : " waiting"}; ${v.open ? "tab open" : "tab closed"}`

export const step = (action) => steps[action.replace(/\(.*\)$/, "")] ?? null

export const group = (v) => (v.open ? (v.wait ? "Waiting" : "Drawn") : "Closed")

export const colors = { Waiting: "orange", Drawn: "blue", Closed: "red" }
