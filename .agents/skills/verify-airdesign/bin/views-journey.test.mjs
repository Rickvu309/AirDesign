import { spawnSync } from "node:child_process"
import { expect, it } from "vitest"

const journey = new URL("../views/views-journey.mjs", import.meta.url).href

const failedExport = `
const { exported } = await import(${JSON.stringify(journey)})
const found = (selector) => ({
  click: async () => {
    if (selector.includes("submit")) throw new Error("the page closed before Export")
  },
  waitFor: async () => {},
  locator: found,
})
const page = {
  locator: found,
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

it("draws a retired style as its colours and fonts, and an offered style as it is", async () => {
  const { retiredLook } = await import(journey)
  const read = (file) => {
    expect(file).toMatch(/choose-style\/styles\/midnight\.json$/)
    return {
      id: "midnight",
      colors: { background: "#0e1626", text: "#f4f6fa" },
      fonts: { heading: "Inter SemiBold", body: "Inter" },
      textStyles: {},
    }
  }
  expect(retiredLook({ ok: true, deck: "d", retired: "The midnight theme was retired" }, "midnight", read)).toBe(
    'variables({"colors":{"background":"#0e1626","text":"#f4f6fa"},"fonts":{"heading":"Inter SemiBold","body":"Inter"}})',
  )
  expect(retiredLook({ ok: true, deck: "d" }, "house", read)).toBeUndefined()
})

it("says the whole refusal, so the author reads why the slide was refused", async () => {
  const { answered } = await import(journey)
  expect(answered({ ok: false, refusal: "field", field: "block", note: "card is a part; copy kit/card" })).toBe(
    '{"refusal":"field","field":"block","note":"card is a part; copy kit/card"}',
  )
})

it("opens the guest page at the stack's own origin, and says why when the person was refused", async () => {
  const { guestAddress } = await import(journey)
  expect(guestAddress("http://127.0.0.1:4312", { status: 200, answer: { ok: true, deck: "d", token: "t0k" } })).toBe(
    "http://127.0.0.1:4312/p/t0k",
  )
  expect(() =>
    guestAddress("http://127.0.0.1:4312", { status: 403, answer: { ok: false, refusal: "origin" } }),
  ).toThrow('the person could not turn the present link on (403): {"ok":false,"refusal":"origin"}')
})

it("makes a page through the server's create route as the signed-in person, and carries a refusal as it came", async () => {
  const { newPageFile } = await import(journey)
  const kit = (json) => ({
    doomRoutes: { create: { path: "/doom/create" } },
    post: async (route, body, cookie) => {
      expect([route.path, cookie]).toEqual(["/doom/create", "session=1"])
      expect(body).toEqual({ deck: expect.stringMatching(/^views[0-9a-f]{12}$/), product: "page", format: "story" })
      return { json }
    },
  })
  expect(await newPageFile(kit({ ok: true }), "session=1", "story")).toMatchObject({ ok: true })
  const refused = { ok: false, refusal: "field", field: "format" }
  expect(await newPageFile(kit(refused), "session=1", "story")).toEqual(refused)
})
