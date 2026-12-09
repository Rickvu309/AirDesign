import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

export type Holder = { readonly pid: number; readonly start: string | undefined }

export const startOf = (pid: number): string | undefined => {
  try {
    const stat = readFileSync(`/proc/${String(pid)}/stat`, "utf8")
    return stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19]
  } catch {
    return undefined
  }
}

export const holderLine = (pid: number): string => `${String(pid)} ${startOf(pid) ?? ""}`.trim()

export const holderOf = (text: string): Holder => {
  const [pid, start] = text.trim().split(/\s+/u)
  return { pid: Number(pid), start: start === undefined || start === "" ? undefined : start }
}

export type StopWorld = {
  readonly startOf: (pid: number) => string | undefined
  readonly signal: (pid: number) => void
  readonly settle: () => Promise<void>
  readonly tries: number
}

export type Stopped = { readonly code: 0 | 1 | 2; readonly message: string }

export async function stopTrial(folder: string, world: StopWorld): Promise<Stopped> {
  const file = path.join(folder, "lock")
  if (!existsSync(file)) return { code: 1, message: `no trial is running in ${folder}: it holds no lock` }
  const { pid, start } = holderOf(readFileSync(file, "utf8"))
  if (!Number.isInteger(pid) || pid <= 0) return { code: 2, message: `${file} names no process` }
  if (start === undefined)
    return {
      code: 1,
      message: `the trial in ${folder} (pid ${String(pid)}) recorded no start time, so its pid cannot be told from a reused one; stop it with Ctrl-C where it runs`,
    }
  if (world.startOf(pid) !== start)
    return {
      code: 0,
      message: `the trial that took ${folder} (pid ${String(pid)}) has already ended; nothing was signalled`,
    }
  world.signal(pid)
  for (let at = 0; at < world.tries; at += 1) {
    if (world.startOf(pid) !== start)
      return {
        code: 0,
        message: `stopped the trial in ${folder} (pid ${String(pid)}); it stopped every process its runs started`,
      }
    await world.settle()
  }
  return {
    code: 1,
    message: `the trial in ${folder} (pid ${String(pid)}) is still stopping its runs; run trial stop ${folder} again to see it end`,
  }
}
