import { fileURLToPath } from "node:url"
import fc from "fast-check"
import { restamped } from "./judge-restamp.mjs"
import { propertyParameters } from "../../scripts/property-seed.mjs"

const parameters = (test, index, numRuns) =>
  propertyParameters({ env: process.env, parameters: { numRuns }, file: fileURLToPath(import.meta.url), test, index })

const styles = ["standard", "editorial"]
const rules = ["a", "b", "c", "d"].map((id) => ({ card: "kpi", id: `kpi.${id}`, rule: `Is ${id} so?` }))
const drawing = { standard: { background: [], layers: [] } }
const answer = fc.constantFrom(undefined, "yes", "n/a", "no")

const judged = fc.record({
  kept: fc.subarray(rules, { minLength: 1, maxLength: rules.length - 1 }),
  vendors: fc.uniqueArray(fc.constantFrom("first", "second", "third"), { minLength: 2, maxLength: 3 }),
  answers: fc.array(
    fc.array(fc.array(answer, { minLength: rules.length, maxLength: rules.length }), {
      minLength: styles.length,
      maxLength: styles.length,
    }),
    { minLength: 3, maxLength: 3 },
  ),
})

const verdictOf = (vendor, answers) => ({
  block: "kpi",
  definition: "sha256:tree",
  checklist: "sha256:rules",
  judge: { vendor },
  answers: Object.fromEntries(
    styles.map((style, at) => [
      style,
      Object.fromEntries(
        rules.flatMap((rule, index) => {
          const given = answers[at][index]
          return given === undefined ? [] : [[rule.id, { answer: given, evidence: `${style} ${rule.id}` }]]
        }),
      ),
    ]),
  ),
})

await fc.assert(
  fc.property(judged, ({ kept, vendors, answers }) => {
    const peers = vendors.map((vendor, at) => verdictOf(vendor, answers[at]))
    const verdict = peers[0]
    const then = {
      own: verdict.definition,
      definition: verdict.definition,
      drawings: drawing,
      checklist: verdict.checklist,
      styles,
      rules,
    }
    const now = { ...then, checklist: "sha256:scoped", rules: kept }
    const result = restamped({ verdict, filed: verdict, then, now, peers })
    const dropped = rules.filter((rule) => !kept.includes(rule))
    const failed = peers.some((peer) =>
      dropped.some((rule) => styles.some((style) => peer.answers[style][rule.id]?.answer === "no")),
    )
    if (failed) {
      if (result.stale === undefined) throw new Error("carried a verdict past a dropped rule a judge answered no")
      return
    }
    if (result.stale !== undefined)
      throw new Error(`a dropped rule no judge failed left the verdict stale: ${result.stale}`)
    if (result.verdict.checklist !== now.checklist || result.verdict.definition !== now.definition)
      throw new Error("the carried verdict is not bound to today's checklist and drawing")
  }),
  parameters(
    "carries a verdict past dropped rules exactly when no judge answered one of them no, bound to today's checklist",
    0,
    300,
  ),
)
