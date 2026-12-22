import { advise } from "../../tree/index.js"
import type { Refuse } from "./zone-layout.js"
import type { ZoneLink } from "./zone-links.js"

const twice = (list: readonly string[]) => list.find((each, at) => list.indexOf(each) !== at)

export function checkLinks(
  links: readonly ZoneLink[],
  rankOf: ReadonlyMap<string, number>,
  {
    zoned,
    neighboursOnly,
    next,
    sameLayer = false,
    refuse,
    replies = false,
    needsOver = true,
    advised = false,
  }: {
    readonly needsOver?: boolean
    readonly advised?: boolean
    readonly zoned: boolean
    readonly neighboursOnly: boolean
    readonly next?: ReadonlyMap<string, string>
    readonly sameLayer?: boolean
    readonly refuse: Refuse
    readonly replies?: boolean
  },
): void {
  const wish = advised ? (field: string, note: string) => advise(field, "block-form", `${note}.`) : refuse
  const joined = links.map(({ from, to }) => `${from} to ${to}`)
  const repeated = twice(joined)
  if (repeated !== undefined) refuse("links", `${repeated} is linked twice: say both in one label`)
  const both = links.find(({ from, to }) => joined.includes(`${to} to ${from}`))
  if (!replies && both !== undefined)
    refuse(
      "links",
      `${both.from} and ${both.to} link both ways: keep the link from the part that calls, and say the reply in its label, such as "Charges cards, gets receipts"`,
    )
  for (const { from, to, says = "", over } of links) {
    const start = rankOf.get(from) ?? refuse("links", `${from} is no part: add it to elements, or fix its spelling`)
    const end = rankOf.get(to) ?? refuse("links", `${to} is no part: add it to elements, or fix its spelling`)
    const beside =
      start === end
        ? next?.get(from) === to || next?.get(to) === from || (sameLayer && !neighboursOnly)
        : !neighboursOnly || Math.abs(start - end) === 1
    if (!beside)
      refuse(
        "links",
        start === end && next !== undefined && next.size > 0
          ? `${from} and ${to} share a layer with a part between them: list them next to each other in elements so the link joins them directly`
          : `${from} to ${to} must join neighbouring layers: move a part to the layer next to the other`,
      )
    if ((!zoned || says.trim() !== "") && says.trim().split(/\s+/).length < 2)
      wish("links", `${from} to ${to}: say what the link does in two words or more, such as "Places orders"`)
    if (needsOver && over.trim() === "")
      wish("links", `${from} to ${to}: name how it travels, such as HTTPS, SQL or events`)
  }
}
