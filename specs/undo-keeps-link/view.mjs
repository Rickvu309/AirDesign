const steps = {
  Change: "the person changes the chart's data to B",
  OtherUnlinks: "another tab dims the chart, which unlinks it",
  OtherUndoes: "the other tab undoes that, which links it again",
  OtherChangesInside: "the other tab resizes a layer inside the chart",
  Undo: "the person presses Ctrl+Z",
}

export const title =
  "A person's undo of a chart's data change leaves the chart linked when nothing else changed inside it"
export const group = (v) => (v.real ? "Changed inside" : v.undone ? "Undone" : "Open")
export const state = (v) =>
  `the chart is ${v.link === "none" ? "unlinked" : `linked to ${v.link}`} and shows ${v.layers}` +
  `${v.out ? "; the other tab's unlink stands" : ""}${v.real ? "; the other tab changed a layer inside" : ""}`
export const step = (action) => steps[action] ?? null
export const colors = { Open: "blue", Undone: "green", "Changed inside": "orange" }
