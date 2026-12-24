import { spawn } from "node:child_process"
import path from "node:path"
import { listenForInterrupt } from "./interruptions.mjs"

const slices = (names, jobs) =>
  Array.from({ length: jobs }, (_, job) => names.filter((_name, at) => at % jobs === job)).filter(
    (part) => part.length > 0,
  )

export async function inChildren(repo, names, jobs, { only, many }, onLine) {
  const tool = path.join(repo, ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs")
  const running = new Set()
  let stopped
  const stop = (why) => {
    stopped ??= why
    for (const child of running) child.kill("SIGTERM")
  }
  const unlisten = listenForInterrupt((signal) => stop({ signal }))
  const run = (part) =>
    new Promise((resolve) => {
      const asked = [
        ...["prove", "--child", "--block", part.join(",")],
        ...(only === undefined ? [] : ["--only", only]),
        ...(many ? ["--many"] : []),
      ]
      const child = spawn("nice", ["-n", "10", process.execPath, tool, ...asked], {
        cwd: repo,
        stdio: ["pipe", "pipe", "inherit"],
      })
      running.add(child)
      let held = ""
      child.stdout.setEncoding("utf8")
      child.stdout.on("data", (chunk) => {
        const words = `${held}${chunk}`.split("\n")
        held = words.pop()
        for (const word of words) if (word.startsWith("{")) onLine(JSON.parse(word))
      })
      const ended = (how) => {
        running.delete(child)
        if (how !== 0) stop({ broke: `a prove child ended with ${how}` })
        resolve()
      }
      child.on("error", (error) => ended(error.message))
      child.on("close", (code, signal) => ended(code ?? signal))
    })
  await Promise.all(slices(names, jobs).map(run))
  unlisten()
  return stopped
}
