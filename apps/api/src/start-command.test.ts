import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

const repo = new URL("../../../", import.meta.url)
const read = (path: string) => readFileSync(new URL(path, repo), "utf8")

it("loads Sentry before the API in the package start script", () => {
  const { scripts } = JSON.parse(read("apps/api/package.json"))
  expect(scripts.start).toBe("node --enable-source-maps --import ./dist/instrument.js dist/start.js")
})

it("loads Sentry before the API in the Railway start command", () => {
  expect(read(".railway/railway.ts")).toContain(
    'start: "node --enable-source-maps --import ./apps/api/dist/instrument.js apps/api/dist/start.js"',
  )
})

it("names the version and commit it runs when it starts listening, so a person who runs it can tell what they run", async () => {
  const { productVersion } = await import("@airdesign/catalog")
  const { startedLine } = await import("./health-route.js")
  expect(startedLine({ port: 8787, commit: "4acc95d3ec" })).toBe(
    `AirDesign ${productVersion} (commit 4acc95d3ec) is listening on port 8787\n`,
  )
  expect(startedLine({ port: 8787 })).toBe(`AirDesign ${productVersion} is listening on port 8787\n`)
  expect(read("apps/api/src/start.ts")).toContain("process.stdout.write(startedLine({ port, commit }))")
})
