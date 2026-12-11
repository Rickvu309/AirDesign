import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { same } from "./land-harness.mjs"

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "land-scan-lane-"))
const lane = path.join(folder, "lane")
const record = path.join(folder, "scans.log")
const go = path.join(folder, "go")
const module = fileURLToPath(new URL("./before-push.mjs", import.meta.url))

const landing = (number) => {
  const script = `import fs from "node:fs"
    import { inSmallLane } from ${JSON.stringify(module)}
    const note = (text) => fs.appendFileSync(${JSON.stringify(record)}, text + "\\n")
    const ran = await inSmallLane(["dead-code", "pnpm", ["dead-code", "--check"]], {
      lane: { folder: ${JSON.stringify(lane)}, poll: 50, env: {} },
      say: (text) => note("said ${number} " + text),
      run: async (command, argv) => {
        note("start ${number} " + [command, ...argv].join(" "))
        while (!fs.existsSync(${JSON.stringify(go)})) await new Promise((resolve) => setTimeout(resolve, 20))
        note("end ${number}")
        return { status: 0, output: "0 dead files" }
      },
    })
    console.log(JSON.stringify(ran))`
  const child = spawn(process.execPath, ["--input-type=module", "-e", script], { stdio: ["ignore", "pipe", "inherit"] })
  let out = ""
  child.stdout.on("data", (chunk) => (out += chunk))
  return new Promise((resolve) => child.on("close", (status) => resolve({ status, ran: out ? JSON.parse(out) : {} })))
}

const lines = () => (fs.existsSync(record) ? fs.readFileSync(record, "utf8").trim().split("\n") : [])
let ended = 0
const landings = Promise.all([1, 2, 3].map((number) => landing(number).finally(() => (ended += 1))))
const deadline = Date.now() + 30000
const landingsThat = (edge, from) =>
  new Set(from.filter((line) => line.startsWith(`${edge} `)).map((line) => line.split(" ")[1]))
const settled = (now) => {
  const started = landingsThat("start", now)
  return started.size > 0 && [...landingsThat("said", now)].filter((number) => !started.has(number)).length === 2
}
while (!settled(lines()) && landingsThat("start", lines()).size < 2) {
  if (Date.now() > deadline || ended > 0) {
    console.error(`three landings never all reached the small lane:\n${lines().join("\n")}`)
    process.exit(1)
  }
  await new Promise((resolve) => setTimeout(resolve, 20))
}
const before = lines()
fs.writeFileSync(go, "")
const finished = await landings
const edges = lines().filter((line) => /^(start|end) /.test(line))

same(
  "while one landing scans, the other two wait in the small lane and say their place",
  [
    landingsThat("start", before).size,
    before
      .filter((line) => line.startsWith("said "))
      .every((line) => /small lane\. This one is number \d in line/.test(line)),
  ],
  [1, true],
)
same(
  "three landings started together run their dead-code scans one at a time",
  edges.map((line) => line.split(" ")[0]),
  ["start", "end", "start", "end", "start", "end"],
)
same(
  "each scan runs niced, as every small lane job does",
  edges.filter((line) => line.startsWith("start ")).map((line) => line.split(" ").slice(2).join(" ")),
  Array(3).fill("nice -n 10 pnpm dead-code --check"),
)
same(
  "every landing gets its own scan's answer",
  finished.map(({ status, ran }) => [status, ran.status]),
  Array(3).fill([0, 0]),
)
same(
  "the queue log names each scan in the small lane",
  fs
    .readFileSync(path.join(lane, "check-queue.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
    .map(({ job, lane: named, status }) => `${job} ${named} ${status}`),
  Array(3).fill("dead-code small passed"),
)
fs.rmSync(folder, { recursive: true, force: true })
