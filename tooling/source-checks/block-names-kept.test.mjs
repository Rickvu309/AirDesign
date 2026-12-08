import { droppedNames, namesFault } from "./block-names-kept.mjs"
import { same } from "../../scripts/same.mjs"

const main = { agenda: "agenda", kpi: "kpi", roadmap: "roadmap" }

same(
  "a deleted line is refused and named",
  namesFault({ base: main, head: { agenda: "agenda", roadmap: "roadmap" } }),
  'packages/taste/files/blocks/names.json lost "kpi". Saved decks still hold a shipped block name, so its line stays: point it at the block\'s new name, or at null when the block is retired.',
)
same(
  "a rename keeps the old name pointing at the new one",
  namesFault({
    base: main,
    head: { agenda: "agenda", kpi: "key-number", "key-number": "key-number", roadmap: "roadmap" },
  }),
  undefined,
)
same("a retired name kept at null passes", namesFault({ base: main, head: { ...main, kpi: null } }), undefined)
same("an added name passes", namesFault({ base: main, head: { ...main, timeline: "timeline" } }), undefined)
same("a ledger that is new on the branch judges nothing", droppedNames({ base: undefined, head: main }), [])
same("a ledger deleted on the branch drops every name", droppedNames({ base: main, head: {} }), [
  "agenda",
  "kpi",
  "roadmap",
])
