import type * as doom from "@airdesign/doom"
import { startRules, variablesOf } from "@airdesign/taste"

export const landRules = (refit: doom.Refit | undefined): Pick<doom.LandBy, "starts" | "variables" | "refit"> => ({
  starts: startRules,
  variables: variablesOf,
  ...(refit === undefined ? {} : { refit }),
})
