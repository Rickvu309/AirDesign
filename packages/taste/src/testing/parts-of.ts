import { kitFor } from "../parts/index.js"
import { definitionNamed } from "../catalog/block-names.js"

export function partsOf(
  name: string,
  props: unknown = {},
  observe: (part: string, props: unknown) => void = () => {},
): readonly string[] {
  const definition = definitionNamed(name)
  if (definition === undefined) return []
  const used = new Set<string>()
  definition.build(
    props,
    kitFor(definition, {
      used: (part, owner, props) => {
        if (owner !== "legend" || part !== "label") {
          used.add(part)
          observe(part, props)
        }
      },
    }),
  )
  return [...used]
}
