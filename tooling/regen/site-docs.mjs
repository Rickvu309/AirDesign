import fs from "node:fs"
import path from "node:path"
import { RegenError } from "./engine.mjs"

export const docsFolder = "apps/site/src/docs"
export const factsScript = "tooling/regen/site-docs-facts.mjs"
export const regenCommand = "pnpm regen --only site-docs"
export const referenceFiles = {
  tools: `${docsFolder}/tools.md`,
  routes: `${docsFolder}/routes.md`,
  settings: `${docsFolder}/settings.md`,
}
export const docsWrites = Object.values(referenceFiles)
export const docsInputs = [
  "packages/catalog/src/**/*.ts",
  "packages/agent/src/**/*.ts",
  "packages/mcp/src/**/*.ts",
  "packages/taste/files/**/SKILL.md",
  "apps/api/src/**/*.ts",
  "compose.yaml",
  factsScript,
  "tooling/regen/site-docs.mjs",
]

const probeOptions = {
  publicOrigin: "http://localhost",
  siteOrigin: "http://localhost",
  resource: "http://localhost/mcp",
  countClient: () => () => undefined,
  track: () => undefined,
}

export const signInOf = (status, path) => {
  if (status === 401) return "yes"
  if (status === 403 || status === 404) return "link or token"
  if (status !== undefined && status < 500 && status !== 405) return "no"
  throw new Error(
    `${path} answered ${String(status)} to a call with no sign-in, which names no rule: teach signInOf in tooling/regen/site-docs.mjs what it means`,
  )
}

const callers = {
  "own-page": { words: "our page", signIn: ["yes", "no"] },
  admin: { words: "admin", signIn: ["link or token"], shown: "admin session" },
  agent: { words: "agent", signIn: ["yes"] },
  "oauth-client": { words: "OAuth client", signIn: ["no"] },
  "link-or-token": { words: "link or token", signIn: ["link or token"] },
  anyone: { words: "anyone", signIn: ["no"] },
}

export const callerOf = (route, signIn) => {
  const declared = callers[route.caller]
  if (declared?.signIn.includes(signIn)) return declared.words
  throw new Error(
    `${route.path} declares caller ${String(route.caller)} but answers a call with no sign-in as sign-in ${signIn}: declare the caller it serves in apps/api/src/server.ts, as apps/api/src/route-caller.rule.md says`,
  )
}

export const shownSignIn = (route, signIn) => callers[route.caller]?.shown ?? signIn

export async function signInFor(route) {
  const sent = { status: undefined }
  const headers = {}
  const res = {
    statusCode: 200,
    headersSent: false,
    setHeader: (name, value) => {
      headers[name.toLowerCase()] = value
    },
    setHeaders: (pairs) => {
      for (const [name, value] of pairs) headers[name.toLowerCase()] = value
    },
    getHeader: (name) => headers[name.toLowerCase()],
    writeHead(status) {
      sent.status = status
      return this
    },
    write() {},
    end() {
      sent.status ??= this.statusCode
    },
    on() {},
    once() {},
  }
  const req = {
    method: route.method === "any" ? "GET" : route.method,
    url: route.path,
    headers: { host: "localhost" },
    socket: { remoteAddress: "127.0.0.1" },
    on() {},
    once() {},
  }
  const visit = {
    options: probeOptions,
    req,
    res,
    body: async () => ({ raw: {}, bytes: Buffer.alloc(0) }),
    query: new URLSearchParams(),
    name: route.path,
    now: 0,
    mint: () => "probe",
  }
  await route.serve(visit)
  return signInOf(sent.status, route.path)
}

export async function factsOf({ routes, tools, appTools, inputSchemaOf, guides, settings, composeSets }) {
  return {
    tools: tools.map((tool) => ({
      name: tool.name,
      title: tool.title,
      description: tool.description,
      annotations: {
        readOnlyHint: tool.readOnlyHint,
        destructiveHint: tool.destructiveHint,
        idempotentHint: tool.idempotentHint,
        openWorldHint: tool.openWorldHint,
      },
      inputSchema: inputSchemaOf(tool.op),
    })),
    appTools,
    guides: guides.filter((guide) => guide.listed).map(({ name, description }) => ({ name, description })),
    routes: await Promise.all(
      routes.map(async (route) => {
        const signIn = await signInFor(route)
        return {
          method: route.method,
          path: route.path,
          caller: callerOf(route, signIn),
          signIn: shownSignIn(route, signIn),
        }
      }),
    ),
    settings: settings.map(({ name, group, what, shape, example, fallback, ownServer, hostedOnly }) => ({
      name,
      group,
      what,
      shape,
      example,
      ...(fallback === undefined ? {} : { fallback }),
      ...(ownServer === undefined ? {} : { ownServer }),
      ...(hostedOnly === true ? { hostedOnly } : {}),
    })),
    composeSets,
  }
}

const frontmatter = ({ title, description, order }) => [
  "---",
  `title: ${JSON.stringify(title)}`,
  `description: ${JSON.stringify(description)}`,
  `order: ${String(order)}`,
  "---",
  "",
]

const prose = (text) => String(text).replaceAll("<", "\\<")
const valueOf = (text) => (/\s/.test(text) ? prose(text) : `\`${text}\``)
const cell = (text) => String(text).replaceAll("|", "\\|").replaceAll("\n", " ")
const hintNames = [
  ["readOnlyHint", "read only"],
  ["destructiveHint", "destructive"],
  ["idempotentHint", "idempotent"],
  ["openWorldHint", "open world"],
]
const hintsOf = (annotations) => {
  const held = hintNames.filter(([key]) => annotations[key]).map(([, words]) => words)
  return held.length === 0 ? "none" : held.join(", ")
}
const table = (head, rows) => [
  `| ${head.join(" | ")} |`,
  `| ${head.map(() => "---").join(" | ")} |`,
  ...rows.map((row) => `| ${row.map(cell).join(" | ")} |`),
]
const listed = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`)
const page = (lines) => `${lines.join("\n").replace(/\n{3,}/g, "\n\n")}\n`
const source = (files) => [
  "",
  "## Source",
  "",
  `Generated from ${listed(files.map((file) => `\`${file}\``))} by \`${regenCommand}\`.`,
]

export function toolsPage({ tools, appTools, guides }) {
  return page([
    ...frontmatter({
      title: "AirDesign MCP tools",
      description:
        "Every tool your agent gets from the AirDesign MCP server, with what it does, its hints and its input.",
      order: 4,
    }),
    "# MCP tools",
    "",
    `Your agent sees these ${String(tools.length)} tools once it is connected.`,
    "",
    `The server also lists ${listed(appTools.map((name) => `\`${name}\``))} for the deck view in your chat. They are marked for the app only, so your agent does not see them.`,
    "",
    ...table(
      ["Tool", "Hints"],
      tools.map(({ name, annotations }) => [`\`${name}\``, hintsOf(annotations)]),
    ),
    ...tools.flatMap(({ name, title, description, inputSchema }) => [
      "",
      `## ${name}`,
      "",
      `**${prose(title)}.** ${prose(description)}`,
      "",
      "Input:",
      "",
      "```json",
      JSON.stringify(inputSchema, null, 2),
      "```",
    ]),
    "",
    "## Guides",
    "",
    "`airdesign_read_skill` with no name lists these guides. Your agent reads one by its name.",
    "",
    ...table(
      ["Guide", "When to read it"],
      guides.map(({ name, description }) => [`\`${name}\``, prose(description)]),
    ),
    ...source(["packages/catalog/src/catalog.ts", "packages/mcp/src/deck-view.ts", "packages/taste/files"]),
  ])
}

export function routesPage({ routes }) {
  return page([
    ...frontmatter({
      title: "AirDesign API routes",
      description: "Every HTTP route the AirDesign server answers, and which need sign-in.",
      order: 5,
    }),
    "# API routes",
    "",
    `The AirDesign server answers these ${String(routes.length)} routes. The editor calls them, and they change with it, so an agent works through the [MCP tools](/docs/tools/) instead.`,
    "",
    "Caller: who the route says may call it. Our page is the editor or the site in a browser, agent is an agent over MCP or Aira, and OAuth client is an agent's sign-in software.",
    "",
    "Sign-in yes: the route answers 401 without the editor's session cookie or an agent's MCP sign-in. Link or token: it answers 403 or 404 without the share link, file address, upload link or operator token it was handed. Admin session: it answers 404, like an unknown address, unless the editor's session cookie belongs to an admin.",
    "",
    ...table(
      ["Method", "Caller", "Sign-in", "Path"],
      routes.map(({ method, path: route, caller, signIn }) => [method, caller, signIn, `\`${route}\``]),
    ),
    ...source(["apps/api/src/server.ts"]),
  ])
}

const settingLines = ({ name, what, shape, example, fallback, ownServer, hostedOnly }) => [
  "",
  `### ${name}`,
  "",
  prose(what),
  "",
  `- Value: ${prose(shape)}${example.startsWith("the output of ") ? `, such as ${example}` : `, such as \`${example}\``}.`,
  ...(fallback === undefined
    ? []
    : ownServer === undefined
      ? [`- Default: ${valueOf(fallback)}.`]
      : [`- Default: \`${ownServer}\` on your own server, \`${fallback}\` at the hosted service.`]),
  ...(hostedOnly === true
    ? ["- Hosted service only: studio.airdesign.app uses it. Leave it unset on your own server."]
    : []),
]

export function settingsPage({ settings, composeSets }) {
  const groups = [...new Set(settings.map(({ group }) => group))]
  const ownServerSettings = settings.filter((each) => each.ownServer !== undefined)
  return page([
    ...frontmatter({
      title: "AirDesign self-host settings",
      description: "Every setting a self-hosted AirDesign reads: what it does, what to put there and its default.",
      order: 6,
    }),
    "# Self-host settings",
    "",
    `AirDesign reads these ${String(settings.length)} settings. With \`docker compose\`, put them in a file named \`.env\` beside \`compose.yaml\`. Compose sets ${listed(composeSets.map((name) => `\`${name}\``))} itself, so \`.env\` cannot change them.`,
    "",
    `On your own server no allowance or plan limit of the hosted service applies until you set it: ${listed(ownServerSettings.map(({ name, ownServer }) => `\`${name}\` is \`${String(ownServer)}\``))}. The hosted service uses ${listed(ownServerSettings.map(({ name, fallback }) => `\`${name}=${String(fallback)}\``))}. The limits that keep one account from overloading your machine or your mail stay on.`,
    "",
    `A setting marked "Hosted service only" matters only to studio.airdesign.app: ${listed(settings.filter((each) => each.hostedOnly === true).map(({ name }) => `\`${name}\``))}.`,
    ...groups.flatMap((group) => [
      "",
      `## ${group}`,
      ...settings.filter((each) => each.group === group).flatMap(settingLines),
    ]),
    ...source(["apps/api/src/platform/settings-table.ts", "compose.yaml"]),
  ])
}

export const referencePages = (facts) =>
  new Map([
    [referenceFiles.tools, toolsPage(facts)],
    [referenceFiles.routes, routesPage(facts)],
    [referenceFiles.settings, settingsPage(facts)],
  ])

const gathered = (ctx) => {
  const result = ctx.run(["node", factsScript])
  if (result.status !== 0)
    throw new RegenError(
      `${factsScript} could not read the tools, routes and settings: ${result.stderr.trim().split("\n").slice(-3).join(" | ")}`,
    )
  return JSON.parse(result.stdout)
}

export const docsStale = (ctx) =>
  [...referencePages(gathered(ctx))].flatMap(([file, text]) => {
    const full = path.join(ctx.root, file)
    if (!fs.existsSync(full)) return [{ file, why: "is missing" }]
    return fs.readFileSync(full, "utf8") === text ? [] : [{ file, why: "differs from the code it is generated from" }]
  })

export const writeDocs = (ctx) => {
  for (const [file, text] of referencePages(gathered(ctx))) fs.writeFileSync(path.join(ctx.root, file), text)
}
