import fs from "node:fs"
import path from "node:path"
import { gunzipSync } from "node:zlib"
import { ciPostgres, packagesIndex, postgresTag } from "../ci/pins.mjs"

export const nodeIndex = "https://nodejs.org/dist/index.json"
export const postgresVersions = "https://www.postgresql.org/versions.json"
export const postgresSecurity = "https://www.postgresql.org/support/security/"
const registryToken = (repo) =>
  `https://auth.docker.io/token?service=registry.docker.io&scope=repository:library/${repo}:pull`
const registryManifest = (repo, tag) => `https://registry-1.docker.io/v2/library/${repo}/manifests/${tag}`
const indexTypes = "application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json"

const numbers = (version) => version.replace(/^v/, "").split(".").map(Number)
const newer = (a, b) => {
  const [x, y] = [numbers(a), numbers(b)]
  for (let at = 0; at < Math.max(x.length, y.length); at += 1)
    if ((x[at] ?? 0) !== (y[at] ?? 0)) return (x[at] ?? 0) > (y[at] ?? 0)
  return false
}

const read = (root, file) => fs.readFileSync(path.join(root, file), "utf8")

export const readPins = (root) => {
  const image = /^FROM node:(\d+\.\d+\.\d+)-(\S+?)@/m.exec(read(root, "self-host.Dockerfile"))
  const compose = read(root, "compose.yaml")
  const variant = /^\s+image:\s*postgres:\d+\.\d+-(\S+?)@/m.exec(compose)?.[1]
  return [
    { name: "Node", file: ".node-version", runtime: "node", current: read(root, ".node-version").trim() },
    { name: "Node image", file: "self-host.Dockerfile", runtime: "node", current: image?.[1], variant: image?.[2] },
    {
      name: "PostgreSQL image",
      file: "compose.yaml",
      runtime: "postgres",
      current: postgresTag(compose)?.join("."),
      variant,
    },
    {
      name: "CI's PostgreSQL",
      file: "tooling/ci/postgres.sh",
      runtime: "postgres",
      current: ciPostgres(read(root, "tooling/ci/postgres.sh"))?.join("."),
    },
  ]
}

const ask = async (fetch, url, init = {}) => {
  const answer = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) })
  if (!answer.ok) throw new Error(`${url} answered ${String(answer.status)}`)
  return answer
}

const releasesOf = async (fetch, runtime, major) => {
  if (runtime === "node")
    return JSON.parse(await (await ask(fetch, nodeIndex)).text())
      .filter((release) => numbers(release.version)[0] === Number(major))
      .map((release) => ({ version: release.version.replace(/^v/, ""), security: release.security === true }))
  const line = JSON.parse(await (await ask(fetch, postgresVersions)).text()).find(
    (release) => String(release.major) === major,
  )
  if (line === undefined) throw new Error(`${postgresVersions} lists no PostgreSQL ${major}`)
  const page = await (await ask(fetch, postgresSecurity)).text()
  return Array.from({ length: Number(line.latestMinor) + 1 }, (_, minor) => `${major}.${String(minor)}`).map(
    (version) => ({ version, security: new RegExp(`(?<![\\d.])${version.replace(".", "\\.")}(?![\\d.])`).test(page) }),
  )
}

export const compareRuntime = async ({ pins, fetch }) => {
  const known = new Map()
  const lookup = (runtime, major) => {
    const key = `${runtime} ${major}`
    if (!known.has(key)) known.set(key, releasesOf(fetch, runtime, major))
    return known.get(key)
  }
  return Promise.all(
    pins.map(async (pin) => {
      if (pin.current === undefined) throw new Error(`${pin.file} names no ${pin.runtime} release`)
      const releases = await lookup(pin.runtime, pin.current.split(".")[0])
      const newest = releases.reduce(
        (best, release) => (newer(release.version, best) ? release.version : best),
        pin.current,
      )
      const between = releases.filter(
        (release) => newer(release.version, pin.current) && !newer(release.version, newest),
      )
      return {
        ...pin,
        newest,
        security: between.filter((release) => release.security).map((release) => release.version),
      }
    }),
  )
}

export const pinLine = ({ name, file, current, newest, security }) =>
  `${name} (${file}): ${current}, newest ${newest}, ${
    current === newest
      ? "up to date"
      : security.length > 0
        ? `${security.join(", ")} ${security.length === 1 ? "is a security release" : "are security releases"}`
        : "no security release in between"
  }`

const indexDigest = async (fetch, repo, tag) => {
  const token = JSON.parse(await (await ask(fetch, registryToken(repo))).text()).token
  const answer = await ask(fetch, registryManifest(repo, tag), {
    method: "HEAD",
    headers: { authorization: `Bearer ${token}`, accept: indexTypes },
  })
  return answer.headers.get("docker-content-digest")
}

const archiveLines = async (fetch, release) => {
  const text = gunzipSync(Buffer.from(await (await ask(fetch, packagesIndex)).arrayBuffer())).toString("utf8")
  const major = release.split(".")[0]
  const pick = (name) =>
    text
      .split(/\n\n+/)
      .map((stanza) => Object.fromEntries([...stanza.matchAll(/^(\w+): (.*)$/gm)].map((field) => [field[1], field[2]])))
      .filter((stanza) => stanza.Package === name && stanza.Version?.startsWith(`${release}-`))
      .map((stanza) => `${stanza.Filename.split("/").at(-1)} ${stanza.SHA256}`)
      .sort()
      .at(-1)
  const [server, client] = [pick(`postgresql-${major}`), pick("libpq5")]
  if (server === undefined || client === undefined) throw new Error(`${packagesIndex} lists no PostgreSQL ${release}`)
  return [`server="${server}"`, `client="${client}"`]
}

const editFor = async (fetch, pin) => {
  try {
    if (pin.file === ".node-version") return [`.node-version: write ${pin.newest}`]
    if (pin.file === "self-host.Dockerfile")
      return [
        `self-host.Dockerfile: write node:${pin.newest}-${pin.variant}@${await indexDigest(fetch, "node", `${pin.newest}-${pin.variant}`)} in both FROM lines`,
      ]
    if (pin.file === "compose.yaml")
      return [
        `compose.yaml: write image: postgres:${pin.newest}-${pin.variant}@${await indexDigest(fetch, "postgres", `${pin.newest}-${pin.variant}`)}`,
        "tests/self-host/walk.sh: write upgrade_from= with the image compose.yaml had before",
      ]
    return [`tooling/ci/postgres.sh: write`, ...(await archiveLines(fetch, pin.newest)).map((line) => `  ${line}`)]
  } catch (error) {
    return [`${pin.file}: move it to ${pin.newest}; the exact line could not be looked up (${error.message})`]
  }
}

export const runtimeCheck = async ({ root, fetch = globalThis.fetch, reason, refuse }) => {
  const compared = await compareRuntime({ pins: readPins(root), fetch }).catch((error) => error)
  if (compared instanceof Error) {
    const line = `could not compare the pinned runtimes with upstream: ${compared.message}`
    if (reason === undefined)
      refuse(`${line}. Run it again with the network, or cut the release anyway with --stale-runtime "<why>"`)
    return { lines: [line], note: `Released without comparing the pinned runtimes with upstream: ${reason}` }
  }
  const lines = compared.map(pinLine)
  const pending = compared.filter((pin) => pin.security.length > 0)
  if (pending.length === 0) return { lines, note: undefined }
  if (reason === undefined) {
    const edits = (await Promise.all(pending.map((pin) => editFor(fetch, pin)))).flat()
    refuse(
      [
        ...lines,
        "",
        "A pinned runtime is behind a security release. Move the pins in their own pull request first:",
        ...edits.map((edit) => `  ${edit}`),
        "",
        'Or cut the release anyway with --stale-runtime "<why>", which writes the reason into CHANGELOG.md.',
      ].join("\n"),
    )
  }
  return {
    lines,
    note: `Released with a security release pending for ${pending.map((pin) => `${pin.name} ${pin.current} (${pin.security.join(", ")})`).join(", ")}: ${reason}`,
  }
}
