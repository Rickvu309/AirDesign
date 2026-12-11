import { spawn } from "node:child_process"
import { smallLaneCommand, takeMachineLock } from "../check/machine-lock.mjs"

export const quietly = (command, argv, env, cwd) =>
  new Promise((resolve) => {
    const child = spawn(command, argv, { cwd, env })
    const stopChild = () => child.kill()
    process.on("exit", stopChild)
    let output = ""
    child.stdout.on("data", (chunk) => (output += chunk))
    child.stderr.on("data", (chunk) => (output += chunk))
    const done = (status) => {
      process.off("exit", stopChild)
      resolve({ status, output })
    }
    child.on("error", (error) => {
      output += `${error.message}\n`
      done(1)
    })
    child.on("close", (status) => done(status ?? 1))
  })

export const inSmallLane = async ([name, command, argv], { run, say, lane = {} }) => {
  const release = await takeMachineLock({ job: name, lane: "small", env: { ...process.env }, say, ...lane })
  let status = "exited"
  try {
    const ran = await run(...smallLaneCommand(command, argv))
    status = ran.status === 0 ? "passed" : "failed"
    return ran
  } finally {
    await release({ status })
  }
}
