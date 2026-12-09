const steps = {
  Undo: "the person presses Ctrl+Z",
  OtherRenames: "another tab renames the same layer",
  Reload: "the page reloads and reads its saved queue back",
  ReloadUnread: "the page reloads and cannot read the server's log",
  SendRename: "the tab sends the rename",
  SendUndo: "the tab sends the undo",
}

const names = ["the file's name", "the person's name", "the other tab's name"]
const writers = ["the file", "the person's rename", "the other tab", "the person's undo"]

const queued = (queue) => (Array.isArray(queue) ? queue.length : (String(queue).match(/\d/gu) ?? []).length)

export const state = (v) =>
  `the server holds ${names[v.name]} (by ${writers[v.by]}); ${queued(v.queue)} waiting` +
  `${v.pressed ? `, undo known by ${v.knows}` : ""}${v.reloads > 0 ? ", reloaded" : ""}${v.told ? ", told" : ""}`

export const step = (action) => steps[action] ?? null

export const group = (v) => {
  if (v.other && v.late) return "Renamed by the other tab after the person's rename"
  if (v.other) return "Renamed by the other tab first"
  return "Alone"
}

export const colors = {
  Alone: "blue",
  "Renamed by the other tab first": "orange",
  "Renamed by the other tab after the person's rename": "red",
}

export const title =
  "A rename and its undo across a reload: the saved queue keeps the undo's press, so the page that reads it back puts back what the server held"
