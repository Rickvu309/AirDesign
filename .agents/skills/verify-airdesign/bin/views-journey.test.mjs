import { spawnSync } from "node:child_process"
import { expect, it } from "vitest"

const journey = new URL("../views/views-journey.mjs", import.meta.url).href

const failedExport = `
const { exported } = await import(${JSON.stringify(journey)})
const button = (role, name) => ({
  click: async () => {
    if (role === "button" && name === "Export") throw new Error("the page closed before Export")
  },
})
const page = {
  getByRole: (role, options = {}) => ({ ...button(role, options.name), getByRole: (inner, { name }) => button(inner, name) }),
  waitForEvent: () => new Promise((_, reject) => setTimeout(() => reject(new Error("download never came")), 20)),
  keyboard: { press: async () => {} },
}
const said = await exported(page, "png", "/out/neutral-png").catch((error) => error.message)
await new Promise((resolve) => setTimeout(resolve, 60))
process.stdout.write(said)
`

it("fails an export whose click fails, and the journey lives on after its download wait gives up", () => {
  const ran = spawnSync(process.execPath, ["--input-type=module", "-e", failedExport], { encoding: "utf8" })
  expect(ran.stderr).not.toContain("download never came")
  expect(ran.status).toBe(0)
  expect(ran.stdout).toBe("the page closed before Export")
})
