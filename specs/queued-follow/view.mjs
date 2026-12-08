const steps = {
  Recolour: "the person recolours the layer while the tab cannot send, reading the colour it shows",
  OtherRecolours: "another tab recolours the layer",
  OtherElsewhere: "another tab renames the slide",
  CatchUp: "the tab catches up with the server",
  Send: "the tab sends its oldest waiting edit and catches up",
}

const writers = ["the file", "the person's first colour", "the person's second colour", "the other tab's colour"]

const queued = (queue) => (Array.isArray(queue) ? queue.length : (String(queue).match(/e \|->/gu) ?? []).length)

export const state = (v) =>
  `the server holds ${writers[v.by]}, the tab shows ${writers[v.vBy]}; ${queued(v.queue)} waiting, ` +
  `${v.made} made${v.told > 0 ? `, ${v.told} refused and told` : ""}`

export const step = (action) => steps[action] ?? null

export const group = (v) => (v.other ? "Recoloured by the other tab" : "Alone")

export const colors = { Alone: "blue", "Recoloured by the other tab": "orange" }

export const title =
  "Two waiting recolours beside another tab's: the tab shows each waiting edit with the base it is sent with, so it shows what will land"
