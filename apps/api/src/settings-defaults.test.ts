import { allowance } from "@airdesign/usage"
import { expect, it } from "vitest"

import { airaModel } from "./aira/aira.js"
import { hostedLimits } from "./aira/aira-limits.js"
import { settings } from "./platform/settings-table.js"
import { readStartSettings } from "./platform/start-settings.js"

const described: readonly { readonly name: string; readonly fallback?: string }[] = settings
const fallback = (name: string) => described.find((each) => each.name === name)?.fallback

it("states the Aira model the code really uses", () => {
  expect(fallback("AIRA_MODEL")).toBe(airaModel)
})

it("reads production's allowance, country check and drawing model as the hosted ones", () => {
  const read = readStartSettings({
    SESSION_DATABASE_URL: "postgres://session:a@127.0.0.1/api",
    DECK_DATABASE_URL: "postgres://deck:a@127.0.0.1/api",
    LISTEN_DATABASE_URL: "postgres://listen:a@127.0.0.1/api",
    AIRA_WEEKLY_ALLOWANCE: "4",
    AIRA_COUNTRY_CHECK: "on",
  })
  expect("aira" in read && read.aira.limits).toEqual(hostedLimits)
  expect("aira" in read && read.aira.drawing).toBe(fallback("AIRA_DRAWING_MODEL"))
  expect(hostedLimits.allowance).toBe(allowance)
})
