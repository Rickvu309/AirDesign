import { spawn } from "node:child_process"

const graceMs = 20_000

const signal = (child, name) => {
  if (child.pid === undefined) return
  try {
    process.kill(-child.pid, name)
  } catch (error) {
    if (error.code !== "ESRCH") throw error
  }
}

export function processGroup(repo, { grace = graceMs } = {}) {
  const running = new Set()
  let stopped
  const exec = ([command, args], { cwd = repo, keep = false } = {}) =>
    new Promise((resolve) => {
      if (stopped !== undefined && !keep) {
        resolve({ status: 1, output: `${stopped}\n` })
        return
      }
      const child = spawn(command, args, {
        cwd,
        detached: true,
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, FORCE_COLOR: "0" },
      })
      const entry = { child, keep }
      running.add(entry)
      let output = ""
      const take = (chunk) => {
        output += chunk
      }
      child.stdout.on("data", take)
      child.stderr.on("data", take)
      const done = (status) => {
        running.delete(entry)
        clearTimeout(entry.timer)
        if (stopped !== undefined && !keep) signal(child, "SIGKILL")
        resolve({ status, output })
      }
      child.on("error", (error) => {
        take(`${error.message}\n`)
        done(127)
      })
      child.on("close", (status) => done(status ?? 1))
    })
  const stop = (why) => {
    stopped ??= why
    for (const entry of running) {
      if (entry.keep || entry.timer !== undefined) continue
      signal(entry.child, "SIGTERM")
      entry.timer = setTimeout(() => signal(entry.child, "SIGKILL"), grace)
    }
  }
  return { exec, stop, stopped: () => stopped }
}

export async function withinTimeout(group, seconds, work) {
  let timer
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve(undefined), seconds * 1000)
  })
  const done = await Promise.race([work, late])
  clearTimeout(timer)
  if (done === undefined) group.stop(`timed out after ${String(seconds)} s`)
  const settled = await work
  const why = group.stopped()
  return why === undefined ? settled : { status: "NOT RUN", evidence: why }
}
