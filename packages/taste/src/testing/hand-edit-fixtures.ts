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
  "queue-workers": {
    links: [
      { from: "invoice-jobs", to: "Invoice worker 1", says: "First invoice job", over: "SQS" },
      { from: "invoice-jobs", to: "Invoice worker 2", says: "Next invoice job", over: "HTTPS" },
      { from: "Workers", to: "invoice-jobs", says: "Unfinished job visible after 45 s", over: "SQS" },
      { from: "Workers", to: "invoice-jobs-dlq", says: "Failed on 3rd receive", over: "API" },
    ],
  },
  "streaming-pipeline": {
    links: [
      { from: "Click collector", to: "clickstream", says: "Page clicks", over: "Kafka" },
      { from: "clickstream-0", to: "sessionizer-1", says: "Owned clicks", over: "TCP" },
      { from: "clickstream-1", to: "sessionizer-2", says: "Lane clicks", over: "SASL" },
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
