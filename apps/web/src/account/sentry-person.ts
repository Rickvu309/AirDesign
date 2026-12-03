import * as Sentry from "@sentry/react"

export function nameSentryPerson({ email, name }: { readonly email: string; readonly name: string | null }): void {
  Sentry.setUser(name === null ? { email } : { email, username: name })
}

export function forgetSentryPerson(): void {
  Sentry.setUser(null)
}
