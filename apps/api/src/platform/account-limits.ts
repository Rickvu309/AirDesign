export type AccountLimits = { readonly logoLookups: number; readonly decks: number; readonly stored: number }

export const hostedAccountLimits: AccountLimits = { logoLookups: 120, decks: 5_000, stored: 20_000_000_000 }

export const accountLimitsOf = (options: { readonly accountLimits?: AccountLimits | undefined }): AccountLimits =>
  options.accountLimits ?? hostedAccountLimits
