import { execFileSync } from "node:child_process"

export const allowedHosts = ["raw.githubusercontent.com"]

const line = /\bIP6? ([0-9a-f.:]+)\.(\d+) > ([0-9a-f.:]+)\.(\d+): (.*)$/

export function readCapture(text) {
  const asked = []
  const answers = new Set()
  const opened = []
  for (const each of text.split("\n")) {
    const found = line.exec(each)
    if (found === null) continue
    const [, from, fromPort, to, toPort, rest] = found
    if (toPort === "53") {
      const question = / (?:A|AAAA|HTTPS|SVCB)\? ([^ ]+?)\.? \(/.exec(rest)
      if (question !== null) asked.push({ from, name: question[1].toLowerCase() })
    } else if (fromPort === "53") {
      for (const [, address] of rest.matchAll(/ (?:A|AAAA) ([0-9a-f.:]+)/g)) answers.add(address)
    } else if (/Flags \[S\]/.test(rest)) opened.push({ from, to, port: Number(toPort) })
  }
  return { asked, answers, opened }
}

export function strayRequests({ asked, answers, opened }, sources, allowed, resolved = []) {
  const ours = new Set(sources)
  const subnet = (address) =>
    sources.some((source) => source.split(".").slice(0, 2).join(".") === address.split(".").slice(0, 2).join("."))
  const reachable = new Set([...answers, ...resolved])
  return [
    ...asked
      .filter((each) => ours.has(each.from) && !allowed.includes(each.name))
      .map((each) => `asked for ${each.name}`),
    ...opened
      .filter((each) => ours.has(each.from) && !subnet(each.to) && !reachable.has(each.to))
      .map((each) => `opened ${each.to}:${String(each.port)}`),
  ]
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [capture, ...sources] = process.argv.slice(2)
  const text = execFileSync("tcpdump", ["-nn", "-r", capture], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    maxBuffer: 512 * 1024 * 1024,
  })
  const resolved = allowedHosts.flatMap((host) =>
    execFileSync("getent", ["ahosts", host], { encoding: "utf8" })
      .split("\n")
      .map((row) => row.split(/\s+/)[0])
      .filter(Boolean),
  )
  const read = readCapture(text)
  const stray = strayRequests(read, sources, allowedHosts, resolved)
  process.stdout.write(
    `outbound: ${String(read.asked.filter((each) => sources.includes(each.from)).length)} name lookups and ${String(read.opened.filter((each) => sources.includes(each.from)).length)} connections from the containers, allowed hosts ${allowedHosts.join(", ")}\n`,
  )
  for (const each of stray) process.stdout.write(`outbound: ${each}\n`)
  process.exitCode = stray.length === 0 ? 0 : 1
}
