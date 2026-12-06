import type { Sample } from "./fixture-variants.js"

const handEditFixtures: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "agent-architecture": {
    links: [
      { from: "Support chat", to: "Content filter", says: "Web prompt", over: "HTTPS" },
      { from: "Content filter", to: "Support agent", says: "Safe prompt", over: "HTTPS" },
      { from: "Session memory", to: "Support agent", says: "Past orders", over: "Query" },
      { from: "Support agent", to: "Reasoning model", says: "Plan request", over: "Claude" },
      { from: "Support agent", to: "Order lookup", says: "Lookup call", over: "Invoke" },
      { from: "Order lookup", to: "Support agent", says: "Order state", over: "Invoke" },
      { from: "Support agent", to: "Session memory", says: "New notes", over: "Put" },
    ],
  },
  "ci-cd-pipeline": {
    links: [
      { from: "cart", to: "Image build", says: "Runs on merge", over: "hook" },
      { from: "Image build", to: "Unit tests", says: "Checks cart:2.4", over: "job" },
      { from: "Image build", to: "Image scan", says: "Audits cart:2.4", over: "scan" },
      { from: "Unit tests", to: "Staging", says: "Ships cart:2.4", over: "Helm" },
      { from: "Image scan", to: "Staging", says: "Passes cart:2.4", over: "gate" },
      { from: "Staging", to: "Production", says: "Moves cart:2.4", over: "Git" },
    ],
  },
  "data-pipeline": {
    links: [
      { from: "orders_raw", to: "Order schema", says: "Raw orders", over: "CSV" },
      { from: "tax_raw", to: "Order schema", says: "Tax events", over: "JSON" },
      { from: "tax_raw", to: "Duplicate removal", says: "Groups taxes", over: "CSV" },
      { from: "Order schema", to: "orders_clean", says: "Clean orders", over: "SQL" },
      { from: "Duplicate removal", to: "tax_clean", says: "Unique events", over: "ORC" },
    ],
  },
  "deployment-view": {
    links: [
      { from: "Web application (Java)", to: "API application (Java)", over: "HTTPS" },
      { from: "API application (Java)", to: "PostgreSQL database", over: "SQL" },
    ],
  },
  "iot-edge": {
    links: [
      { from: "Vibration sensors", to: "Line 3 gateway", says: "Pump vibration", over: "Modbus" },
      { from: "Temperature sensors", to: "Line 3 gateway", says: "Motor heat", over: "Modbus" },
      { from: "Line 3 gateway", to: "AWS IoT Core", says: "Stored batches", over: "MQTT" },
    ],
  },
  "kubernetes-cluster": {
    links: [
      { from: "payments Pods", to: "ledger Pods", over: "SQL" },
      { from: "ledger Pods", to: "payments Pods", over: "gRPC" },
    ],
  },
  "migration-flow": {
    links: [
      { from: "orders", to: "AWS DMS", says: "Streams changes", over: "redo log" },
      { from: "AWS DMS", to: "orders replica", says: "Writes rows", over: "JDBC" },
      { from: "orders replica", to: "orders primary", says: "Cutover: switch writes", over: "Route 53" },
    ],
  },
  "mlops-lifecycle": {
    links: [
      { from: "Churn data v12", to: "Training job", says: "Snapshot v12", over: "mount" },
      { from: "Training job", to: "Model registry", says: "Model v8 weights", over: "upload" },
      { from: "Model registry", to: "Churn endpoint", says: "Approved v8", over: "deployment" },
      { from: "Churn endpoint", to: "Drift monitor", says: "Request inputs", over: "logs" },
      { from: "Drift monitor", to: "Training job", says: "Drift > 0.3 alert", over: "Event Grid" },
    ],
  },
  "multi-agent-system": {
    links: [
      { from: "Planning lead", to: "Demand analyst", says: "Model demand", over: "HTTPS" },
      { from: "Demand analyst", to: "Planning lead", says: "Demand model", over: "HTTPS" },
      { from: "Planning lead", to: "Stock planner", says: "Count stock", over: "HTTPS" },
      { from: "Stock planner", to: "Planning lead", says: "Stock count", over: "HTTPS" },
      { from: "Demand analyst", to: "Task ledger", says: "Saves model", over: "Firestore" },
      { from: "Stock planner", to: "Task ledger", says: "Saves count", over: "Firestore" },
    ],
  },
  "queue-workers": {
    links: [
      { from: "invoice-jobs", to: "Worker 1", says: "First invoice job", over: "SQS" },
      { from: "invoice-jobs", to: "Worker 2", says: "Next invoice job", over: "HTTPS" },
      { from: "Workers", to: "invoice-jobs", says: "Unfinished job visible after 45 s", over: "SQS" },
      { from: "Workers", to: "invoice-dead-letter", says: "Failed on 3rd receive", over: "API" },
    ],
  },
  "rag-pipeline": {
    links: [
      { from: "Policies", to: "Indexing job", says: "New files", over: "S3" },
      { from: "Indexing job", to: "Policy index", says: "Chunk vectors", over: "Aurora" },
      { from: "Chat app", to: "Query service", says: "Staff query", over: "HTTPS" },
      { from: "Query service", to: "Policy index", says: "Question vector", over: "Aurora" },
      { from: "Query service", to: "Answer model", says: "Prompt chunks", over: "Claude" },
      { from: "Answer model", to: "Chat app", says: "Sourced answer", over: "HTTPS" },
    ],
  },
  "streaming-pipeline": {
    links: [
      { from: "Click tracker", to: "clickstream", says: "Page clicks", over: "Kafka" },
      { from: "clickstream-0", to: "sessionizer-1", says: "Owned clicks", over: "TCP" },
      { from: "clickstream-1", to: "sessionizer-2", says: "Lane clicks", over: "SASL" },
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
      { from: "Web pods", to: "Log agent", says: "Raw logs", over: "TCP" },
      { from: "Checkout", to: "Scraper", says: "Request counts", over: "HTTP" },
      { from: "Payments", to: "Trace agent", says: "All spans", over: "gRPC" },
      { from: "Log agent", to: "CloudWatch", says: "Log lines", over: "API" },
      { from: "Scraper", to: "Prometheus", says: "Samples out", over: "HTTP" },
      { from: "Trace agent", to: "X-Ray", says: "Kept traces", over: "API" },
      { from: "Prometheus", to: "Slow checkout", says: "Slow share", over: "query" },
      { from: "X-Ray", to: "Trace view", says: "Long spans", over: "API" },
      { from: "Slow checkout", to: "oncall-pages", says: "Alert page", over: "API" },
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
