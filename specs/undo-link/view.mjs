const steps = {
  Move: "the person moves a layer inside the block, which unlinks it",
  Undo: "the person presses Ctrl+Z",
  ChangeData: "the person changes the block's data",
  Send: "the tab sends its oldest queued step",
  OtherUnlinks: "another tab unlinks the block",
  OtherReshapes: "another tab, still showing the person's unlink, resizes a layer inside the block",
  GoOffline: "the person's tab goes offline",
  Reconnect: "the person's tab reconnects",
}

const links = ["unlinked", "linked to the first data", "linked to the changed data"]
const writers = [
  "the file",
  "the person's unlink",
  "the person's undo",
  "the person's data change",
  "the other tab",
  "the server, unlinking under the other tab's resize",
]

const queued = (queue) => (Array.isArray(queue) ? queue.length : (String(queue).match(/\d/gu) ?? []).length)

export const state = (v) =>
  `the server's block is ${links[v.link]} (by ${writers[v.by]}), the tab shows it ${links[v.vLink]}; ` +
  `${v.online ? "online" : "offline"} with ${queued(v.queue)} queued; ${v.made} steps made` +
  `${v.told ? "; told a data change was refused" : ""}${v.resized ? "; another tab resized a layer inside it" : ""}`

export const step = (action) => steps[action] ?? null

export const group = (v) => {
  if (!v.online) return "Offline"
  if (v.other) return "Unlinked by the other tab"
  return "Online"
}

export const colors = { Online: "blue", Offline: "orange", "Unlinked by the other tab": "red" }

export const title =
  "A block the person unlinks, undoes and changes, while another tab unlinks it: an undo or data change never links it again over the other tab"
