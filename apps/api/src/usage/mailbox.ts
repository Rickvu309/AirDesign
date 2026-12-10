const plusTagged: ReadonlySet<string> = new Set([
  "gmail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "fastmail.com",
])

const sameDomain: Readonly<Record<string, string>> = { "googlemail.com": "gmail.com" }

export function mailboxOf(email: string): string {
  const at = email.lastIndexOf("@")
  if (at < 1) return email
  const written = email.slice(at + 1).toLowerCase()
  const domain = sameDomain[written] ?? written
  const whole = email.slice(0, at).toLowerCase()
  const local = plusTagged.has(domain) ? whole.split("+")[0]! : whole
  const box = domain === "gmail.com" ? local.replaceAll(".", "") : local
  return box === "" ? email : `${box}@${domain}`
}
