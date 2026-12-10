import { execFileSync } from "node:child_process"

export const allowedHosts = ["raw.githubusercontent.com"]

const line = /\bIP6? ([0-9a-f.:]+)\.(\d+) > ([0-9a-f.:]+)\.(\d+): (.*)$/

export function readCapture(text) {
  const asked = []
  const questions = new Map()
  const named = new Map()
  const opened = []
  for (const each of text.split("\n")) {
    const found = line.exec(each)
    if (found === null) continue
    const [, from, fromPort, to, toPort, rest] = found
    if (fromPort === "53") {
      const name = questions.get(`${to}.${toPort}#${/^(\d+)/.exec(rest)?.[1] ?? ""}`)
      for (const [, address] of rest.matchAll(/ (?:A|AAAA) ([0-9a-f.:]+)/g)) named.set(address, name ?? address)
      continue
    }
    if (toPort === "53") {
      const question = /^(\d+)\+? .*?(?:A|AAAA|HTTPS|SVCB)\? ([^ ]+?)\.? \(/.exec(rest)
      if (question !== null) {
        asked.push({ from, name: question[2].toLowerCase() })
        questions.set(`${from}.${fromPort}#${question[1]}`, question[2].toLowerCase())
      }
      continue
    }
    if (/Flags \[S\]/.test(rest) || !/Flags \[/.test(rest)) opened.push({ from, to, port: Number(toPort) })
  }
  return { asked, named, opened }
}

export function contactedHosts({ asked, named, opened }, sources, resolved = new Map()) {
  const ours = new Set(sources)
  const subnet = (address) =>
    sources.some((source) => source.split(".").slice(0, 2).join(".") === address.split(".").slice(0, 2).join("."))
  const hosts = [
    ...asked.filter((each) => ours.has(each.from)).map((each) => each.name),
    ...opened
      .filter((each) => ours.has(each.from) && !subnet(each.to))
      .map((each) => named.get(each.to) ?? resolved.get(each.to) ?? each.to),
  ]
  return [...new Set(hosts)].sort()
}

export function outboundVerdict(hosts, allowed = allowedHosts, start = "a default start") {
  const expected = [...allowed].sort()
  const same = hosts.length === expected.length && hosts.every((host, at) => host === expected[at])
  const list = (names) => (names.length === 0 ? "none" : names.join(", "))
  return {
    ok: same,
    line: same
      ? `outbound: the running containers reached exactly these outside hosts: ${list(hosts)}`
      : `outbound: the running containers reached ${list(hosts)}, but ${start} may reach exactly ${list(expected)}`,
  }
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [capture, ...sources] = process.argv.slice(2)
  const text = execFileSync("tcpdump", ["-nn", "-r", capture], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    maxBuffer: 512 * 1024 * 1024,
  })
  const resolved = new Map(
    allowedHosts.flatMap((host) =>
      execFileSync("getent", ["ahosts", host], { encoding: "utf8" })
        .split("\n")
        .map((row) => row.split(/\s+/)[0])
        .filter(Boolean)
        .map((address) => [address, host]),
    ),
  )
  const read = readCapture(text)
  const hosts = contactedHosts(read, sources, resolved)
  const off = process.env["WALK_FONT_LIBRARY"] === "off"
  const verdict = off ? outboundVerdict(hosts, [], "a start with FONT_LIBRARY=off") : outboundVerdict(hosts)
  process.stdout.write(
    `outbound: ${String(read.opened.filter((each) => sources.includes(each.from)).length)} TCP connections and UDP packets sent by the running containers, over IPv4 and IPv6, measured from packets on this machine; the image build is not counted, since it downloads the base images and packages\n${verdict.line}\n`,
  )
  process.exitCode = verdict.ok ? 0 : 1
}
