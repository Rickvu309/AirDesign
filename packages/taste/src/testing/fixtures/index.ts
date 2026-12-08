import type { Fixture } from "../fixture.js"
import { compare } from "./by-need/compare.js"
import { explain } from "./by-need/explain.js"
import { plan } from "./by-need/plan.js"
import { prove } from "./by-need/prove.js"
import { show } from "./by-need/show.js"
import { state } from "./by-need/state.js"

export const fixtures: Readonly<Record<string, Fixture>> = {
  ...prove,
  ...explain,
  ...compare,
  ...plan,
  ...show,
  ...state,
}

export const fixtureField = <K extends keyof Fixture>(field: K) =>
  Object.fromEntries(
    Object.entries(fixtures).flatMap(([name, fixture]) =>
      fixture[field] === undefined ? [] : [[name, fixture[field]]],
    ),
  ) as Readonly<Record<string, NonNullable<Fixture[K]>>>
