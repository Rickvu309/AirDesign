import { expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import { BlockPropertyError } from "../../../tree/index.js"
import { highAvailabilityPoster } from "./testing/poster-sample.js"

const deck = { theme: styles.find(({ id }) => id === "house")!.theme, size: formats[0]!.size }
const second = 1000

const replicated = [
  ["Orders 1b", "Orders 1c"],
  ["Orders 1b", "Orders 1a"],
  ["Web 1b", "Web 1c"],
  ["API 1b", "API 1c"],
  ["Web 1c", "Web 1a"],
].map(([from, to]) => ({ from, to, says: "Copies each write", over: "TCP" }))

const atLimits = {
  ...highAvailabilityPoster,
  links: [...(highAvailabilityPoster.links as readonly object[]), ...replicated],
}

const cpu = (props: object) => {
  const start = process.cpuUsage()
  try {
    block("high-availability", props, deck)
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
  }
  const { user, system } = process.cpuUsage(start)
  return (user + system) / second
}

it.each([
  ["its sample", highAvailabilityPoster],
  ["its limits of 3 zones, 4 tiers, 10 parts and 14 links", atLimits],
])("builds or refuses the poster at %s inside the server's one second of CPU", (_, props) => {
  cpu(props)
  expect((atLimits.links as readonly object[]).length).toBe(14)
  expect(cpu(props)).toBeLessThan(second)
})
