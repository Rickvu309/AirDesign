import type { Theme, Variables } from "@airdesign/doom"
import type { Kit } from "../parts/index.js"
import { newDeckTheme } from "../variables/index.js"
import { formats, variablesOf } from "../variables/index.js"
import type { definitions } from "./block-list.js"
import type { Minimum } from "../families/kit/index.js"

export function resolvedMinimum({ w, h }: Minimum, variables: Variables) {
  const pixels = (value: Minimum["w"]) => {
    if (typeof value === "number") return value
    const named = variables[value.slice(1, -1)]
    if (typeof named !== "number") throw new Error(`Minimum box ${value} needs a number`)
    return named
  }
  return { w: pixels(w), ...(h === undefined ? {} : { h: pixels(h) }) }
}

type Description = Pick<(typeof definitions)[number], "name" | "forms" | "minimumOf" | "variantProps">

export function guideVariantMinimums(
  definition: Description,
  kitIn: (theme: Theme, variables: Variables) => Kit,
): readonly string[] {
  return definition.variantProps.flatMap(({ variant, props }) => {
    const form = definition.forms.at(-1)!
    const floors = formats.map(({ size }) => {
      const variables = variablesOf(newDeckTheme, size)
      const kit = kitIn(newDeckTheme, variables)
      const plain = resolvedMinimum(definition.minimumOf(form, kit), variables)
      const chosen = resolvedMinimum(definition.minimumOf(form, kit, props), variables)
      return { w: chosen.w, h: chosen.h ?? 0, differs: plain.w !== chosen.w || plain.h !== chosen.h }
    })
    if (!floors.some(({ differs }) => differs)) return []
    const measure = ({ w, h }: { w: number; h: number }) =>
      `${String(w)} px wide${h === 0 ? "" : ` by ${String(h)} px tall`}`
    const [wide, standard] = floors
    const box = measure(wide!)
    const other = measure(standard!)
    const sizes = box === other ? `${box} in both formats` : `${box} on wide slides and ${other} on 4:3 slides`
    return [`- \`${variant}\` with its defaults needs ${sizes}. Content can change the minimum.`]
  })
}
