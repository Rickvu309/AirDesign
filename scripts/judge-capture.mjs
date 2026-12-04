import { execFileSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

const shots = fileURLToPath(new URL("./judge-shots.mjs", import.meta.url))

function verifying(checkout, args, env = process.env) {
  const verify = path.join(checkout, ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs")
  return execFileSync(process.execPath, [verify, ...args], {
    cwd: checkout,
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  })
}

export async function withRun(checkout, drive, noBuild = false) {
  const launched = verifying(checkout, noBuild ? ["launch", "--no-build"] : ["launch"])
  const { run } = JSON.parse(launched.trim().split("\n").at(-1))
  try {
    return await drive(run)
  } finally {
    verifying(checkout, ["stop", run])
  }
}

export function captureShots(checkout, run, request) {
  verifying(checkout, ["doctor", run])
  process.stderr.write(
    verifying(checkout, ["journey", run, shots], { ...process.env, JUDGE_SHOTS: JSON.stringify(request) }),
  )
}
