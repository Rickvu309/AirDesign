const steps = {
  Rename: "the person renames the layer in a tab that may be behind",
  Undo: "the person presses Ctrl+Z",
  OtherRenames: "an agent or another person renames the same layer",
  Restore: "another tab brings back a layer this tab never had",
  Follow: "the tab catches up with the server",
  Send: "the tab sends its oldest queued step and catches up",
  SendReopen: "the tab sends the rename and learns it landed by reopening the deck, reading the edits it missed or not",
  SendTouched:
    "the tab sends the rename with the undo queued behind it while an agent keeps landing edits, which reruns the undo at most three times",
}

const names = ["the file's name", "the other writer's name", "the person's name"]
const writers = ["the file", "the other writer", "the person's rename", "the person's undo"]

const queued = (queue) => (Array.isArray(queue) ? queue.length : (String(queue).match(/\d/gu) ?? []).length)

export const state = (v) =>
  `the server holds ${names[v.name]} (by ${writers[v.by]}), the tab shows ${names[v.vName]}; ` +
  `${queued(v.queue)} queued, ${v.made} steps made${v.behind ? ", behind" : ""}${v.unfolded ? " a layer it never had" : ""}` +
  `${v.reruns > 0 ? `, the undo reran ${v.reruns} times` : ""}${v.unread ? ", the rename's step unread" : ""}`

export const step = (action) => steps[action] ?? null

export const group = (v) => {
  if (v.other && v.otherAfter) return "Renamed by the other writer after the person"
  if (v.other) return "Renamed by the other writer first"
  return "Alone"
}

export const colors = {
  Alone: "blue",
  "Renamed by the other writer first": "orange",
  "Renamed by the other writer after the person": "red",
}

export const title =
  "A rename and its undo from a tab that is behind: the undo puts back what the server held before the rename, never what the tab showed"
