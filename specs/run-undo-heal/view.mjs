const steps = {
  Switch: "a tab switches the deck's style",
  Value: "a person sets the deck's own card radius",
  Hand: "a person sets a card's radius by hand",
  Delete: "the agent's run deletes both cards",
  Undo: "the agent undoes its run on the server",
  Heal: "the server heals the cards that came back, then lets go of the deck",
}

const card = (v, i) => `${v.p[i] ? "" : "deleted "}${v.b[i] ? "bound" : "hand-set"} ${v.f[i]}`

export const state = (v) =>
  `style ${v.s}${v.v === 30 ? ", deck value 30" : ""}; cards ${card(v, 0)} and ${card(v, 1)}${v.lock === "agent" ? "; server holds the deck" : ""}`

export const step = (action) => steps[action.replace(/\(.*$/, "")] ?? null

export const title =
  "An agent's run undo on the server brings deleted cards back, and the server heals them before it lets go of the deck"
