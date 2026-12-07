import { sampleOf } from "../samples.js"
import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

type Logo = { readonly company: string; readonly picture: string; readonly ratio: number }

export function logoSpecimens(kit: Kit): readonly PartSample[] {
  const { company, picture, ratio } = (sampleOf("logo-wall") as { readonly logos: readonly Logo[] }).logos[0]!
  const cases: readonly (Case & Partial<Logo> & { readonly empty?: boolean })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ company, picture, ratio: Number(ratio), emphasis })),
    { hard: "Long text", company: "Civic Rail and Transit Alliance" },
    { hard: "Empty text", company: "Northwind", empty: true },
    { hard: "Number text", company: "360" },
  ]
  return cases.map(({ hard, empty, ...sample }) => {
    const props = { ...sample, size: "large" }
    return { hard, empty, props, node: kit.part("logo", props) }
  })
}
