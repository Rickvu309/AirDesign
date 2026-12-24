import { hostedAccountLimits, type AccountLimits } from "./account-limits.js"
import type { R2Settings } from "./r2-original-store.js"
import { hostedInviteMails, type InviteMails } from "./mail-limit.js"
import { settings, type Setting, type SettingName } from "./settings-table.js"

type Environment = Readonly<Record<string, string | undefined>>

export type StartRefusal = { readonly refusal: string }

function described(name: SettingName): Setting {
  const found: Setting | undefined = settings.find((each) => each.name === name)
  if (found === undefined) throw new Error(name)
  return found
}

function refusal(name: SettingName, problem: string, fix?: string): StartRefusal {
  const { shape, example } = described(name)
  return { refusal: `${name} ${problem}: ${fix ?? `set it to ${shape}, such as ${example}`}.` }
}

function value(env: Environment, name: SettingName): string | undefined {
  const text = env[name]
  return text === undefined || text.length === 0 ? undefined : text
}

const localHosts = ["localhost", "127.0.0.1", "[::1]"]

function urlOf(text: string): URL | undefined {
  try {
    return new URL(text)
  } catch {
    return undefined
  }
}

export function isLocalHost(host: string): boolean {
  return localHosts.includes(host.toLowerCase())
}

function servedProtocol(url: URL): boolean {
  return url.protocol === "https:" || (url.protocol === "http:" && isLocalHost(url.hostname))
}

function addressProblem(text: string, origin: boolean): string | undefined {
  const url = urlOf(text)
  if (url === undefined || !["https:", "http:"].includes(url.protocol) || url.hostname.length === 0)
    return "is not a web address"
  if (!servedProtocol(url)) return "uses http:// on a host other than localhost"
  if (origin && url.origin !== text) return "has more than the scheme and host"
  return undefined
}

export function acceptedOrigin(text: string): boolean {
  return addressProblem(text, true) === undefined
}

export function acceptedResource(text: string): boolean {
  return addressProblem(text, false) === undefined
}

const plainHost = /^[A-Za-z0-9.-]+$/

export function acceptedDomain(text: string): boolean {
  return plainHost.test(text)
}

export type LinearSettings = {
  readonly key: string
  readonly teamId: string
  readonly stateId: string
  readonly feedback: string
  readonly agent: string
}

type MailSettings =
  | { readonly kind: "resend"; readonly key: string; readonly from: string }
  | { readonly kind: "smtp"; readonly url: string; readonly from: string }
  | { readonly kind: "log" }

type StartSettings = {
  readonly sessionUrl: string
  readonly deckUrl: string
  readonly listenUrl: string
  readonly port: number
  readonly listenHost: string
  readonly showSignInLink: boolean
  readonly publicOrigin: string
  readonly siteOrigin: string
  readonly resource: string
  readonly cookieDomain: string | undefined
  readonly hosts: readonly string[]
  readonly commit: string | undefined
  readonly smokeToken: string | undefined
  readonly linear: LinearSettings | undefined
  readonly mail: MailSettings
  readonly r2: R2Settings | undefined
  readonly filesFolder: string
  readonly fontLibrary: boolean
  readonly trimHistory: boolean
  readonly forwardSecret: string | undefined
  readonly inviteMails: InviteMails
  readonly believeNoFront: boolean
  readonly logoDevKey: string | undefined
  readonly pexelsKey: string | undefined
  readonly photo: PhotoSettings | undefined
  readonly accountLimits: AccountLimits
  readonly compareFontLayout: boolean
  readonly aira: {
    readonly on: boolean
    readonly key: string | undefined
    readonly secret: string | undefined
    readonly model: string | undefined
    readonly limits: { readonly allowance: number; readonly countries: boolean; readonly ceiling: number }
  }
  readonly signals: {
    readonly key: string | undefined
    readonly host: string | undefined
    readonly internalEmails: string | undefined
  }
  readonly intercom: { readonly messengerSecret: string; readonly userSecret: string } | undefined
  readonly admin: AdminSettings | undefined
}

type PhotoSettings = { readonly url: string; readonly secret: string }

export type AdminSettings = {
  readonly emails: readonly string[]
  readonly sentry: { readonly token: string; readonly org: string; readonly projects: readonly string[] } | undefined
  readonly posthog: { readonly key: string; readonly project: string; readonly host: string } | undefined
  readonly github: { readonly repo: string; readonly token: string | undefined } | undefined
  readonly intercom: { readonly token: string } | undefined
  readonly linear: string | undefined
}

function together<const Names extends readonly SettingName[]>(
  env: Environment,
  names: Names,
): { readonly values: { readonly [K in keyof Names]: string } } | StartRefusal | undefined {
  const values = names.map((name) => value(env, name))
  if (values.every((each) => each === undefined)) return undefined
  const missing = names.find((name) => value(env, name) === undefined)
  if (missing !== undefined) {
    const given = names.filter((name) => value(env, name) !== undefined)
    return refusal(missing, `is missing while ${given.join(" and ")} is set`)
  }
  return { values: values as { readonly [K in keyof Names]: string } }
}

function onOff(env: Environment, name: SettingName, fallback: boolean): boolean | StartRefusal {
  const text = value(env, name)
  if (text === undefined) return fallback
  if (text === "on" || text === "off") return text === "on"
  return refusal(name, "is neither on nor off")
}

const hostedAllowance = "4"
const hostedCeiling = "200"

function dollars(env: Environment, name: "AIRA_WEEKLY_ALLOWANCE" | "AIRA_WEEKLY_CEILING", hosted: string) {
  const text = value(env, name) ?? hosted
  if (text === "off") return Number.POSITIVE_INFINITY
  if (!/^[0-9]{1,6}(\.[0-9]{1,2})?$/.test(text)) return refusal(name, "is not an amount")
  return Math.round(Number(text) * 100) * 10_000_000
}

function mailCount(env: Environment, name: SettingName, fallback: number): number | StartRefusal {
  const text = value(env, name)
  if (text === undefined) return fallback
  if (!/^[1-9][0-9]{0,6}$/.test(text)) return refusal(name, "is not a whole number of mails from 1 to 9999999")
  return Number(text)
}

function inviteMails(env: Environment): InviteMails | StartRefusal {
  const perAddress = mailCount(env, "INVITE_MAILS_PER_ADDRESS", hostedInviteMails.perAddress)
  if (typeof perAddress !== "number") return perAddress
  const perDay = mailCount(env, "INVITE_MAILS_PER_DAY", hostedInviteMails.perDay)
  if (typeof perDay !== "number") return perDay
  return { perAddress, perDay }
}

function whole(
  env: Environment,
  name: "LOGO_LOOKUPS_PER_HOUR" | "ACCOUNT_DECKS" | "ACCOUNT_STORAGE_GB",
  hosted: number,
) {
  const text = value(env, name)
  if (text === undefined) return hosted
  if (text === "off") return Number.POSITIVE_INFINITY
  if (!/^[0-9]{1,9}$/.test(text)) return refusal(name, "is not a whole number")
  return Number(text)
}

function accountLimits(env: Environment): AccountLimits | StartRefusal {
  const logoLookups = whole(env, "LOGO_LOOKUPS_PER_HOUR", hostedAccountLimits.logoLookups)
  if (typeof logoLookups !== "number") return logoLookups
  const decks = whole(env, "ACCOUNT_DECKS", hostedAccountLimits.decks)
  if (typeof decks !== "number") return decks
  const gigabytes = whole(env, "ACCOUNT_STORAGE_GB", hostedAccountLimits.stored / 1_000_000_000)
  if (typeof gigabytes !== "number") return gigabytes
  return { logoLookups, decks, stored: gigabytes * 1_000_000_000 }
}

function portNumber(text: string | undefined): number {
  if (text === undefined || text.length === 0) return 3000
  if (!/^[0-9]+$/.test(text)) return Number.NaN
  const port = Number(text)
  if (!Number.isInteger(port) || port < 1 || port > 65535) return Number.NaN
  return port
}

function hostList(text: string | undefined): readonly string[] | undefined {
  const names = (text ?? "")
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter((name) => name.length > 0)
  return names.length === 0 ? undefined : names
}

function databaseUrl(env: Environment, name: SettingName): string | StartRefusal {
  const text = value(env, name)
  if (text === undefined) return refusal(name, "is missing")
  const url = urlOf(text)
  if (url === undefined || !["postgres:", "postgresql:"].includes(url.protocol))
    return refusal(name, "is not a Postgres address")
  return text
}

function readMail(env: Environment): MailSettings | StartRefusal {
  const resend = together(env, ["RESEND_API_KEY", "RESEND_FROM"] as const)
  const smtp = together(env, ["SMTP_URL", "SMTP_FROM"] as const)
  if (resend !== undefined && "refusal" in resend) return resend
  if (smtp !== undefined && "refusal" in smtp) return smtp
  if (resend !== undefined && smtp !== undefined)
    return refusal("RESEND_API_KEY", "is set beside SMTP_URL", "keep the settings of only the mail service you use")
  if (resend !== undefined) return { kind: "resend", key: resend.values[0], from: resend.values[1] }
  if (smtp === undefined) return { kind: "log" }
  const url = urlOf(smtp.values[0])
  if (url === undefined || !["smtp:", "smtps:"].includes(url.protocol) || url.hostname.length === 0)
    return refusal("SMTP_URL", "is not an SMTP address")
  return { kind: "smtp", url: smtp.values[0], from: smtp.values[1] }
}

function readPhoto(env: Environment): PhotoSettings | StartRefusal | undefined {
  const photo = together(env, ["PHOTO_URL", "PHOTO_SECRET"] as const)
  if (photo === undefined || "refusal" in photo) return photo
  const [url, secret] = photo.values
  const protocol = urlOf(url)?.protocol
  if (protocol !== "http:" && protocol !== "https:") return refusal("PHOTO_URL", "is not an http or https address")
  return { url, secret }
}

function readR2(env: Environment): R2Settings | StartRefusal | undefined {
  const r2 = together(env, ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"] as const)
  if (r2 === undefined || "refusal" in r2) return r2
  const [accountId, accessKeyId, secretAccessKey, bucket] = r2.values
  return { accountId, accessKeyId, secretAccessKey, bucket }
}

function readLinear(env: Environment): LinearSettings | undefined {
  const key = value(env, "LINEAR_API_KEY")
  const teamId = value(env, "LINEAR_TEAM_ID")
  const stateId = value(env, "LINEAR_TRIAGE_STATE_ID")
  const feedback = value(env, "LINEAR_FEEDBACK_LABEL_ID")
  const agent = value(env, "LINEAR_AGENT_LABEL_ID")
  return key && teamId && stateId && feedback && agent ? { key, teamId, stateId, feedback, agent } : undefined
}

function listed(text: string | undefined): readonly string[] {
  return (text ?? "")
    .split(",")
    .map((each) => each.trim().toLowerCase())
    .filter((each) => each.length > 0)
}

export function posthogQueryHost(host: string | undefined): string {
  const url = urlOf(host ?? "https://us.i.posthog.com") ?? new URL("https://us.i.posthog.com")
  const labels = url.hostname.split(".")
  if (labels.length > 2 && labels[1] === "i") url.hostname = [labels[0], ...labels.slice(2)].join(".")
  return url.origin
}

function readAdmin(env: Environment): AdminSettings | StartRefusal | undefined {
  const sentry = together(env, ["SENTRY_READ_TOKEN", "SENTRY_ORG", "SENTRY_PROJECTS"] as const)
  if (sentry !== undefined && "refusal" in sentry) return sentry
  const posthog = together(env, ["POSTHOG_READ_KEY", "POSTHOG_PROJECT_ID"] as const)
  if (posthog !== undefined && "refusal" in posthog) return posthog
  if (posthog !== undefined && !/^\d+$/.test(posthog.values[1]))
    return refusal("POSTHOG_PROJECT_ID", "is not a project id")
  const repo = value(env, "GITHUB_REPO")
  if (repo !== undefined && !/^[\w.-]+\/[\w.-]+$/.test(repo)) return refusal("GITHUB_REPO", "is not owner/name")
  const githubToken = value(env, "GITHUB_READ_TOKEN")
  if (githubToken !== undefined && repo === undefined)
    return refusal("GITHUB_REPO", "is missing while GITHUB_READ_TOKEN is set")
  const emails = listed(value(env, "ADMIN_EMAILS"))
  if (emails.length === 0) return undefined
  const intercom = value(env, "INTERCOM_ACCESS_TOKEN")
  return {
    emails,
    sentry: sentry && {
      token: sentry.values[0],
      org: sentry.values[1],
      projects: sentry.values[2]
        .split(",")
        .map((each) => each.trim())
        .filter((each) => each.length > 0),
    },
    posthog: posthog && {
      key: posthog.values[0],
      project: posthog.values[1],
      host: posthogQueryHost(value(env, "POSTHOG_HOST")),
    },
    github: repo === undefined ? undefined : { repo, token: githubToken },
    intercom: intercom === undefined ? undefined : { token: intercom },
    linear: readLinear(env)?.key,
  }
}

function hostOf(text: string): string {
  return urlOf(text)?.hostname.toLowerCase() ?? ""
}

export function readStartSettings(env: Environment): StartSettings | StartRefusal {
  const sessionUrl = databaseUrl(env, "SESSION_DATABASE_URL")
  if (typeof sessionUrl !== "string") return sessionUrl
  const deckUrl = databaseUrl(env, "DECK_DATABASE_URL")
  if (typeof deckUrl !== "string") return deckUrl
  const listenUrl = databaseUrl(env, "LISTEN_DATABASE_URL")
  if (typeof listenUrl !== "string") return listenUrl
  const port = portNumber(value(env, "PORT"))
  if (Number.isNaN(port)) return refusal("PORT", "is not a port")
  const publicOrigin = value(env, "PUBLIC_ORIGIN") ?? `http://localhost:${String(port)}`
  const publicProblem = addressProblem(publicOrigin, true)
  if (publicProblem !== undefined) return refusal("PUBLIC_ORIGIN", publicProblem)
  const siteOrigin = value(env, "SITE_ORIGIN") ?? publicOrigin
  const siteProblem = addressProblem(siteOrigin, true)
  if (siteProblem !== undefined) return refusal("SITE_ORIGIN", siteProblem)
  const resource = value(env, "MCP_RESOURCE") ?? `${publicOrigin}/mcp`
  const resourceProblem = addressProblem(resource, false)
  if (resourceProblem !== undefined) return refusal("MCP_RESOURCE", resourceProblem)
  const cookieDomain = value(env, "COOKIE_DOMAIN")
  if (cookieDomain !== undefined && !acceptedDomain(cookieDomain))
    return refusal("COOKIE_DOMAIN", "is not a plain host name")
  const mail = readMail(env)
  if ("refusal" in mail) return mail
  const r2 = readR2(env)
  if (r2 !== undefined && "refusal" in r2) return r2
  const photo = readPhoto(env)
  if (photo !== undefined && "refusal" in photo) return photo
  const airaState = value(env, "AIRA") ?? ""
  if (!["", "on", "off"].includes(airaState)) return refusal("AIRA", "is neither on nor off")
  const fontLibrary = onOff(env, "FONT_LIBRARY", true)
  if (typeof fontLibrary !== "boolean") return fontLibrary
  const trimHistory = onOff(env, "HISTORY_TRIM", true)
  if (typeof trimHistory !== "boolean") return trimHistory
  const countries = onOff(env, "AIRA_COUNTRY_CHECK", true)
  if (typeof countries !== "boolean") return countries
  const allowance = dollars(env, "AIRA_WEEKLY_ALLOWANCE", hostedAllowance)
  if (typeof allowance !== "number") return allowance
  const invites = inviteMails(env)
  if ("refusal" in invites) return invites
  const ceiling = dollars(env, "AIRA_WEEKLY_CEILING", hostedCeiling)
  if (typeof ceiling !== "number") return ceiling
  const limits = accountLimits(env)
  if ("refusal" in limits) return limits
  const model = value(env, "AIRA_MODEL")
  if (model !== undefined && !/^[A-Za-z0-9][A-Za-z0-9._:@/-]*$/.test(model))
    return refusal("AIRA_MODEL", "is not a model id")
  const airaKey = value(env, "AIRA_ANTHROPIC_KEY")
  const airaSecret = value(env, "AIRA_USER_SECRET")
  const airaOn = airaState !== "off" && airaKey !== undefined
  if (airaOn && airaSecret === undefined)
    return refusal("AIRA_USER_SECRET", "is missing while AIRA_ANTHROPIC_KEY is set")
  if (airaOn && airaSecret !== undefined && airaSecret.length < 32)
    return refusal("AIRA_USER_SECRET", "is shorter than 32 characters")
  if (value(env, "POSTHOG_KEY") !== undefined && (airaSecret === undefined || airaSecret.length < 32))
    return refusal("AIRA_USER_SECRET", "is missing or shorter than 32 characters while POSTHOG_KEY is set")
  const messengerSecret = value(env, "INTERCOM_MESSENGER_SECRET")
  const admin = readAdmin(env)
  if (admin !== undefined && "refusal" in admin) return admin
  const hosts = hostList(value(env, "API_HOSTS")) ?? [
    ...new Set([hostOf(publicOrigin), hostOf(resource), ...localHosts]),
  ]
  if (mail.kind === "log") {
    const answered = [
      ["PUBLIC_ORIGIN", [hostOf(publicOrigin)]],
      ["SITE_ORIGIN", [hostOf(siteOrigin)]],
      ["MCP_RESOURCE", [hostOf(resource)]],
      ["API_HOSTS", hosts.map((host) => host.replace(/:\d+$/, ""))],
    ] as const
    const outside = answered.find(([, names]) => !names.every(isLocalHost))
    if (outside !== undefined) return refusal("SMTP_URL", `is missing while ${outside[0]} is not on localhost`)
  }
  const showSignInLink = mail.kind === "log"
  return {
    sessionUrl,
    deckUrl,
    listenUrl,
    port,
    listenHost: showSignInLink ? "127.0.0.1" : "0.0.0.0",
    showSignInLink,
    publicOrigin,
    siteOrigin,
    resource,
    cookieDomain,
    hosts,
    commit: value(env, "RAILWAY_GIT_COMMIT_SHA"),
    smokeToken: value(env, "SMOKE_TOKEN"),
    linear: readLinear(env),
    mail,
    r2,
    filesFolder: value(env, "FILES_FOLDER") ?? "data/files",
    fontLibrary,
    trimHistory,
    forwardSecret: value(env, "FORWARD_SECRET"),
    inviteMails: invites,
    believeNoFront: airaOn && countries && value(env, "FORWARD_SECRET") === undefined,
    logoDevKey: value(env, "LOGO_DEV_SECRET_KEY"),
    pexelsKey: value(env, "PEXELS_API_KEY"),
    photo,
    accountLimits: limits,
    compareFontLayout: value(env, "NODE_ENV") === "development" && value(env, "AIRDESIGN_COMPARE_FONT_LAYOUT") === "1",
    aira: { on: airaOn, key: airaKey, secret: airaSecret, model, limits: { allowance, countries, ceiling } },
    signals: {
      key: value(env, "POSTHOG_KEY"),
      host: value(env, "POSTHOG_HOST"),
      internalEmails: value(env, "INTERNAL_EMAILS"),
    },
    intercom: messengerSecret && airaSecret ? { messengerSecret, userSecret: airaSecret } : undefined,
    admin,
  }
}

export type BootstrapUrls = {
  readonly admin: string
  readonly session: string
  readonly deck: string
  readonly listen: string
  readonly migrator: string
}

const bootstrapNames = {
  admin: "ADMIN_DATABASE_URL",
  migrator: "MIGRATOR_DATABASE_URL",
  session: "SESSION_DATABASE_URL",
  deck: "DECK_DATABASE_URL",
  listen: "LISTEN_DATABASE_URL",
} as const satisfies Record<keyof BootstrapUrls, SettingName>

function passwordOf(text: string): string {
  try {
    return decodeURIComponent(new URL(text).password)
  } catch {
    return ""
  }
}

export function readBootstrapSettings(env: Environment): BootstrapUrls | StartRefusal {
  const urls: Partial<Record<keyof BootstrapUrls, string>> = {}
  for (const [role, name] of Object.entries(bootstrapNames) as [keyof BootstrapUrls, SettingName][]) {
    const url = databaseUrl(env, name)
    if (typeof url !== "string") return url
    if (role !== "admin" && passwordOf(url).length === 0) return refusal(name, "has no password")
    urls[role] = url
  }
  return urls as BootstrapUrls
}

export function readSetupSettings(env: Environment): { readonly migrator: string } | StartRefusal {
  const migrator = databaseUrl(env, "MIGRATOR_DATABASE_URL")
  return typeof migrator === "string" ? { migrator } : migrator
}

export type SentrySettings = {
  readonly dsn: string | undefined
  readonly environment: string
  readonly commit: string | undefined
}

export function readDeckDatabase(env: Environment): string | StartRefusal {
  return databaseUrl(env, "DECK_DATABASE_URL")
}

export function readSessionDatabase(env: Environment): string | StartRefusal {
  return databaseUrl(env, "SESSION_DATABASE_URL")
}

export function readSentrySettings(env: Environment): SentrySettings {
  return {
    dsn: value(env, "SENTRY_DSN"),
    environment: value(env, "RAILWAY_ENVIRONMENT_NAME") ?? "development",
    commit: value(env, "RAILWAY_GIT_COMMIT_SHA"),
  }
}

export const noFrontLine =
  "FORWARD_SECRET is unset while AIRA_COUNTRY_CHECK is on, so the API believes no visitor country or address a front server passes on, and Aira answers every visitor as one whose country is unknown: set FORWARD_SECRET on the API and on the front server, or set AIRA_COUNTRY_CHECK to off."
