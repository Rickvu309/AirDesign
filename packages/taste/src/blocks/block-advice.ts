import { BlockPropertyError } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import {
  budgeted,
  cutAdvice,
  cutCalls,
  nearMiss,
  orderCalls,
  type Raw,
  type Verdict,
} from "../families/rows/block-cuts.js"
import { dropAdvice, orderAdvice, reorderable, shortLabels } from "../families/rows/rows-order.js"

export type { Verdict } from "../families/rows/block-cuts.js"

export function heightNote(fault: string, raw: unknown, plain: (props: Raw) => Verdict): string {
  const [, need, holds] = /(\d+) px of height and .*?holds (\d+) px/u.exec(fault) ?? []
  const over = need === undefined ? 0 : Number(need) - Number(holds)
  const near = need === undefined || (over * fixedFacts.percentPerWhole) / Number(holds) <= nearMiss
  const cut = near ? cutAdvice(raw, budgeted(plain, cutCalls), need === undefined) : undefined
  return `${need === undefined ? "" : ` Over by ${String(over)} px.`}${cut === undefined ? "" : ` Cheapest cut that fits: ${cut}.`}`
}

export function routeNote(error: unknown, raw: unknown, plain: (props: Raw) => Verdict): unknown {
  const kind = error instanceof BlockPropertyError ? reorderable.get(error) : undefined
  if (!(error instanceof BlockPropertyError) || kind === undefined) return error
  const verdict = budgeted(plain, orderCalls)
  const first = /for "([^"]+)"/u.exec(error.message)?.[1] ?? ""
  const { props: brief, longs } = shortLabels(raw)
  if (kind === "label" && longs.length === 0) return error
  const routes = kind === "gutter" || verdict(brief as Raw) === "invalid"
  const order = routes ? orderAdvice(brief, verdict, budgeted(plain, cutCalls)) : undefined
  const drop = routes && order === undefined ? dropAdvice(brief, verdict, first) : undefined
  const cut = !routes && verdict(brief as Raw) === "tall" ? cutAdvice(brief, budgeted(plain, cutCalls)) : undefined
  const fix = !routes
    ? cut === undefined
      ? ""
      : ` Once the label is short, the view is a little too tall: ${cut}.`
    : ` Linked cards must sit side by side. ${
        order ??
        (drop === undefined
          ? "No order of the parts joins every link: drop links until each joins neighbouring cards, or split the view"
          : `No order of the parts joins every link: ${drop}`)
      }.`
  const labels =
    kind === "gutter" && longs.length > 0 ? ` Keep says to 10 characters or fewer on ${longs.join(", ")}.` : ""
  return new BlockPropertyError(error.field, `${error.message}.${fix}${labels}`)
}
