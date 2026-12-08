const steps = {
  Set: "the person sets the field by hand",
  Undo: "the person presses Ctrl+Z",
  Send: "the tab sends its oldest queued step",
  OtherSets: "another tab sets the field by hand",
  OtherBinds: "another tab binds the field to its variable",
  OtherRebinds: "another tab binds the layer's width to another variable",
  GoOffline: "the person's tab goes offline",
  Reconnect: "the person's tab reconnects",
}

const values = ["the variable's value", "the person's value", "the other tab's value"]
const writers = ["the file", "the person's set", "the person's undo", "the other tab"]
const queued = (queue) => (Array.isArray(queue) ? queue.length : (String(queue).match(/\d/gu) ?? []).length)

export const state = (v) =>
  `the server holds ${values[v.val]}${v.bound ? ", bound" : ""} (by ${writers[v.by]}); the tab shows ${values[v.vVal]}${v.vBound ? ", bound" : ""}; ` +
  `${v.online ? "online" : "offline"} with ${queued(v.queue)} queued; the width follows variable ${v.ob} on the server, ${v.vOb} in the tab`

export const step = (action) => steps[action] ?? null

export const group = (v) => (!v.online ? "Offline" : v.other !== "none" ? "Changed by the other tab" : "Online")

export const colors = { Online: "blue", Offline: "orange", "Changed by the other tab": "red" }

export const title =
  "A bound field the person sets and undoes while another tab sets, binds or rebinds the layer: the set always lands, a bound field always shows its variable, and an undo never takes back the other tab's write"
