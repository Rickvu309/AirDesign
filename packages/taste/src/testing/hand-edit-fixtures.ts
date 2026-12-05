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
  "event-driven": {
    links: [
      { from: "Checkout", to: "orders", says: "New order", over: "REST" },
      { from: "Payments", to: "orders", says: "Paid order", over: "SDK" },
      { from: "orders", to: "shipping-sub", says: "All events", over: "fan" },
      { from: "orders", to: "email-sub", says: "Each event", over: "fan" },
      { from: "shipping-sub", to: "Shipping", says: "Event batch", over: "gRPC" },
      { from: "email-sub", to: "Email", says: "One event", over: "HTTP" },
    ],
  },
  "observability-pipeline": {
    links: [
      { from: "Checkout pods", to: "Log pipeline", says: "Raw logs", over: "TCP" },
      { from: "Checkout API", to: "Metric pipeline", says: "Request counts", over: "OTLP" },
      { from: "Payment API", to: "Trace pipeline", says: "All spans", over: "gRPC" },
      { from: "Log pipeline", to: "CloudWatch Logs", says: "Log lines", over: "API" },
      { from: "Metric pipeline", to: "Prometheus", says: "Samples out", over: "HTTP" },
      { from: "Trace pipeline", to: "X-Ray", says: "Kept traces", over: "API" },
      { from: "Prometheus", to: "HighLatency", says: "Slow share", over: "query" },
      { from: "X-Ray", to: "Latency board", says: "Long spans", over: "API" },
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
