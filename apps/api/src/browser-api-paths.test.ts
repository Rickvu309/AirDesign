import { browserApiPaths, frontRoute } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { routes } from "./server.js"

const originOnlyPaths = {
  deploymentHealthProbe: "/health",
  apiBuildVersionServedDirectly: "/version",
  frontCheckAskedThroughTheSiteWorker: frontRoute.path,
  bearerProtectedDeploymentSmokeSession: "/smoke/session",
  signedFileAddressesOfASelfHostWithoutABucket: "/files",
}

it("publishes every browser-facing API path in the catalog", () => {
  const originOnly = Object.values(originOnlyPaths)
  const served = new Set(routes.map(({ path }) => path).filter((path) => !originOnly.includes(path)))
  expect(new Set(browserApiPaths)).toEqual(served)
})
