import type { TextStyleName } from "@airdesign/doom"
import type { TemplateNode } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

export function quoteSpecimens(kit: Kit): readonly PartSample[] {
  const bylineGaps = { small: 9, regular: 8, large: 15 }
  const cases: readonly (Case & { readonly words: string; readonly person?: string; readonly role?: string })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ words: "We ship in two days.", emphasis })),
    { hard: "Long text", words: "We cut the month-end close from nine days to four." },
    { hard: "Empty text", words: "We close in four days.", person: "", role: "Finance Director" },
    { hard: "Number text", words: "1,248.75" },
  ]
  return cases.flatMap(({ hard, person = "Maya Chen", role = "", ...sample }) =>
    Object.entries(bylineGaps).map(([size, gap]) => {
      const props = { ...sample, person, role, size }
      const quote = kit.part("quote", props)
      const [words, byline] = quote.children as readonly [TemplateNode, TemplateNode]
      const { chars, style } = byline.props?.text as { readonly chars: string; readonly style: TextStyleName }
      const trailingLeading = person === "" ? 11 : 6
      const maxH = kit.labelSize(chars, style).h - trailingLeading
      const node = {
        ...quote,
        props: { ...quote.props, layout: { ...(quote.props?.layout as object), gap } },
        children: [
          words,
          { ...byline, props: { ...byline.props, sizing: { ...(byline.props?.sizing as object), maxH } } },
        ],
      }
      return { hard, props, node, empty: person === "" }
    }),
  )
}
