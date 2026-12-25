import { adminSettings } from "./admin-settings-table.js"

export type Group = "Database" | "Address" | "Mail" | "Files" | "Aira" | "Services" | "Development"

type Reader = "start" | "bootstrap" | "setup" | "instrument"

export type Setting = {
  readonly name: string
  readonly group: Group
  readonly what: string
  readonly shape: string
  readonly example: string
  readonly fallback?: string
  readonly ownServer?: string
  readonly hostedOnly?: true
  readonly readBy: readonly Reader[]
}

export const settings = [
  {
    name: "ADMIN_DATABASE_URL",
    group: "Database",
    what: "A Postgres superuser address that bootstrap uses once to create the four roles below. The container sets it to its own Postgres and makes the four roles from it, with new passwords at each start.",
    shape: "a Postgres superuser address",
    example: "postgres://postgres:password@localhost:5432/airdesign",
    readBy: ["bootstrap"],
  },
  {
    name: "MIGRATOR_DATABASE_URL",
    group: "Database",
    what: "The role that creates and upgrades the tables when setup runs.",
    shape: "a Postgres address with the migrator role and its password",
    example: "postgres://migrator:password@localhost:5432/airdesign",
    readBy: ["bootstrap", "setup"],
  },
  {
    name: "SESSION_DATABASE_URL",
    group: "Database",
    what: "The role that keeps accounts, sign-in and agent connections.",
    shape: "a Postgres address with the session role and its password",
    example: "postgres://session:password@localhost:5432/airdesign",
    readBy: ["bootstrap", "start"],
  },
  {
    name: "DECK_DATABASE_URL",
    group: "Database",
    what: "The role that keeps decks and their history.",
    shape: "a Postgres address with the deck role and its password",
    example: "postgres://deck:password@localhost:5432/airdesign",
    readBy: ["bootstrap", "start"],
  },
  {
    name: "LISTEN_DATABASE_URL",
    group: "Database",
    what: "The role that tells open tabs when a deck changes.",
    shape: "a Postgres address with the listen role and its password",
    example: "postgres://listen:password@localhost:5432/airdesign",
    readBy: ["bootstrap", "start"],
  },
  {
    name: "HISTORY_TRIM",
    group: "Database",
    what: "Empties edits older than the 7 days undo can reach, when the server starts, once a day and after a save, and keeps who edited what and when. The content does not come back. off keeps every edit whole from the next start on.",
    shape: "on or off",
    example: "off",
    fallback: "on",
    readBy: ["start"],
  },
  {
    name: "PORT",
    group: "Address",
    what: "The port the server listens on.",
    shape: "a port number from 1 to 65535",
    example: "3000",
    fallback: "3000",
    readBy: ["start"],
  },
  {
    name: "PUBLIC_ORIGIN",
    group: "Address",
    what: "The address people open. Sign-in links, the MCP address and every OAuth address are built from it. Behind a proxy that ends TLS, give the https address people see.",
    shape: "the address people open, starting with https:// (http:// only on localhost)",
    example: "https://decks.example.com",
    fallback: "http://localhost:<PORT>",
    readBy: ["start"],
  },
  {
    name: "SITE_ORIGIN",
    group: "Address",
    what: "The address of the sign-in pages.",
    shape: "an address starting with https:// (http:// only on localhost)",
    example: "https://decks.example.com",
    fallback: "PUBLIC_ORIGIN",
    readBy: ["start"],
  },
  {
    name: "MCP_RESOURCE",
    group: "Address",
    what: "The MCP address agents connect to.",
    shape: "an address starting with https:// (http:// only on localhost)",
    example: "https://decks.example.com/mcp",
    fallback: "PUBLIC_ORIGIN followed by /mcp",
    readBy: ["start"],
  },
  {
    name: "API_HOSTS",
    group: "Address",
    what: "The host names the MCP server answers to, separated by commas.",
    shape: "host names separated by commas",
    example: "decks.example.com",
    fallback: "the hosts of PUBLIC_ORIGIN and MCP_RESOURCE, and localhost",
    readBy: ["start"],
  },
  {
    name: "COOKIE_DOMAIN",
    group: "Address",
    what: "Shares the sign-in cookie with every host under this domain.",
    shape: "a plain host name",
    example: "example.com",
    fallback: "the cookie stays on the host that set it",
    readBy: ["start"],
  },
  {
    name: "FORWARD_SECRET",
    group: "Address",
    what: "A secret the front server sends, so the API trusts the visitor country and address it passes on. The address caps sign-in mail and agent registrations per visitor; without the secret, the API counts the address that connects to it, unless that is this machine or Aira's country check is on. The self-host image makes one at each start for its own front, which passes on the address that connected; behind your own proxy, set it and have the proxy send it with the visitor's address, or every visitor counts as the proxy.",
    shape: "a long random value",
    example: "the output of openssl rand -hex 32",
    fallback:
      "no front server is trusted: with Aira's country check on, no visitor's country is known, so Aira serves no one",
    readBy: ["start"],
  },
  {
    name: "SMTP_URL",
    group: "Mail",
    what: "Sends sign-in and sharing mail through this SMTP server. With no mail service set, PUBLIC_ORIGIN, SITE_ORIGIN, MCP_RESOURCE and API_HOSTS must be on localhost, the server listens on 127.0.0.1 only, and each mail is written to the server log. Until the first account exists, the sign-in page opens its link itself, so anyone who can open this server's page on this machine can make that first account: sign up as soon as it starts. After that, every link and code is only in the log. Never put a proxy in front of such a server.",
    shape: "an smtp:// or smtps:// address",
    example: "smtps://user:password@mail.example.com:465",
    fallback: "mail is written to the server log",
    readBy: ["start"],
  },
  {
    name: "SMTP_FROM",
    group: "Mail",
    what: "The sender of mail sent through SMTP_URL.",
    shape: "a mail address",
    example: "AirDesign <sign-in@example.com>",
    readBy: ["start"],
  },
  {
    name: "RESEND_API_KEY",
    group: "Mail",
    what: "Sends mail through Resend instead of SMTP.",
    shape: "a Resend API key",
    example: "re_your_key",
    fallback: "off",
    readBy: ["start"],
  },
  {
    name: "RESEND_FROM",
    group: "Mail",
    what: "The sender of mail sent through Resend.",
    shape: "a mail address",
    example: "AirDesign <sign-in@example.com>",
    readBy: ["start"],
  },
  {
    name: "INVITE_MAILS_PER_ADDRESS",
    group: "Mail",
    what: "Caps the share invites mailed to one mailbox in a day, from every sender together. Plus tags count as the same mailbox. A share past the cap still lands; only its mail is held.",
    shape: "a whole number of mails",
    example: "10",
    fallback: "10",
    readBy: ["start"],
  },
  {
    name: "INVITE_MAILS_PER_DAY",
    group: "Mail",
    what: "Caps the share invites this server mails in a day, from every sender to every address. A share past the cap still lands; only its mail is held.",
    shape: "a whole number of mails",
    example: "2000",
    fallback: "2000",
    readBy: ["start"],
  },
  {
    name: "FILES_FOLDER",
    group: "Files",
    what: "The folder that keeps uploaded pictures and downloaded fonts when no bucket is set.",
    shape: "a folder path",
    example: "/data/files",
    fallback: "data/files in the folder the server starts in",
    readBy: ["start"],
  },
  {
    name: "FONT_LIBRARY",
    group: "Files",
    what: "Downloads a font a deck names from the Google Fonts files on raw.githubusercontent.com and keeps it in the file store. off keeps to the two bundled families, and other fonts fall back to them.",
    shape: "on or off",
    example: "off",
    fallback: "on",
    readBy: ["start"],
  },
  {
    name: "R2_ACCOUNT_ID",
    group: "Files",
    what: "Keeps files in a Cloudflare R2 bucket instead of FILES_FOLDER. Set all four R2 settings or none.",
    shape: "your Cloudflare account id",
    example: "your-account-id",
    fallback: "off",
    readBy: ["start"],
  },
  {
    name: "R2_ACCESS_KEY_ID",
    group: "Files",
    what: "The R2 access key id.",
    shape: "an R2 access key id",
    example: "your-access-key-id",
    readBy: ["start"],
  },
  {
    name: "R2_SECRET_ACCESS_KEY",
    group: "Files",
    what: "The R2 secret access key.",
    shape: "an R2 secret access key",
    example: "your-secret-access-key",
    readBy: ["start"],
  },
  {
    name: "R2_BUCKET",
    group: "Files",
    what: "The R2 bucket name.",
    shape: "an R2 bucket name",
    example: "airdesign-files",
    readBy: ["start"],
  },
  {
    name: "AIRA_ANTHROPIC_KEY",
    group: "Aira",
    what: "Turns on Aira, the agent inside the app, with your own Anthropic key. Without it Aira says it is off and everything else works.",
    shape: "an Anthropic API key",
    example: "sk-ant-your-key",
    fallback: "Aira is off",
    readBy: ["start"],
  },
  {
    name: "AIRA_USER_SECRET",
    group: "Aira",
    what: "A secret that turns each account into an id, sent instead of the address to the services this server reaches: Anthropic once Aira has a key, and PostHog and Intercom only when their keys are set.",
    shape: "32 or more random characters",
    example: "the output of openssl rand -hex 32",
    fallback: "in the container, one made on first start and kept beside FILES_FOLDER",
    readBy: ["start"],
  },
  {
    name: "AIRA_MODEL",
    group: "Aira",
    what: "The Claude model Aira uses.",
    shape: "a Claude model id",
    example: "claude-opus-5-5",
    fallback: "claude-sonnet-5-6",
    readBy: ["start"],
  },
  {
    name: "AIRA_DRAWING_MODEL",
    group: "Aira",
    what: "The Claude model Aira moves to for the rest of a request once it starts an illustration. Off draws with AIRA_MODEL. When this model cannot answer, Aira goes on with AIRA_MODEL.",
    shape: "a Claude model id, or off",
    example: "claude-opus-5-6",
    fallback: "claude-opus-5-6",
    ownServer: "off",
    readBy: ["start"],
  },
  {
    name: "ANTHROPIC_BASE_URL",
    group: "Aira",
    what: "Sends Aira's model calls to this address instead of Anthropic's. The Anthropic SDK reads it. The server there must pass on the anthropic-beta header.",
    shape: "an https address",
    example: "https://llm-proxy.example.com",
    fallback: "https://api.anthropic.com",
    readBy: ["start"],
  },
  {
    name: "AIRA_WEEKLY_ALLOWANCE",
    group: "Aira",
    what: "Caps what each account spends on Aira's model each week, in US dollars. Aira's weekly usage resets each Monday at 00:00 UTC.",
    shape: "an amount of US dollars, or off",
    example: "off",
    fallback: "4",
    ownServer: "off",
    readBy: ["start"],
  },
  {
    name: "AIRA_WEEKLY_CEILING",
    group: "Aira",
    what: "Caps what every account together spends on Aira's model each week, in US dollars, reset every Monday, so many accounts cannot add up to an unbounded bill. Accounts younger than a week share a quarter of it, so new accounts cannot use up the rest.",
    shape: "an amount of US dollars, or off",
    example: "off",
    fallback: "200",
    ownServer: "off",
    readBy: ["start"],
  },
  {
    name: "AIRA_COUNTRY_CHECK",
    group: "Aira",
    what: "on keeps Aira from visitors in countries Anthropic does not serve, read from the visitor-country header a front server sends with FORWARD_SECRET. A visitor whose country is not known, as every visitor is without FORWARD_SECRET, then cannot use Aira.",
    shape: "on or off",
    example: "off",
    fallback: "on",
    ownServer: "off",
    readBy: ["start"],
  },
  {
    name: "AIRA",
    group: "Aira",
    what: "Turns Aira off while keeping its key.",
    shape: "on or off",
    example: "off",
    fallback: "on when AIRA_ANTHROPIC_KEY is set",
    readBy: ["start"],
  },
  {
    name: "POSTHOG_KEY",
    group: "Services",
    what: "Sends product events, and once a minute the server's thread timings, to PostHog.",
    shape: "a PostHog project key",
    example: "phc_your_key",
    fallback: "off",
    readBy: ["start"],
  },
  {
    name: "POSTHOG_HOST",
    group: "Services",
    what: "The PostHog address events go to.",
    shape: "an https address",
    example: "https://us.i.posthog.com",
    fallback: "https://us.i.posthog.com",
    readBy: ["start"],
  },
  {
    name: "INTERNAL_EMAILS",
    group: "Services",
    what: "Accounts whose events PostHog marks as your team's, separated by commas.",
    shape: "mail addresses separated by commas",
    example: "you@example.com",
    fallback: "none",
    readBy: ["start"],
  },
  {
    name: "SENTRY_DSN",
    group: "Services",
    what: "Reports server errors, request counts and sampled request timings to Sentry.",
    shape: "a Sentry DSN",
    example: "https://key@o0.ingest.sentry.io/0",
    fallback: "off",
    readBy: ["instrument"],
  },
  {
    name: "RAILWAY_ENVIRONMENT_NAME",
    group: "Services",
    what: "The environment name errors are filed under in Sentry.",
    shape: "an environment name",
    example: "production",
    fallback: "development",
    hostedOnly: true,
    readBy: ["instrument"],
  },
  {
    name: "RAILWAY_GIT_COMMIT_SHA",
    group: "Services",
    what: "The commit /health and Sentry report.",
    shape: "a commit hash",
    example: "4acc95d3ec",
    fallback: "none",
    hostedOnly: true,
    readBy: ["start", "instrument"],
  },
  {
    name: "LINEAR_API_KEY",
    group: "Services",
    what: "Files feedback in Linear. Set all five Linear settings or none.",
    shape: "a Linear API key",
    example: "lin_api_your_key",
    fallback: "feedback stays in the database",
    readBy: ["start"],
  },
  {
    name: "LINEAR_TEAM_ID",
    group: "Services",
    what: "The Linear team feedback goes to.",
    shape: "a Linear team id",
    example: "your-team-id",
    readBy: ["start"],
  },
  {
    name: "LINEAR_TRIAGE_STATE_ID",
    group: "Services",
    what: "The Linear state new feedback starts in.",
    shape: "a Linear state id",
    example: "your-state-id",
    readBy: ["start"],
  },
  {
    name: "LINEAR_FEEDBACK_LABEL_ID",
    group: "Services",
    what: "The Linear label for feedback from people.",
    shape: "a Linear label id",
    example: "your-label-id",
    readBy: ["start"],
  },
  {
    name: "LINEAR_AGENT_LABEL_ID",
    group: "Services",
    what: "The Linear label for feedback from agents.",
    shape: "a Linear label id",
    example: "your-label-id",
    readBy: ["start"],
  },
  {
    name: "LOGO_LOOKUPS_PER_HOUR",
    group: "Services",
    what: "How many brands each account may look up in an hour that no earlier lookup found, since each one can call logo.dev and store a logo for everyone. A brand already found does not count. With nothing set it is 120. Set off for no limit.",
    shape: "a whole number, or off",
    example: "120",
    fallback: "120",
    readBy: ["start"],
  },
  {
    name: "ACCOUNT_DECKS",
    group: "Files",
    what: "How many decks one account may keep, trashed decks included. An account at the limit still opens, edits and deletes its decks; only a new deck is refused.",
    shape: "a whole number, or off",
    example: "5000",
    fallback: "5000",
    ownServer: "off",
    readBy: ["start"],
  },
  {
    name: "ACCOUNT_STORAGE_GB",
    group: "Files",
    what: "How much one account's decks may store, in gigabytes: their pictures and every edit saved from now on, counted on the deck's owner. An account past it still opens its decks, deletes them and undoes an agent's run; new pictures, decks and edits are refused until decks are deleted.",
    shape: "a whole number of gigabytes, or off",
    example: "20",
    fallback: "20",
    ownServer: "off",
    readBy: ["start"],
  },
  {
    name: "LOGO_DEV_SECRET_KEY",
    group: "Services",
    what: "Adds Logo.dev to brand logo search. Without it, search uses the bundled logos and each brand's own site.",
    shape: "a Logo.dev secret key",
    example: "sk_your_key",
    fallback: "off",
    readBy: ["start"],
  },
  {
    name: "PEXELS_API_KEY",
    group: "Services",
    what: "Lets agents search Pexels for free stock photos, each with its photographer's credit. Without it, photo search tells the agent it is not set up.",
    shape: "a Pexels API key",
    example: "your-pexels-key",
    fallback: "off",
    readBy: ["start"],
  },
  {
    name: "PHOTO_URL",
    group: "Services",
    what: "The address of the photo service that cuts a subject out of a photo and erases things from it. It needs PHOTO_SECRET too. Without it, those two edits say they are not available and every other photo edit works.",
    shape: "an address starting with http:// or https://",
    example: "http://localhost:3100",
    fallback: "off",
    readBy: ["start"],
  },
  {
    name: "PHOTO_SECRET",
    group: "Services",
    what: "The secret the photo service asks for, the same one it was started with.",
    shape: "the photo service's secret",
    example: "your-photo-secret",
    fallback: "off",
    readBy: ["start"],
  },
  {
    name: "INTERCOM_MESSENGER_SECRET",
    group: "Services",
    what: "Signs people into the Intercom support chat. It also needs AIRA_USER_SECRET and a web build with an Intercom app id.",
    shape: "an Intercom Messenger secret",
    example: "your-messenger-secret",
    fallback: "off",
    readBy: ["start"],
  },
  ...adminSettings,
  {
    name: "SMOKE_TOKEN",
    group: "Services",
    what: "Lets a deploy check open a test session.",
    shape: "a long random value",
    example: "the output of openssl rand -hex 32",
    fallback: "off",
    hostedOnly: true,
    readBy: ["start"],
  },
  {
    name: "NODE_ENV",
    group: "Development",
    what: "Set to development to allow the font layout comparison below.",
    shape: "development or production",
    example: "development",
    fallback: "production",
    readBy: ["start"],
  },
  {
    name: "AIRDESIGN_COMPARE_FONT_LAYOUT",
    group: "Development",
    what: "Logs how served fonts measure against the bundled layout, in development only.",
    shape: "1 or 0",
    example: "1",
    fallback: "0",
    readBy: ["start"],
  },
] as const satisfies readonly Setting[]

export type SettingName = (typeof settings)[number]["name"]

const groups: readonly Group[] = ["Database", "Address", "Mail", "Files", "Aira", "Services", "Development"]

export const hostedOnlyNote =
  "Only the hosted service at studio.airdesign.app uses it: leave it unset on your own server."

function exampleLine(setting: Setting): string {
  return `# ${setting.name}=${setting.example.startsWith("the output of ") ? "" : setting.example}`
}

export function defaultOf(setting: Setting): string | undefined {
  if (setting.ownServer === undefined) return setting.fallback
  return `${setting.ownServer} on your own server, ${String(setting.fallback)} at the hosted service`
}

function note(setting: Setting): string {
  const what = setting.hostedOnly === true ? `${setting.what} ${hostedOnlyNote}` : setting.what
  const fallback = defaultOf(setting)
  if (fallback !== undefined) return `${what} Default: ${fallback}.`
  if (setting.group === "Database") return `${what} Read by ${setting.readBy.join(" and ")}.`
  return what
}

export function envExample(): string {
  const lines = [
    "# Every setting AirDesign reads. Generated from apps/api/src/platform/settings-table.ts by pnpm regen.",
    "# With docker compose, copy this file to .env as it is and start: compose sets the database itself.",
    "# Without compose, also set the database addresses below, and AirDesign runs on http://localhost:3000.",
    "# On your own server the hosted service's limits on Aira, decks and storage are off until you set them.",
    "# A default start reaches one outside host, raw.githubusercontent.com, for the fonts a deck names; FONT_LIBRARY=off stops that.",
  ]
  for (const group of groups) {
    lines.push("", `# ${group}`)
    for (const setting of settings.filter((each: Setting) => each.group === group)) {
      lines.push("", `# ${note(setting)}`, exampleLine(setting))
    }
  }
  return `${lines.join("\n")}\n`
}
