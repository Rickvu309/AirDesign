import type { Sample } from "./fixture-variants.js"

const part = (
  name: string,
  layer: string,
  lane: string,
  [type, technology]: readonly [string, string],
  does: string,
  icon: string,
) => ({ name, layer, lane, type, technology, does, icon })

export const observabilityPoster: Sample = {
  size: "poster",
  title: "Checkout latency pages on-call while logs and traces show where it starts",
  elements: [
    part("Web pods", "Source", "Logs", ["", "Amazon EKS"], "Logs to stdout", "aws/eks"),
    part("Checkout", "Source", "Metrics", ["", "Amazon EKS"], "Times requests", "aws/eks"),
    part("Payments", "Source", "Traces", ["", "Amazon EKS"], "Emits spans", "aws/eks"),
    part("Log agent", "Collect", "Logs", ["", "OpenTelemetry"], "Parses lines", "tech/opentelemetry"),
    part("Scraper", "Collect", "Metrics", ["", "OpenTelemetry"], "Scrapes at 15 s", "tech/opentelemetry"),
    part("Trace agent", "Collect", "Traces", ["", "OpenTelemetry"], "Samples 10%", "tech/opentelemetry"),
    part("CloudWatch", "Store", "Logs", ["Backend", ""], "Keeps 30 days", "aws/cloudwatch"),
    part("Prometheus", "Store", "Metrics", ["Backend", ""], "Keeps 15 days", "tech/prometheus"),
    part("X-Ray", "Store", "Traces", ["Backend", ""], "Indexes traces", "aws/x-ray"),
    part("Errors", "Read", "Logs", ["", "Logs Insights"], "Finds failures", "aws/cloudwatch"),
    part("HighLatency", "Read", "Metrics", ["Alert rule", ""], "p99 > 800 ms", "tech/grafana"),
    part("PagerDuty", "Respond", "Metrics", ["Destination", ""], "Pages on-call", ""),
    part("Trace view", "Read", "Traces", ["Dashboard", ""], "Shows hot spots", "tech/grafana"),
  ],
  links: [
    { from: "Web pods", to: "Log agent", says: "Ships JSON logs", over: "OTLP" },
    { from: "Checkout", to: "Scraper", says: "Exposes latency", over: "HTTP" },
    { from: "Payments", to: "Trace agent", says: "Sends spans", over: "OTLP" },
    { from: "Log agent", to: "CloudWatch", says: "Writes logs", over: "HTTPS" },
    { from: "Scraper", to: "Prometheus", says: "Writes series", over: "HTTPS" },
    { from: "Trace agent", to: "X-Ray", says: "Writes traces", over: "HTTPS" },
    { from: "CloudWatch", to: "Errors", says: "Finds errors", over: "query" },
    { from: "Prometheus", to: "HighLatency", says: "Checks p99 latency", over: "PromQL" },
    { from: "Prometheus", to: "Trace view", says: "Overlays latency", over: "PromQL" },
    { from: "HighLatency", to: "PagerDuty", says: "Sends firing alert", over: "HTTPS" },
    { from: "X-Ray", to: "Trace view", says: "Shows slow traces", over: "HTTPS" },
  ],
}
