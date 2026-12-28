export type AccountLimits = { readonly logoLookups: number; readonly decks: number; readonly stored: number }

export const hostedAccountLimits: AccountLimits = { logoLookups: 120, decks: 5_000, stored: 20_000_000_000 }

export const accountLimitsOf = (options: { readonly accountLimits?: AccountLimits | undefined }): AccountLimits =>
  options.accountLimits ?? hostedAccountLimits

export type FilmMakers = boolean | readonly string[]

export const makesFilms = (makers: FilmMakers | undefined, email: string): boolean =>
  typeof makers === "object" ? makers.includes(email.toLowerCase()) : makers === true
