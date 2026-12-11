import { admitCaller } from "./account/caller-log.js"
import { logoFinder, type LogoFinder } from "./doom/brand-logo.js"
import type { ApiOptions } from "./api-options.js"
import { accountLimitsOf, type AccountLimits } from "./platform/account-limits.js"
import type { Sql } from "./platform/pool.js"

type Looked = {
  readonly options: ApiOptions & { readonly session: Sql; readonly accountLimits?: AccountLimits }
  readonly now: () => number
}

function lookups({ options, now }: Looked, email: string): Pick<LogoFinder, "admit"> {
  const most = accountLimitsOf(options).logoLookups
  if (!Number.isFinite(most)) return {}
  return { admit: async () => (await admitCaller(options.session, email, "logo", now(), undefined, most)).ok }
}

export const countedFinder = (visit: Looked, email: string): LogoFinder => ({
  ...logoFinder(visit.options),
  ...lookups(visit, email),
  lane: email,
})
