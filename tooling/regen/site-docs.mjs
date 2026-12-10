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
  "packages/taste/files/**/SKILL.md",
  "apps/api/src/**/*.ts",
  factsScript,
  "tooling/regen/site-docs.mjs",
]

const sessionRefusal = { status: 401, refusal: "session" }

export async function needsSession(route) {
  const sent = { status: undefined, body: "" }
  const headers = {}
  const res = {
    statusCode: 200,
    headersSent: false,
    setHeader: (name, value) => {
      headers[name.toLowerCase()] = value
    },
    getHeader: (name) => headers[name.toLowerCase()],
    writeHead(status) {
      sent.status = status
      return this
    },
    write(chunk) {
      sent.body += String(chunk)
    },
    end(chunk) {
      if (chunk !== undefined) sent.body += String(chunk)
      sent.status ??= this.statusCode
    },
    on() {},
    once() {},
  }
  const req = {
    method: route.method === "any" ? "POST" : route.method,
    url: route.path,
    headers: { host: "localhost" },
    socket: { remoteAddress: "127.0.0.1" },
    on() {},
    once() {},
  }
  const visit = {
    options: {},
    req,
    res,
    body: async () => ({ raw: {}, bytes: Buffer.alloc(0) }),
    query: new URLSearchParams(),
    name: route.path,
    now: 0,
    mint: () => "probe",
  }
  try {
    await route.serve(visit)
  } catch {
    return false
  }
  if (sent.status !== sessionRefusal.status) return false
  try {
    return JSON.parse(sent.body).refusal === sessionRefusal.refusal
  } catch {
    return false
  }
}

export async function factsOf({ routes, tools, inputSchemaOf, guides, settings }) {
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
    guides: guides.filter((guide) => guide.listed).map(({ name, description }) => ({ name, description })),
    routes: await Promise.all(
      routes.map(async (route) => ({ method: route.method, path: route.path, session: await needsSession(route) })),
    ),
    settings: settings.map(({ name, group, what, shape, example, fallback, ownServer }) => ({
      name,
      group,
      what,
      shape,
      example,
      ...(fallback === undefined ? {} : { fallback }),
      ...(ownServer === undefined ? {} : { ownServer }),
    })),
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
const yesNo = (value) => (value ? "yes" : "no")
const table = (head, rows) => [
  `| ${head.join(" | ")} |`,
  `| ${head.map(() => "---").join(" | ")} |`,
  ...rows.map((row) => `| ${row.map(cell).join(" | ")} |`),
]
const page = (lines) => `${lines.join("\n").replace(/\n{3,}/g, "\n\n")}\n`
const source = (files) => [
  "",
  "## Source",
  "",
  `Generated from ${files.map((file) => `\`${file}\``).join(" and ")} by \`${regenCommand}\`.`,
]

export function toolsPage({ tools, guides }) {
  return page([
    ...frontmatter({
      title: "AirDesign MCP tools",
      description: "Every tool the AirDesign MCP server lists, with what it does, its hints and its input.",
      order: 4,
    }),
    "# MCP tools",
    "",
    `Your agent sees these ${String(tools.length)} tools once it is connected.`,
    "",
    ...table(
      ["Tool", "Read only", "Destructive", "Idempotent", "Open world"],
      tools.map(({ name, annotations }) => [
        `\`${name}\``,
        yesNo(annotations.readOnlyHint),
        yesNo(annotations.destructiveHint),
        yesNo(annotations.idempotentHint),
        yesNo(annotations.openWorldHint),
      ]),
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
    ...source(["packages/catalog/src/catalog.ts", "packages/taste/files"]),
  ])
}

export function routesPage({ routes }) {
  return page([
    ...frontmatter({
      title: "AirDesign API routes",
      description: "Every HTTP route the AirDesign server answers, and which need a signed-in session.",
      order: 5,
    }),
    "# API routes",
    "",
    `The AirDesign server answers these ${String(routes.length)} routes. The editor calls them, and they change with it, so an agent works through the [MCP tools](/docs/tools/) instead.`,
    "",
    'A route that needs a session refuses a caller with no sign-in cookie with 401 and `"refusal": "session"`.',
    "",
    ...table(
      ["Method", "Path", "Needs a session"],
      routes.map(({ method, path: route, session }) => [
        method === "any" ? "any" : method,
        `\`${route}\``,
        yesNo(session),
      ]),
    ),
    ...source(["apps/api/src/server.ts"]),
  ])
}

const settingLines = ({ name, what, shape, example, fallback, ownServer }) => [
  "",
  `### ${name}`,
  "",
  prose(what),
  "",
  `- Value: ${prose(shape)}${example.startsWith("the output of ") ? `, such as ${example}` : `, such as \`${example}\``}.`,
  ...(fallback === undefined ? [] : [`- Default: ${valueOf(fallback)}.`]),
  ...(ownServer === undefined ? [] : [`- On your own server: \`${ownServer}\`.`]),
]

export function settingsPage({ settings }) {
  const groups = [...new Set(settings.map(({ group }) => group))]
  return page([
    ...frontmatter({
      title: "AirDesign self-host settings",
      description: "Every setting a self-hosted AirDesign reads: what it does, what to put there and its default.",
      order: 6,
    }),
    "# Self-host settings",
    "",
    `AirDesign reads these ${String(settings.length)} settings. With \`docker compose\`, put any of them in a file named \`.env\` beside \`compose.yaml\`.`,
    ...groups.flatMap((group) => [
      "",
      `## ${group}`,
      ...settings.filter((each) => each.group === group).flatMap(settingLines),
    ]),
    ...source(["apps/api/src/platform/settings-table.ts"]),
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
