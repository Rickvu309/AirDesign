const steps = {
  Switch: "tab A switches style from what it sees",
  SendSwitch: "A's style switch reaches the server",
  UndoSwitch: "A presses Ctrl+Z on its switch",
  SetOwn: "writer B sets the deck's own value from what it sees",
  SendOwn: "B's value reaches the server",
  UndoOwn: "B undoes its value",
  AgentResizes: "an agent changes the slide size",
  AgentSetsSame: "an agent sets the same name to another value",
  AgentSetsOther: "an agent sets another name",
  AgentBindsStroke: "an agent binds a stroke to a style colour while A holds its switch",
  Heal: "a tab brings every bound field to the deck's look",
}

const own = (value) => (value === 0 ? "none" : String(value))

export const state = (v) =>
  `style ${v.s}, size ${v.z}, own values ${own(v.v1)} and ${own(v.v2)}; fields ${v.f1}, ${v.f2}, ${v.f3}, stroke ${own(v.f4)}; ` +
  `A ${v.a}, B ${v.b}, agent ${v.other}${v.due ? ", heal due" : ""}`

export const step = (action) => steps[action] ?? null

export const title =
  "A deck that opens with a bound field out of step, beside a style switch and a deck's own value from what each writer saw: every bound field ends at the look the server holds"
