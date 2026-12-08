import type { ZoneLink } from "./zone-links.js"

type Refuse = (field: string, note: string) => never

export function checkPath(path: readonly string[], links: readonly ZoneLink[], refuse: Refuse): void {
  const steps = path.slice(1).map((name, at) => `${path[at]!} to ${name}`)
  const linked = new Set(links.map(({ from, to }) => `${from} to ${to}`))
  const missing = steps.find((step) => !linked.has(step))
  if (missing !== undefined)
    refuse("path", `the path takes ${missing}, which no link joins: add the link, or fix the path`)
}
