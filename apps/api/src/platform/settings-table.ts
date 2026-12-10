type Group = "Database" | "Address" | "Mail" | "Files" | "Aira" | "Services" | "Development"

type Reader = "start" | "bootstrap" | "setup" | "instrument"

export type Setting = {
  readonly name: string
  readonly group: Group
  readonly what: string
  readonly shape: string
  readonly example: string
  readonly fallback?: string
  readonly ownServer?: string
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
    what: "A secret the front server sends, so the API trusts the visitor country and address it passes on. The address caps sign-in mail per visitor; without the secret, the API counts the address that connects to it, unless that is this machine or Aira's country check is on.",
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
    what: "A secret that turns each account into an id that Anthropic, PostHog and Intercom see instead of the address.",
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
    fallback: "claude-sonnet-5-5",
    readBy: ["start"],
  },
  {
    name: "ANTHROPIC_BASE_URL",
    group: "Aira",
    what: "Sends Aira's model calls to this address instead of Anthropic's. The Anthropic SDK reads it.",
    shape: "an https address",
    example: "https://llm-proxy.example.com",
    fallback: "https://api.anthropic.com",
    readBy: ["start"],
  },
  {
    name: "AIRA_WEEKLY_ALLOWANCE",
    group: "Aira",
    what: "Caps what each account spends on Aira's model each week, in US dollars, reset every Monday. With nothing set the cap is 4 dollars, the hosted service's own cap, so a server that sets nothing never spends without a limit. On your own server set off for no cap, or your own amount.",
    shape: "an amount of US dollars, or off",
    example: "off",
    fallback: "4",
    ownServer: "off",
    readBy: ["start"],
  },
  {
    name: "AIRA_COUNTRY_CHECK",
    group: "Aira",
    what: "on keeps Aira from visitors in countries Anthropic does not serve, read from the visitor-country header a front server sends with FORWARD_SECRET. With nothing set the check is on, as on the hosted service, and a visitor whose country is not known, as every visitor is without FORWARD_SECRET, cannot use Aira. On your own server set off.",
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
    what: "Sends product events to PostHog.",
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
    what: "Reports server errors to Sentry.",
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
    readBy: ["instrument"],
  },
  {
    name: "RAILWAY_GIT_COMMIT_SHA",
    group: "Services",
    what: "The commit /health and Sentry report.",
    shape: "a commit hash",
    example: "4acc95d3ec",
    fallback: "none",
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
    name: "LOGO_DEV_SECRET_KEY",
    group: "Services",
    what: "Adds Logo.dev to brand logo search. Without it, search uses the bundled logos and each brand's own site.",
    shape: "a Logo.dev secret key",
    example: "sk_your_key",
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
  {
    name: "SMOKE_TOKEN",
    group: "Services",
    what: "Lets a deploy check open a test session.",
    shape: "a long random value",
    example: "the output of openssl rand -hex 32",
    fallback: "off",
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

function exampleLine(setting: Setting): string {
  if (setting.ownServer !== undefined) return `${setting.name}=${setting.ownServer}`
  const line = `${setting.name}=${setting.example.startsWith("the output of ") ? "" : setting.example}`
  return setting.group === "Database" ? line : `# ${line}`
}

function note(setting: Setting): string {
  if (setting.fallback !== undefined) return `${setting.what} Default: ${setting.fallback}.`
  if (setting.group === "Database") return `${setting.what} Read by ${setting.readBy.join(" and ")}.`
  return setting.what
}

export function envExample(): string {
  const lines = [
    "# Every setting AirDesign reads. Generated from apps/api/src/platform/settings-table.ts by pnpm regen.",
    "# With the database settings and the two Aira lines set to off, AirDesign runs on http://localhost:3000 and calls no service of ours.",
    "# With docker compose, the database and the two Aira lines are set for you: put any other setting in a file named .env beside compose.yaml.",
  ]
  for (const group of groups) {
    lines.push("", `# ${group}`)
    for (const setting of settings.filter((each: Setting) => each.group === group)) {
      lines.push("", `# ${note(setting)}`, exampleLine(setting))
    }
  }
  return `${lines.join("\n")}\n`
}
