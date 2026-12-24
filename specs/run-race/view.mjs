const steps = {
  OpenA: "call a opens the deck",
  OpenB: "call b opens the deck",
  SaveA: "call a saves the box",
  SaveB: "call b saves what it wrote",
}

export const title = "Two overlapping agent calls never replace each other's change unseen"
export const group = (v) => (v.same ? "Same property" : "Two properties")
export const state = (v) =>
  `box at version ${v.ver}, call a ${v.callA} at ${v.atA}, call b ${v.callB} at ${v.atB}, ${v.same ? "both write the box" : "b writes the opacity"}`
export const step = (action) => steps[action] ?? null
export const colors = { "Same property": "orange", "Two properties": "blue" }
