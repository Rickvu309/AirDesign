import { expect, it } from "vitest"
import { browserApiPaths } from "./browser-api-paths.js"
import { intercomTokenRoute } from "./intercom.js"

it("forwards the Intercom token route from the browser to the API", () => {
  expect(intercomTokenRoute).toEqual({ method: "GET", path: "/intercom/token" })
  expect(browserApiPaths).toContain(intercomTokenRoute.path)
})
