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
