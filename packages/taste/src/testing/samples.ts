import { blocks } from "../catalog/index.js"
import { compareSamples } from "./compare-samples.js"
import type { Sample } from "./fixture.js"
import { fixtureField, fixtures } from "./fixtures/index.js"
import { proveChartSamples, proveChartVariantSamples } from "./prove-chart-samples.js"
import { stateSamples, stateVariantSamples } from "./state-samples.js"
import { requestCacheSamples, requestCacheVariants } from "./request-cache-samples.js"

export { nearbyOfferings } from "./positioning-map-sample.js"
export { type Companion, companionOf } from "./companions.js"

const samples: Readonly<Record<string, Sample>> = {
  ...requestCacheSamples,
  ...proveChartSamples,
  ...stateSamples,
  ...compareSamples,
  ...fixtureField("sample"),
}

const variantSamples: Readonly<Record<string, Sample>> = {
  ...requestCacheVariants,
  ...proveChartVariantSamples,
  ...stateVariantSamples,
}

const definitions = new Map(blocks().map((block) => [block.name, block]))
const variantPropertyOf = (block: string, variant?: string) =>
  block === "kpi" && variant === "row" ? "variant" : (fixtures[block]?.variantProperty ?? "variant")

export function defaultVariantOf(block: string): string | undefined {
  const definition = definitions.get(block)
  const property = variantPropertyOf(block)
  const value = samples[block]?.[property] ?? definition?.props[property]?.default
  return variantsOf(block).find((variant) => variant === value)
}

export const variantsOf = (block: string): readonly string[] => {
  const variants = [...(definitions.get(block)?.variants ?? []), ...Object.keys(fixtures[block]?.fixtureVariants ?? {})]
  const namedDefault = fixtures[block]?.defaultVariant
  return namedDefault === undefined || variants.includes(namedDefault) ? variants : [namedDefault, ...variants]
}

export function sampleOf(block: string, variant?: string): Sample {
  const sample = samples[block] ?? {}
  if (variant === undefined || variant === defaultVariantOf(block)) return sample
  if (variantsOf(block).includes(variant)) {
    const fixture = fixtures[block]?.fixtureVariants?.[variant]
    if (fixture !== undefined) return { ...sample, ...fixture }
    const property = variantPropertyOf(block, variant)
    if (definitions.get(block)?.props[property] !== undefined)
      return {
        ...sample,
        ...(fixtures[block]?.variantSamples?.[variant] ?? variantSamples[`${block}/${variant}`]),
        [property]: variant,
      }
  }
  throw new Error(`${block}: no sample selector for variant ${variant}`)
}
