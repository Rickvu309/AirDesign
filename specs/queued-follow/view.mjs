const steps = {
  ChangeData: "the person changes the block's data while the tab cannot send, reading the data it shows",
  OtherChangesData: "another tab changes the block's data",
  OtherElsewhere: "another tab renames the slide",
  CatchUp: "the tab catches up with the server",
  Send: "the tab sends its oldest waiting edit and catches up",
}

const writers = ["the file's data", "the person's first data", "the person's second data", "the other tab's data"]

const queued = (queue) => (Array.isArray(queue) ? queue.length : (String(queue).match(/e \|->/gu) ?? []).length)

export const state = (v) =>
  `the server holds ${writers[v.by]}, the tab shows ${writers[v.vBy]}; ${queued(v.queue)} waiting, ` +
  `${v.made} made${v.told > 0 ? `, ${v.told} refused and told` : ""}`

export const step = (action) => steps[action] ?? null

export const group = (v) => (v.other ? "Changed by the other tab" : "Alone")

export const colors = { Alone: "blue", "Changed by the other tab": "orange" }

export const title =
  "Two waiting data changes beside another tab's: the tab shows each waiting link with the base it is sent with, so it shows what will land"
