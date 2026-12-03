import { expect, it } from "vitest"
import { browserApiPaths } from "./browser-api-paths.js"
import { intercomTokenRoute, readIntercomToken } from "./intercom.js"

it("forwards the Intercom token route from the browser to the API", () => {
  expect(intercomTokenRoute).toEqual({ method: "GET", path: "/intercom/token" })
  expect(browserApiPaths).toContain(intercomTokenRoute.path)
})

it("reads only a non-empty string token", () => {
  expect(readIntercomToken({ token: "a.b.c" })).toBe("a.b.c")
  for (const body of [undefined, null, "a.b.c", {}, { token: "" }, { token: 7 }, { ok: false, refusal: "session" }])
    expect(readIntercomToken(body)).toBeUndefined()
})
