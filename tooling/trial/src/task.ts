import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

export class SetupError extends Error {}

export type Check = { readonly name: string; readonly run: string }

export type Arm = { readonly name: string; readonly setup?: string; readonly env: Readonly<Record<string, string>> }

export type Permissions = "check" | "skip"

export type AgentSpec = {
  readonly runner: string
  readonly bin?: string
  readonly model?: string
  readonly args: readonly string[]
  readonly minutes: number
  readonly tools?: readonly string[]
  readonly permissions: Permissions
  readonly pass: readonly string[]
}

export const primaries = [
  "passed",
  "turns",
  "requests",
  "toolCalls",
  "toolErrors",
  "denials",
  "tokensIn",
  "tokensOut",
  "seconds",
  "costUsd",
  "score",
] as const

export type Primary = (typeof primaries)[number]

export type Task = {
  readonly name: string
  readonly file: string
  readonly dir: string
  readonly prompt: string
  readonly setup?: string
  readonly checks: readonly Check[]
  readonly judge?: string
  readonly pictureQuestion?: string
  readonly teardown?: string
  readonly primary?: Primary
  readonly stepMinutes: number
  readonly agent: AgentSpec
  readonly arms: Readonly<Record<string, Arm>>
  readonly briefs?: Readonly<Record<string, string>>
}

type Raw = Record<string, unknown>

const isRecord = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value)

const text = (value: unknown, where: string, required: boolean): string | undefined => {
  if (value === undefined && !required) return undefined
  if (typeof value !== "string" || value.trim() === "") throw new SetupError(`${where} must be a non-empty string`)
  return value
}

const optional = <K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } =>
  (value === undefined ? {} : { [key]: value }) as { [P in K]?: V }

const strings = (value: unknown, where: string): Record<string, string> => {
  if (value === undefined) return {}
  if (!isRecord(value) || Object.values(value).some((each) => typeof each !== "string"))
    throw new SetupError(`${where} must map names to strings`)
  return value as Record<string, string>
}

const parseChecks = (value: unknown): Check[] => {
  if (!Array.isArray(value) || value.length === 0)
    throw new SetupError(`"checks" must list at least one { "name", "run" }`)
  return value.map((each, at) => {
    if (!isRecord(each)) throw new SetupError(`checks[${at}] must be { "name", "run" }`)
    return { name: text(each["name"], `checks[${at}].name`, true)!, run: text(each["run"], `checks[${at}].run`, true)! }
  })
}

const list = (value: unknown, where: string): string[] | undefined => {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || value.some((each) => typeof each !== "string" || each.trim() === ""))
    throw new SetupError(`${where} must be a list of non-empty strings`)
  return value as string[]
}

const minutesOf = (value: unknown, where: string, fallback: number): number => {
  const minutes = value ?? fallback
  if (typeof minutes !== "number" || !(minutes > 0)) throw new SetupError(`${where} must be a positive number`)
  return minutes
}

const ownedFlags =
  /^--(settings|setting-sources|permission-[a-z-]+|permission-mode|dangerously-[a-z-]+|allow-dangerously-[a-z-]+|tools|allowed-?tools|disallowed-?tools|mcp-config|strict-mcp-config|add-dir|agents?|plugin-dir|ide|chrome|sandbox[a-z-]*)(=|$)/i

const parseAgent = (value: unknown): AgentSpec => {
  const raw = value === undefined ? {} : value
  if (!isRecord(raw)) throw new SetupError(`"agent" must be an object`)
  const args = list(raw["args"], "agent.args") ?? []
  const permissions = raw["permissions"] ?? "check"
  if (permissions !== "check" && permissions !== "skip")
    throw new SetupError(`agent.permissions must be "check" (the default) or "skip"`)
  const owned = args.filter((each) => ownedFlags.test(each)).map((each) => each.replace(/=.*$/s, ""))
  if (owned.length > 0)
    throw new SetupError(
      `agent.args holds ${[...new Set(owned)].join(", ")}, which set permissions, tools or settings outside the task file's own fields; list tools in agent.tools and skip permission checks only with "permissions": "skip" in "agent"`,
    )
  const tools = list(raw["tools"], "agent.tools")
  if (tools === undefined && permissions === "check")
    throw new SetupError(
      `agent.tools must list the tools the agent may use, such as ["Read", "Edit", "Bash(npm test)"]; [] allows none`,
    )
  const pass = list(raw["pass"], "agent.pass") ?? []
  const bad = pass.find((name) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name))
  if (bad !== undefined) throw new SetupError(`agent.pass names "${bad}", which is not an environment variable name`)
  return {
    runner: text(raw["runner"], "agent.runner", false) ?? "claude",
    ...optional("bin", text(raw["bin"], "agent.bin", false)),
    ...optional("model", text(raw["model"], "agent.model", false)),
    args,
    minutes: minutesOf(raw["minutes"], "agent.minutes", 20),
    ...optional("tools", tools),
    permissions,
    pass,
  }
}

const parsePrimary = (value: unknown): Primary | undefined => {
  if (value === undefined) return undefined
  if (typeof value !== "string" || !(primaries as readonly string[]).includes(value))
    throw new SetupError(`"primary" must be one of ${primaries.join(", ")}`)
  return value as Primary
}

const parseArms = (value: unknown): Record<string, Arm> => {
  if (!isRecord(value) || Object.keys(value).length === 0)
    throw new SetupError(`"arms" must name at least one arm, such as { "base": {}, "new": { "setup": "..." } }`)
  return Object.fromEntries(
    Object.entries(value).map(([name, arm]) => {
      if (!/^[a-z0-9][a-z0-9_-]*$/i.test(name))
        throw new SetupError(`arm name "${name}" may hold only letters, digits, - and _`)
      if (!isRecord(arm)) throw new SetupError(`arms.${name} must be { "setup"?, "env"? }`)
      return [
        name,
        {
          name,
          ...optional("setup", text(arm["setup"], `arms.${name}.setup`, false)),
          env: strings(arm["env"], `arms.${name}.env`),
        },
      ]
    }),
  )
}

export const briefMark = "{brief}"

const readBriefs = (value: unknown, dir: string, prompt: string): Record<string, string> | undefined => {
  const folder = text(value, "briefs", false)
  if (folder === undefined) return undefined
  if (!prompt.includes(briefMark))
    throw new SetupError(`a task with "briefs" needs ${briefMark} in its prompt, where each brief's text goes`)
  const at = path.resolve(dir, folder)
  let names: string[]
  try {
    names = readdirSync(at).filter((name) => name.endsWith(".md"))
  } catch {
    throw new SetupError(`"briefs" names ${at}, which is not a folder`)
  }
  if (names.length === 0) throw new SetupError(`"briefs" names ${at}, which holds no <brief>.md file`)
  return Object.fromEntries(
    names.toSorted().map((name) => {
      const brief = name.slice(0, -3)
      if (!/^[a-z0-9][a-z0-9-]*$/.test(brief))
        throw new SetupError(`brief "${name}" may hold only lowercase letters, digits and -`)
      return [brief, readFileSync(path.join(at, name), "utf8").trim()]
    }),
  )
}

export const promptFor = (task: Task, brief: string | undefined): string => {
  if (brief === undefined) return task.prompt
  const words = task.briefs?.[brief]
  if (words === undefined) throw new SetupError(`no brief "${brief}" in ${task.file}`)
  return task.prompt.replace(briefMark, words)
}

export const parseTask = (source: string, file: string): Task => {
  let raw: unknown
  try {
    raw = JSON.parse(source)
  } catch (error) {
    throw new SetupError(`${file} is not JSON: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (!isRecord(raw)) throw new SetupError(`${file} must hold one JSON object`)
  const prompt = text(raw["prompt"], "prompt", true)!
  return {
    name: text(raw["name"], "name", false) ?? path.basename(file).replace(/\.(task\.)?json$/, ""),
    file,
    dir: path.dirname(file),
    prompt,
    ...optional("setup", text(raw["setup"], "setup", false)),
    checks: parseChecks(raw["checks"]),
    ...optional("judge", text(raw["judge"], "judge", false)),
    ...optional("pictureQuestion", text(raw["pictureQuestion"], "pictureQuestion", false)),
    ...optional("teardown", text(raw["teardown"], "teardown", false)),
    ...optional("primary", parsePrimary(raw["primary"])),
    stepMinutes: minutesOf(raw["stepMinutes"], "stepMinutes", 10),
    agent: parseAgent(raw["agent"]),
    arms: parseArms(raw["arms"]),
    ...optional("briefs", readBriefs(raw["briefs"], path.dirname(file), prompt)),
  }
}

export const loadTask = (file: string): Task => {
  const full = path.resolve(file)
  let source: string
  try {
    source = readFileSync(full, "utf8")
  } catch {
    throw new SetupError(`no task file at ${full}`)
  }
  return parseTask(source, full)
}

export const withModel = (task: Task, model: string | undefined): Task =>
  model === undefined ? task : { ...task, agent: { ...task.agent, model } }

export const pickArms = (task: Task, names: readonly string[]): Arm[] =>
  names.map((name) => {
    const arm = task.arms[name]
    if (arm === undefined)
      throw new SetupError(`no arm "${name}" in ${task.file}; it has ${Object.keys(task.arms).join(", ")}`)
    return arm
  })
