import { mix } from "./numbers.js"

export type Key<View> = { readonly at: number; readonly view: View }

export function viewAt<View extends Readonly<Record<string, number>>>(keys: readonly Key<View>[], beat: number): View {
  const next = keys.findIndex(({ at }) => at >= beat)
  if (next <= 0) return (next === 0 ? keys[0] : keys.at(-1))!.view
  const [from, to] = [keys[next - 1]!, keys[next]!]
  const long = to.at - from.at
  const t = (beat - from.at) / long
  const slope = (at: number, part: string) => {
    const [before, here, after] = [keys[at - 1], keys[at]!, keys[at + 1]]
    if (before === undefined || after === undefined) return 0
    const left = (here.view[part]! - before.view[part]!) / (here.at - before.at)
    const right = (after.view[part]! - here.view[part]!) / (after.at - here.at)
    return left * right <= 0 ? 0 : (2 * left * right) / (left + right)
  }
  const eased = t * t * (3 - 2 * t)
  const bent = (part: string) => t * (1 - t) * long * ((1 - t) * slope(next - 1, part) - t * slope(next, part))
  return Object.fromEntries(
    Object.keys(from.view).map((part) => [part, mix(from.view[part]!, to.view[part]!, eased) + bent(part)]),
  ) as View
}
