import { expect, it } from "vitest"

import { block, formats, styles } from "./index.js"
import { BlockPropertyError } from "./tree/index.js"
import { sampleOf } from "./testing/samples.js"

const second = 1000
const posters = [
  "ci-cd-pipeline",
  "data-pipeline",
  "event-driven",
  "iot-edge",
  "migration-flow",
  "multi-agent-system",
  "observability-pipeline",
  "rag-pipeline",
] as const

const cpu = (name: string, props: object, theme: (typeof styles)[number]["theme"]) => {
  const start = process.cpuUsage()
  try {
    block(name, props, { theme, size: formats[0]!.size })
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
  }
  const { user, system } = process.cpuUsage(start)
  return (user + system) / second
}

const data = sampleOf("data-pipeline", "poster") as {
  readonly elements: readonly object[]
  readonly links: readonly object[]
}
const crowded = {
  ...data,
  elements: [
    ...data.elements,
    {
      name: "orders_archive",
      layer: "Silver storage",
      lane: "Orders",
      type: "Dataset",
      technology: "Amazon S3",
      does: "",
      icon: "aws/s3",
    },
  ],
  links: [...data.links, { from: "Order schema", to: "orders_archive", says: "Write archive", over: "S3" }],
}

it.each(styles.filter(({ id }) => id === "house" || id === "consulting"))(
  "builds every stage poster sample, and refuses a poster too tall for every level, inside the server's one second of CPU in $id",
  ({ theme }) => {
    for (const name of posters) {
      const sample = sampleOf(name, "poster")
      cpu(name, sample, theme)
      expect(cpu(name, sample, theme), name).toBeLessThan(second)
    }
    cpu("data-pipeline", crowded, theme)
    expect(() => block("data-pipeline", crowded, { theme, size: formats[0]!.size })).toThrow(/split the flow/)
    expect(cpu("data-pipeline", crowded, theme)).toBeLessThan(second)
  },
)
