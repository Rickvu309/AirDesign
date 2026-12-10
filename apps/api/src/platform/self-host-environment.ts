import { randomBytes } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

import type { SettingName } from "./settings-table.js"

type Environment = Readonly<Record<string, string | undefined>>

const roleSettings = {
  MIGRATOR_DATABASE_URL: "migrator",
  SESSION_DATABASE_URL: "session",
  DECK_DATABASE_URL: "deck",
  LISTEN_DATABASE_URL: "listen",
} as const satisfies Partial<Record<SettingName, string>>

const secretLength = 64

function given(env: Environment, name: SettingName): string | undefined {
  const text = env[name]
  return text === undefined || text.length === 0 ? undefined : text
}

function postgresUrl(text: string | undefined): URL | undefined {
  try {
    const url = new URL(text ?? "")
    return ["postgres:", "postgresql:"].includes(url.protocol) ? url : undefined
  } catch {
    return undefined
  }
}

function keptSecret(file: string, random: (bytes: number) => string): string {
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
  try {
    writeFileSync(file, random(secretLength / 2), { mode: 0o600, flag: "wx" })
  } catch (error) {
    if ((error as { code?: string }).code !== "EEXIST") throw error
  }
  const kept = readFileSync(file, "utf8").trim()
  if (kept.length < secretLength)
    throw new Error(`${file} holds a secret shorter than ${String(secretLength)} characters`)
  return kept
}

export type SelfHostOptions = { readonly random?: (bytes: number) => string }

export function selfHostEnvironment(env: Environment, options: SelfHostOptions = {}): Environment {
  const random = options.random ?? ((bytes: number) => randomBytes(bytes).toString("hex"))
  const admin = postgresUrl(given(env, "ADMIN_DATABASE_URL"))
  const roles: Record<string, string> = {}
  if (admin !== undefined)
    for (const [name, role] of Object.entries(roleSettings)) {
      const url = new URL(admin.href)
      url.username = role
      url.password = random(24)
      roles[name] = url.href
    }
  const filesFolder = given(env, "FILES_FOLDER") ?? "data/files"
  const secretFile = path.join(path.dirname(path.resolve(filesFolder)), "aira-user-secret")
  return {
    ...env,
    ...roles,
    FILES_FOLDER: filesFolder,
    AIRA_USER_SECRET: given(env, "AIRA_USER_SECRET") ?? keptSecret(secretFile, random),
  }
}
