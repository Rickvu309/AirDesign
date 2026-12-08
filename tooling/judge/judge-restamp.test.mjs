import assert from "node:assert/strict"

import { installScratch, restamped, restampTempRoot } from "./judge-restamp.mjs"

const keptRule = { card: "kpi", id: "kpi.rule", rule: "Is the number clear?" }
const droppedRule = { card: "label", id: "label.ons", rule: "Is the ONS label on one line?" }
const addedRule = { card: "kpi", id: "kpi.added", rule: "Is the unit shown?" }
const drawing = { standard: { background: [], layers: [{ box: { x: 0, y: 0, w: 480, h: 120 }, children: [] }] } }
const unavailable = { answer: "n/a", evidence: "No number row is shown." }
const failed = { answer: "no", evidence: "The label has two lines." }
const kept = { standard: { [keptRule.id]: { answer: "yes", evidence: "one number, large" } } }

const judgeOf = (vendor, answers) => ({
  block: "kpi",
  definition: "sha256:tree",
  checklist: "sha256:rules",
  judge: { vendor },
  answers,
})
const withDropped = (vendor, answer) =>
  judgeOf(vendor, {
    standard: { ...kept.standard, [droppedRule.id]: answer },
    editorial: { ...kept.standard, [droppedRule.id]: answer },
  })
const partial = (vendor) => judgeOf(vendor, kept)

const judged = withDropped("first", unavailable)
const then = {
  own: judged.definition,
  definition: judged.definition,
  drawings: drawing,
  checklist: judged.checklist,
  styles: ["standard", "editorial"],
  rules: [keptRule, droppedRule],
}
const today = { ...then, checklist: "sha256:scoped", rules: [keptRule] }
const stamp = (peers, now = today) => restamped({ verdict: judged, filed: judged, then, now, peers })
const carried = { verdict: { ...judged, checklist: today.checklist } }

assert.deepEqual(stamp([partial("first"), partial("second")]), carried, "a dropped rule no judge answered carries")
assert.deepEqual(
  stamp([partial("first"), withDropped("second", unavailable)]),
  carried,
  "a dropped rule only one judge answered carries",
)
assert.match(
  stamp([partial("first"), withDropped("second", failed)]).stale,
  /label\.ons was answered no by second in standard/,
  "a dropped rule answered no stays stale when other judges never answered it",
)
assert.match(stamp([partial("first")]).stale, /two vendors/, "one vendor is not enough")
assert.match(
  stamp([partial("first"), partial("second")], { ...today, rules: [{ ...keptRule, rule: "Changed?" }] }).stale,
  /subset/,
  "a reworded rule does not carry",
)
assert.match(
  stamp([partial("first"), partial("second")], { ...today, rules: [keptRule, addedRule] }).stale,
  /subset/,
  "an added rule does not carry",
)
assert.match(
  stamp([partial("first"), partial("second")], { ...today, rules: [addedRule] }).stale,
  /subset/,
  "a dropped rule traded for an added one does not carry",
)
assert.deepEqual(
  stamp([partial("first"), partial("second")], {
    ...today,
    rules: [{ ...keptRule, when: "always", exceptVariants: ["dense"] }],
  }),
  carried,
  "fields the digest ignores do not stop a carry",
)
const folded = { ...today, block: "kpi", rules: [{ ...droppedRule, card: "kpi" }] }
assert.deepEqual(
  stamp([partial("first"), withDropped("second", failed)], folded),
  carried,
  "a block keeps a judged question and its answer when it takes ownership of the question",
)
assert.match(
  stamp([partial("first"), partial("second")], { ...folded, rules: [{ ...droppedRule, card: "point" }] }).stale,
  /subset/,
  "a question moved to another part is not a fold into the block",
)

const askedOf = (rules) => `asked:${rules.map(({ card, id, rule }) => `${card}/${id}/${rule}`).join("|")}`
const rescoped = { ...then, checklist: askedOf(then.rules), rules: [{ ...keptRule, variants: ["row"] }, droppedRule] }
assert.deepEqual(
  restamped({ verdict: judged, filed: judged, then, now: rescoped, asked: askedOf }),
  { verdict: { ...judged, checklist: rescoped.checklist } },
  "a sheet asked the same rules carries to today's digest without a second vendor",
)
assert.match(
  restamped({
    verdict: judged,
    filed: judged,
    then,
    now: { ...rescoped, checklist: askedOf([...then.rules, addedRule]), rules: [...then.rules, addedRule] },
    asked: askedOf,
  }).stale,
  /subset/,
  "a scope change that adds a rule to the sheet does not carry",
)

const retirement = {
  ...judged,
  images: {},
  answers: {},
  history: [{ ...judged, retired: [{ style: "standard", rule: keptRule.id }] }],
}
assert.deepEqual(
  restamped({ verdict: retirement, now: { ...today, definition: "sha256:new-tree" } }),
  { verdict: { ...retirement, definition: "sha256:new-tree", checklist: today.checklist } },
  "a retired verdict refreshes its empty ledger entry and keeps its history",
)
for (const verdict of [
  { ...retirement, history: [] },
  { ...retirement, answers: kept },
])
  assert.match(
    restamped({ verdict, now: today }).stale,
    /its definition was not/,
    "an unjudged entry or a verdict with live answers still needs proof",
  )

const onStoreDisk = (folder) => (folder.startsWith("/data") ? 2 : 1)
const tempRoot = (env, tmpdir) =>
  restampTempRoot({ env, tmpdir, storePath: "/data/.pnpm-store/v11", deviceOf: onStoreDisk })
assert.equal(tempRoot({}, "/tmp"), "/data/.pnpm-store", "the temp dir lands on the package store's disk")
assert.equal(tempRoot({}, "/data/tmp"), "/data/tmp", "a temp dir already on the store's disk is kept")
assert.equal(tempRoot({ TMPDIR: "/scratch" }, "/scratch"), "/scratch", "TMPDIR overrides the store's disk")

const installs = []
const installWith = (offlineFails) => (command, args, cwd) => {
  installs.push({ command, args, cwd })
  if (offlineFails && args.includes("--offline")) throw new Error("ERR_PNPM_NO_OFFLINE_TARBALL")
}
const store = "/data/.pnpm-store/v11"
installScratch("/scratch", store, installWith(false))
assert.deepEqual(
  installs.map(({ args }) => args),
  [["install", "--frozen-lockfile", "--offline", "--ignore-scripts", "--store-dir", store]],
  "the scratch install reads the store the main checkout uses",
)
installs.length = 0
installScratch("/scratch", store, installWith(true))
assert.deepEqual(
  installs.map(({ args }) => args),
  [
    ["install", "--frozen-lockfile", "--offline", "--ignore-scripts", "--store-dir", store],
    ["install", "--frozen-lockfile", "--ignore-scripts", "--store-dir", store],
  ],
  "a package missing from the store falls back to a networked install into that store",
)
installs.length = 0
installScratch("/scratch", undefined, installWith(false))
assert.ok(!installs[0].args.includes("--store-dir"), "without a known store pnpm picks its own")

console.log("judge-restamp tests passed")
