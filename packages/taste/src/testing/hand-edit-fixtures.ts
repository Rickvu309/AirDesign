import type { Sample } from "./fixture-variants.js"

const handEditFixtures: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "data-pipeline": {
    links: [
      { from: "orders_raw", to: "Order schema", says: "Raw orders", over: "CSV" },
      { from: "tax_raw", to: "Order schema", says: "Tax events", over: "JSON" },
      { from: "tax_raw", to: "Duplicate removal", says: "Groups taxes", over: "CSV" },
      { from: "Order schema", to: "orders_clean", says: "Clean orders", over: "SQL" },
      { from: "Duplicate removal", to: "tax_clean", says: "Unique events", over: "ORC" },
    ],
  },
}

export function handEditItems(name: string, key: string, value: readonly unknown[], header: number, sample: Sample) {
  const fixtureItems = handEditFixtures[name]?.[key]
  const sampled = fixtureItems ?? sample[key]
  const useSample = Array.isArray(sampled) && (fixtureItems !== undefined || value.length - header < 2)
  const items: readonly unknown[] = useSample ? sampled : value
  const fixture = Array.isArray(sampled) && !useSample ? {} : sample
  return { items, fixture }
}
