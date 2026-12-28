---
title: "AirDesign self-host settings"
description: "Every setting a self-hosted AirDesign reads: what it does, what to put there and its default."
order: 6
---

# Self-host settings

AirDesign reads these 66 settings. With `docker compose`, put them in a file named `.env` beside `compose.yaml`. Compose sets `ADMIN_DATABASE_URL` and `FILES_FOLDER` itself, so `.env` cannot change them.

On your own server no allowance or plan limit of the hosted service applies until you set it: `AIRA_DRAWING_MODEL` is `off`, `AIRA_WEEKLY_ALLOWANCE` is `off`, `AIRA_WEEKLY_CEILING` is `off`, `AIRA_COUNTRY_CHECK` is `off`, `ACCOUNT_DECKS` is `off` and `ACCOUNT_STORAGE_GB` is `off`. The hosted service uses `AIRA_DRAWING_MODEL=claude-opus-5-6`, `AIRA_WEEKLY_ALLOWANCE=4`, `AIRA_WEEKLY_CEILING=200`, `AIRA_COUNTRY_CHECK=on`, `ACCOUNT_DECKS=5000` and `ACCOUNT_STORAGE_GB=20`. The limits that keep one account from overloading your machine or your mail stay on.

A setting marked "Hosted service only" matters only to studio.airdesign.app: `RAILWAY_ENVIRONMENT_NAME`, `RAILWAY_GIT_COMMIT_SHA` and `SMOKE_TOKEN`.

## Database

### ADMIN_DATABASE_URL

A Postgres superuser address that bootstrap uses once to create the four roles below. The container sets it to its own Postgres and makes the four roles from it, with new passwords at each start.

- Value: a Postgres superuser address, such as `postgres://postgres:password@localhost:5432/airdesign`.

### MIGRATOR_DATABASE_URL

The role that creates and upgrades the tables when setup runs.

- Value: a Postgres address with the migrator role and its password, such as `postgres://migrator:password@localhost:5432/airdesign`.

### SESSION_DATABASE_URL

The role that keeps accounts, sign-in and agent connections.

- Value: a Postgres address with the session role and its password, such as `postgres://session:password@localhost:5432/airdesign`.

### DECK_DATABASE_URL

The role that keeps decks and their history.

- Value: a Postgres address with the deck role and its password, such as `postgres://deck:password@localhost:5432/airdesign`.

### LISTEN_DATABASE_URL

The role that tells open tabs when a deck changes.

- Value: a Postgres address with the listen role and its password, such as `postgres://listen:password@localhost:5432/airdesign`.

### HISTORY_TRIM

Empties edits older than the 7 days undo can reach, when the server starts, once a day and after a save, and keeps who edited what and when. The content does not come back. off keeps every edit whole from the next start on.

- Value: on or off, such as `off`.
- Default: `on`.

## Address

### PORT

The port the server listens on.

- Value: a port number from 1 to 65535, such as `3000`.
- Default: `3000`.

### PUBLIC_ORIGIN

The address people open. Sign-in links, the MCP address and every OAuth address are built from it. Behind a proxy that ends TLS, give the https address people see.

- Value: the address people open, starting with https:// (http:// only on localhost), such as `https://decks.example.com`.
- Default: `http://localhost:<PORT>`.

### SITE_ORIGIN

The address of the sign-in pages.

- Value: an address starting with https:// (http:// only on localhost), such as `https://decks.example.com`.
- Default: `PUBLIC_ORIGIN`.

### MCP_RESOURCE

The MCP address agents connect to.

- Value: an address starting with https:// (http:// only on localhost), such as `https://decks.example.com/mcp`.
- Default: PUBLIC_ORIGIN followed by /mcp.

### API_HOSTS

The host names the MCP server answers to, separated by commas.

- Value: host names separated by commas, such as `decks.example.com`.
- Default: the hosts of PUBLIC_ORIGIN and MCP_RESOURCE, and localhost.

### COOKIE_DOMAIN

Shares the sign-in cookie with every host under this domain.

- Value: a plain host name, such as `example.com`.
- Default: the cookie stays on the host that set it.

### FORWARD_SECRET

A secret the front server sends, so the API trusts the visitor country and address it passes on. The address caps sign-in mail and agent registrations per visitor; without the secret, the API counts the address that connects to it, unless that is this machine or Aira's country check is on. The self-host image makes one at each start for its own front, which passes on the address that connected; behind your own proxy, set it and have the proxy send it with the visitor's address, or every visitor counts as the proxy.

- Value: a long random value, such as the output of openssl rand -hex 32.
- Default: no front server is trusted: with Aira's country check on, no visitor's country is known, so Aira serves no one.

## Mail

### SMTP_URL

Sends sign-in and sharing mail through this SMTP server. With no mail service set, PUBLIC_ORIGIN, SITE_ORIGIN, MCP_RESOURCE and API_HOSTS must be on localhost, the server listens on 127.0.0.1 only, and each mail is written to the server log. Until the first account exists, the sign-in page opens its link itself, so anyone who can open this server's page on this machine can make that first account: sign up as soon as it starts. After that, every link and code is only in the log. Never put a proxy in front of such a server.

- Value: an smtp:// or smtps:// address, such as `smtps://user:password@mail.example.com:465`.
- Default: mail is written to the server log.

### SMTP_FROM

The sender of mail sent through SMTP_URL.

- Value: a mail address, such as `AirDesign <sign-in@example.com>`.

### RESEND_API_KEY

Sends mail through Resend instead of SMTP.

- Value: a Resend API key, such as `re_your_key`.
- Default: `off`.

### RESEND_FROM

The sender of mail sent through Resend.

- Value: a mail address, such as `AirDesign <sign-in@example.com>`.

### INVITE_MAILS_PER_ADDRESS

Caps the share invites mailed to one mailbox in a day, from every sender together. Plus tags count as the same mailbox. A share past the cap still lands; only its mail is held.

- Value: a whole number of mails, such as `10`.
- Default: `10`.

### INVITE_MAILS_PER_DAY

Caps the share invites this server mails in a day, from every sender to every address. A share past the cap still lands; only its mail is held.

- Value: a whole number of mails, such as `2000`.
- Default: `2000`.

## Files

### FILES_FOLDER

The folder that keeps uploaded pictures and downloaded fonts when no bucket is set.

- Value: a folder path, such as `/data/files`.
- Default: data/files in the folder the server starts in.

### FONT_LIBRARY

Downloads a font a deck names from the Google Fonts files on raw.githubusercontent.com and keeps it in the file store. off keeps to the two bundled families, and other fonts fall back to them.

- Value: on or off, such as `off`.
- Default: `on`.

### R2_ACCOUNT_ID

Keeps files in a Cloudflare R2 bucket instead of FILES_FOLDER. Set all four R2 settings or none.

- Value: your Cloudflare account id, such as `your-account-id`.
- Default: `off`.

### R2_ACCESS_KEY_ID

The R2 access key id.

- Value: an R2 access key id, such as `your-access-key-id`.

### R2_SECRET_ACCESS_KEY

The R2 secret access key.

- Value: an R2 secret access key, such as `your-secret-access-key`.

### R2_BUCKET

The R2 bucket name.

- Value: an R2 bucket name, such as `airdesign-files`.

### ACCOUNT_DECKS

How many decks one account may keep, trashed decks included. An account at the limit still opens, edits and deletes its decks; only a new deck is refused.

- Value: a whole number, or off, such as `5000`.
- Default: `off` on your own server, `5000` at the hosted service.

### ACCOUNT_STORAGE_GB

How much one account's decks may store, in gigabytes: their pictures and every edit saved from now on, counted on the deck's owner. An account past it still opens its decks, deletes them and undoes an agent's run; new pictures, decks and edits are refused until decks are deleted.

- Value: a whole number of gigabytes, or off, such as `20`.
- Default: `off` on your own server, `20` at the hosted service.

## Aira

### AIRA_ANTHROPIC_KEY

Turns on Aira, the agent inside the app, with your own Anthropic key. Without it Aira says it is off and everything else works.

- Value: an Anthropic API key, such as `sk-ant-your-key`.
- Default: Aira is off.

### AIRA_USER_SECRET

A secret that turns each account into an id, sent instead of the address to the services this server reaches: Anthropic once Aira has a key, and PostHog and Intercom only when their keys are set.

- Value: 32 or more random characters, such as the output of openssl rand -hex 32.
- Default: in the container, one made on first start and kept beside FILES_FOLDER.

### AIRA_MODEL

The Claude model Aira uses.

- Value: a Claude model id, such as `claude-opus-5-5`.
- Default: `claude-sonnet-5-6`.

### AIRA_DRAWING_MODEL

The Claude model Aira moves to for the rest of a request once it starts an illustration. Off draws with AIRA_MODEL. When this model cannot answer, Aira goes on with AIRA_MODEL.

- Value: a Claude model id, or off, such as `claude-opus-5-6`.
- Default: `off` on your own server, `claude-opus-5-6` at the hosted service.

### ANTHROPIC_BASE_URL

Sends Aira's model calls to this address instead of Anthropic's. The Anthropic SDK reads it. The server there must pass on the anthropic-beta header.

- Value: an https address, such as `https://llm-proxy.example.com`.
- Default: `https://api.anthropic.com`.

### AIRA_WEEKLY_ALLOWANCE

Caps what each account spends on Aira's model each week, in US dollars. Aira's weekly usage resets each Monday at 00:00 UTC.

- Value: an amount of US dollars, or off, such as `off`.
- Default: `off` on your own server, `4` at the hosted service.

### AIRA_WEEKLY_CEILING

Caps what every account together spends on Aira's model each week, in US dollars, reset every Monday, so many accounts cannot add up to an unbounded bill. Accounts younger than a week share a quarter of it, so new accounts cannot use up the rest.

- Value: an amount of US dollars, or off, such as `off`.
- Default: `off` on your own server, `200` at the hosted service.

### AIRA_COUNTRY_CHECK

on keeps Aira from visitors in countries Anthropic does not serve, read from the visitor-country header a front server sends with FORWARD_SECRET. A visitor whose country is not known, as every visitor is without FORWARD_SECRET, then cannot use Aira.

- Value: on or off, such as `off`.
- Default: `off` on your own server, `on` at the hosted service.

### AIRA

Turns Aira off while keeping its key.

- Value: on or off, such as `off`.
- Default: on when AIRA_ANTHROPIC_KEY is set.

## Services

### POSTHOG_KEY

Sends product events, and once a minute the server's thread timings, to PostHog.

- Value: a PostHog project key, such as `phc_your_key`.
- Default: `off`.

### POSTHOG_HOST

The PostHog address events go to.

- Value: an https address, such as `https://us.i.posthog.com`.
- Default: `https://us.i.posthog.com`.

### INTERNAL_EMAILS

Accounts whose events PostHog marks as your team's, separated by commas.

- Value: mail addresses separated by commas, such as `you@example.com`.
- Default: `none`.

### EARLY_ACCOUNTS

Accounts that get what is not open to everyone yet, separated by commas.

- Value: mail addresses separated by commas, such as `you@example.com`.
- Default: `none`.

### SENTRY_DSN

Reports server errors, request counts and sampled request timings to Sentry.

- Value: a Sentry DSN, such as `https://key@o0.ingest.sentry.io/0`.
- Default: `off`.

### RAILWAY_ENVIRONMENT_NAME

The environment name errors are filed under in Sentry.

- Value: an environment name, such as `production`.
- Default: `development`.
- Hosted service only: studio.airdesign.app uses it. Leave it unset on your own server.

### RAILWAY_GIT_COMMIT_SHA

The commit /health and Sentry report.

- Value: a commit hash, such as `4acc95d3ec`.
- Default: `none`.
- Hosted service only: studio.airdesign.app uses it. Leave it unset on your own server.

### LINEAR_API_KEY

Files feedback in Linear. Set all five Linear settings or none.

- Value: a Linear API key, such as `lin_api_your_key`.
- Default: feedback stays in the database.

### LINEAR_TEAM_ID

The Linear team feedback goes to.

- Value: a Linear team id, such as `your-team-id`.

### LINEAR_TRIAGE_STATE_ID

The Linear state new feedback starts in.

- Value: a Linear state id, such as `your-state-id`.

### LINEAR_FEEDBACK_LABEL_ID

The Linear label for feedback from people.

- Value: a Linear label id, such as `your-label-id`.

### LINEAR_AGENT_LABEL_ID

The Linear label for feedback from agents.

- Value: a Linear label id, such as `your-label-id`.

### LOGO_LOOKUPS_PER_HOUR

How many brands each account may look up in an hour that no earlier lookup found, since each one can call logo.dev and store a logo for everyone. A brand already found does not count. With nothing set it is 120. Set off for no limit.

- Value: a whole number, or off, such as `120`.
- Default: `120`.

### LOGO_DEV_SECRET_KEY

Adds Logo.dev to brand logo search. Without it, search uses the bundled logos and each brand's own site.

- Value: a Logo.dev secret key, such as `sk_your_key`.
- Default: `off`.

### PEXELS_API_KEY

Lets agents search Pexels for free stock photos, each with its photographer's credit. Without it, photo search still finds real-world photos, museum art, NASA pictures and textures.

- Value: a Pexels API key, such as `your-pexels-key`.
- Default: `off`.

### PHOTO_URL

The address of the photo service that cuts a subject out of a photo and erases things from it. It needs PHOTO_SECRET too. Without it, those two edits say they are not available and every other photo edit works.

- Value: an address starting with http:// or https://, such as `http://localhost:3100`.
- Default: `off`.

### PHOTO_SECRET

The secret the photo service asks for, the same one it was started with.

- Value: the photo service's secret, such as `your-photo-secret`.
- Default: `off`.

### INTERCOM_MESSENGER_SECRET

Signs people into the Intercom support chat. It also needs AIRA_USER_SECRET and a web build with an Intercom app id.

- Value: an Intercom Messenger secret, such as `your-messenger-secret`.
- Default: `off`.

### ADMIN_EMAILS

Accounts that may open the admin pages at /admin, separated by commas. Anyone else, signed in or not, finds no page there.

- Value: mail addresses separated by commas, such as `you@example.com`.
- Default: no admin pages.

### SENTRY_READ_TOKEN

Shows unresolved Sentry issues on the admin pages. Set it with SENTRY_ORG and SENTRY_PROJECTS, or none of the three.

- Value: a Sentry auth token that can read issues, such as `sntrys_your_token`.
- Default: `off`.

### SENTRY_ORG

The Sentry organization the admin pages read issues from.

- Value: a Sentry organization slug, such as `your-org`.

### SENTRY_PROJECTS

The Sentry projects the admin pages read issues from, separated by commas.

- Value: Sentry project slugs separated by commas, such as `api,web`.

### POSTHOG_READ_KEY

Shows site visits, exports, agent tool calls and session replays from PostHog on the admin pages. Set it with POSTHOG_PROJECT_ID, or neither. It asks the PostHog address in POSTHOG_HOST.

- Value: a PostHog personal API key that can read queries and recordings, such as `phx_your_key`.
- Default: `off`.

### POSTHOG_PROJECT_ID

The PostHog project the admin pages read.

- Value: a PostHog project id, such as `12345`.

### GITHUB_REPO

Shows the last deploy and the last checks on main on the admin pages.

- Value: a GitHub repository as owner/name, such as `your-org/airdesign`.
- Default: `off`.

### GITHUB_READ_TOKEN

Reads GITHUB_REPO when it is private, or past GitHub's limit for unsigned requests.

- Value: a GitHub token that can read actions and deployments, such as `github_pat_your_token`.
- Default: unsigned requests.

### INTERCOM_ACCESS_TOKEN

Shows open Intercom conversations on the admin pages.

- Value: an Intercom access token that can read conversations, such as `your-intercom-token`.
- Default: `off`.

### SMOKE_TOKEN

Lets a deploy check open a test session.

- Value: a long random value, such as the output of openssl rand -hex 32.
- Default: `off`.
- Hosted service only: studio.airdesign.app uses it. Leave it unset on your own server.

## Development

### NODE_ENV

Set to development to allow the font layout comparison below.

- Value: development or production, such as `development`.
- Default: `production`.

### AIRDESIGN_COMPARE_FONT_LAYOUT

Logs how served fonts measure against the bundled layout, in development only.

- Value: 1 or 0, such as `1`.
- Default: `0`.

## Source

Generated from `apps/api/src/platform/settings-table.ts` and `compose.yaml` by `pnpm regen --only site-docs`.
