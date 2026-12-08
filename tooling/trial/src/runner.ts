import { randomBytes } from "node:crypto"
import { existsSync, lstatSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import path from "node:path"
import type { Task } from "./task.ts"
import { readClaudeTranscript, type Reading } from "./transcript.ts"

type Env = Readonly<Record<string, string>>

export type Launch = { readonly file: string; readonly args: readonly string[]; readonly env: Env }

export type Place = {
  readonly workspace: string
  readonly state: string
  readonly home: string
  readonly tmp: string
  readonly parent: Env
  readonly given: Env
}

export type Runner = {
  readonly leaks: (workspace: string) => string | undefined
  readonly launch: (task: Task, place: Place) => Launch
  readonly read: (transcript: string) => Reading
  readonly finish: (place: Place, writeBack: boolean) => string | undefined
}

export const passedThrough = [
  "PATH",
  "LANG",
  "LANGUAGE",
  "LC_ALL",
  "LC_CTYPE",
  "LC_MESSAGES",
  "LC_NUMERIC",
  "LC_TIME",
  "TERM",
  "TZ",
  "USER",
  "LOGNAME",
  "SHELL",
]

export const agentEnv = (task: Task, { home, tmp, parent, given }: Place): Record<string, string> => ({
  ...Object.fromEntries(
    [...passedThrough, ...task.agent.pass].flatMap((name) =>
      parent[name] === undefined ? [] : [[name, parent[name]]],
    ),
  ),
  HOME: home,
  TMPDIR: tmp,
  ...given,
})

const instructionFiles = [
  "CLAUDE.md",
  "CLAUDE.local.md",
  ...["CLAUDE.md", "rules", "skills"].map((name) => path.join(".claude", name)),
]

const chain = (from: string): string[] => {
  const found: string[] = []
  for (let at = path.dirname(path.resolve(from)); ; at = path.dirname(at)) {
    found.push(at)
    if (path.dirname(at) === at) return found
  }
}

export const physical = (from: string): string => {
  const missing: string[] = []
  let at = path.resolve(from)
  while (!existsSync(at)) {
    missing.unshift(path.basename(at))
    at = path.dirname(at)
  }
  return path.join(realpathSync(at), ...missing)
}

const ancestors = (from: string): string[] => [...new Set([...chain(from), ...chain(physical(from))])]

const loginFile = ".credentials.json"

const copied = new Map<string, { readonly source: string; readonly snapshot: string }>()

type Json = Record<string, unknown>

const isRecord = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value)

const parsed = (text: string): Json | undefined => {
  try {
    const value: unknown = JSON.parse(text)
    return isRecord(value) ? value : undefined
  } catch {
    return undefined
  }
}

const refreshed = new Set(["accessToken", "refreshToken", "expiresAt"])

const filled = (value: unknown) => typeof value === "string" && value !== ""

const changedKeys = (was: Json, now: Json, skip: ReadonlySet<string>) =>
  [...new Set([...Object.keys(was), ...Object.keys(now)])].filter(
    (key) => !skip.has(key) && JSON.stringify(was[key]) !== JSON.stringify(now[key]),
  )

export const refusal = (before: string, after: string): string | undefined => {
  const was = parsed(before)
  const now = parsed(after)
  if (was === undefined || now === undefined) return "it is not a JSON object"
  const wasLogin = was["claudeAiOauth"]
  const nowLogin = now["claudeAiOauth"]
  if (!isRecord(wasLogin) || !isRecord(nowLogin)) return "it holds no claudeAiOauth login"
  if (!filled(nowLogin["accessToken"])) return "it holds no access token"
  if (!filled(nowLogin["refreshToken"])) return "it holds no refresh token"
  if (!(Number(nowLogin["expiresAt"]) > Number(wasLogin["expiresAt"]))) return "its expiry is not later"
  const changed = [
    ...changedKeys(was, now, new Set(["claudeAiOauth"])),
    ...changedKeys(wasLogin, nowLogin, refreshed).map((key) => `claudeAiOauth.${key}`),
  ]
  return changed.length === 0 ? undefined : `it changed ${changed.join(", ")}`
}

const copyLogin = (parent: Env, state: string) => {
  const source = path.join(parent["CLAUDE_CONFIG_DIR"] ?? path.join(homedir(), ".claude"), loginFile)
  if (!existsSync(source)) return
  const snapshot = readFileSync(source, "utf8")
  writeFileSync(path.join(state, loginFile), snapshot, { mode: 0o600, flag: "wx" })
  copied.set(state, { source, snapshot })
}

const regular = (file: string) => {
  try {
    return lstatSync(file).isFile()
  } catch {
    return false
  }
}

const declined = (source: string, why: string) =>
  `trial: did not write the agent's changed login back to ${source} (${why}); if claude then asks you to log in, run claude and /login`

const returnLogin = (state: string, writeBack: boolean): string | undefined => {
  const login = copied.get(state)
  const copy = path.join(state, loginFile)
  copied.delete(state)
  if (login === undefined) return undefined
  const after = regular(copy) ? readFileSync(copy, "utf8") : undefined
  rmSync(copy, { force: true })
  if (after === login.snapshot) return undefined
  if (after === undefined) return declined(login.source, "the agent removed or replaced its copy")
  if (!writeBack) return declined(login.source, "the run was void")
  const now = existsSync(login.source) ? readFileSync(login.source, "utf8") : undefined
  if (now !== login.snapshot) return declined(login.source, "it changed while the run went on")
  const why = refusal(login.snapshot, after)
  if (why !== undefined) return declined(login.source, why)
  const target = realpathSync(login.source)
  const fresh = `${target}.trial-${process.pid}-${randomBytes(6).toString("hex")}`
  try {
    writeFileSync(fresh, after, { mode: 0o600, flag: "wx" })
  } catch (error) {
    return declined(
      login.source,
      `could not create ${fresh}: ${(error as NodeJS.ErrnoException).code ?? String(error)}`,
    )
  }
  try {
    renameSync(fresh, target)
  } catch (error) {
    rmSync(fresh, { force: true })
    return declined(login.source, `could not replace it: ${(error as NodeJS.ErrnoException).code ?? String(error)}`)
  }
  return undefined
}

const builtIn = (tool: string) => !tool.startsWith("mcp__")

const toolArgs = (tools: readonly string[] | undefined): string[] =>
  tools === undefined
    ? []
    : [
        "--tools",
        [...new Set(tools.filter(builtIn).map((tool) => tool.replace(/\(.*$/s, "")))].join(","),
        ...(tools.length === 0 ? [] : ["--allowedTools", ...tools]),
      ]

const claude: Runner = {
  leaks: (workspace) => {
    const home = homedir()
    for (const dir of ancestors(workspace))
      for (const name of instructionFiles) {
        if (dir === home && name.startsWith(".claude/")) continue
        const file = path.join(dir, name)
        if (existsSync(file)) return file
      }
    return undefined
  },
  launch: (task, place) => {
    writeFileSync(path.join(place.state, ".claude.json"), '{"hasCompletedOnboarding":true}\n')
    copyLogin(place.parent, place.state)
    return {
      file: task.agent.bin ?? "claude",
      args: [
        "-p",
        task.prompt,
        "--output-format",
        "stream-json",
        "--verbose",
        "--no-session-persistence",
        "--setting-sources",
        "local",
        "--add-dir",
        ".",
        "--strict-mcp-config",
        ...(existsSync(path.join(place.workspace, ".mcp.json")) ? ["--mcp-config", ".mcp.json"] : []),
        ...(task.agent.permissions === "skip" ? ["--dangerously-skip-permissions"] : ["--permission-mode", "dontAsk"]),
        ...toolArgs(task.agent.tools),
        ...(task.agent.model === undefined ? [] : ["--model", task.agent.model]),
        ...task.agent.args,
      ],
      env: {
        ...agentEnv(task, place),
        CLAUDE_CONFIG_DIR: place.state,
        CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD: "1",
        ENABLE_CLAUDEAI_MCP_SERVERS: "false",
      },
    }
  },
  read: readClaudeTranscript,
  finish: (place, writeBack) => returnLogin(place.state, writeBack),
}

export const runners: Readonly<Record<string, Runner>> = { claude }
