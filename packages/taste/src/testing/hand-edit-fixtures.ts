import type { Sample } from "./fixture.js"
import { fixtures } from "./fixtures/index.js"

export function handEditItems(name: string, key: string, value: readonly unknown[], header: number, sample: Sample) {
  const fixtureItems = fixtures[name]?.handEdit?.[key]
  const sampled = fixtureItems ?? sample[key]
  const useSample = Array.isArray(sampled) && (fixtureItems !== undefined || value.length - header < 2)
  const items: readonly unknown[] = useSample ? sampled : value
  const fixture = Array.isArray(sampled) && !useSample ? {} : sample
  return { items, fixture }
}
