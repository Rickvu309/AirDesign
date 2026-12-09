const steps = {
  Start: "the agent starts its run",
  Stop: "the agent stops its run",
  Person: "a person deletes the layer or brings it back",
  Agent: "the agent deletes the layer or brings it back",
  Reopen: "the tab reopens with no saved copy",
  Place: "a person places a block",
  Discard: "the person undoes placing the block",
}

export const state = (v) =>
  `run ${v.r}; layer ${v.live ? "on the deck" : "deleted"}${v.held ? "" : ", not in the tab"}; server ${v.sg ? "protects" : "leaves"} it, tab ${v.tg ? "protects" : "leaves"} it${v.w === "none" ? "" : `; agent write ${v.w}`}${v.b === "none" ? "" : `; block ${v.b}${v.bg ? ", protected" : ""}${v.tbg === v.bg ? "" : ", tab differs"}`}`

export const step = (action) => steps[action.replace(/\(.*$/, "")] ?? null

export const title = "A tab that reopens without a deleted layer still holds the run's protection of it"
