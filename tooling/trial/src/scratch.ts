import { chmodSync, lstatSync, mkdtempSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { alive, onExit } from "./exec.ts"

const prefix = "trial-home-"

const opened = (dir: string) => {
  try {
    chmodSync(dir, 0o700)
  } catch {}
  for (const entry of readdirSync(dir, { withFileTypes: true }))
    if (entry.isDirectory()) opened(path.join(dir, entry.name))
}

export const removeTree = (dir: string): void => {
  try {
    rmSync(dir, { recursive: true, force: true })
  } catch {
    try {
      opened(dir)
    } catch {}
    rmSync(dir, { recursive: true, force: true })
  }
}

export type Scratch = { readonly dir: string; readonly release: () => void }

export const privateFolder = (): Scratch => {
  const dir = mkdtempSync(path.join(tmpdir(), `${prefix}${process.pid}-`))
  chmodSync(dir, 0o700)
  const remove = () => removeTree(dir)
  const forget = onExit(remove)
  return {
    dir,
    release: () => {
      remove()
      forget()
    },
  }
}

export const removeLeftFolders = (): string[] => {
  const base = tmpdir()
  const uid = process.getuid?.()
  return readdirSync(base).flatMap((name) => {
    const owner = new RegExp(`^${prefix}(\\d+)-`).exec(name)?.[1]
    if (owner === undefined || alive(Number(owner))) return []
    const dir = path.join(base, name)
    try {
      const stat = lstatSync(dir)
      if (!stat.isDirectory() || (uid !== undefined && stat.uid !== uid)) return []
      removeTree(dir)
      return [dir]
    } catch {
      return []
    }
  })
}
