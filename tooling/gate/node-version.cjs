const fs = require("node:fs")
const path = require("node:path")

const root = path.resolve(__dirname, "..", "..")

const pinnedMajor = (folder = root) =>
  fs.readFileSync(path.join(folder, ".node-version"), "utf8").trim().replace(/^v/, "").split(".")[0]

const nodeMismatch = (running, pinned) => {
  const major = running.replace(/^v/, "").split(".")[0]
  return major === pinned
    ? undefined
    : `This is Node ${running}, but ci runs Node ${pinned} (.node-version). A test can pass here and fail there. Run it on Node ${pinned}: \`nvm use ${pinned}\`, or put a Node ${pinned} first on PATH.`
}

const requirePinnedNode = (running = process.version, folder = root) => {
  const message = nodeMismatch(running, pinnedMajor(folder))
  if (message === undefined) return
  console.error(message)
  process.exit(1)
}

const pinFaults = ({ nodeVersion, dockerfile, engines }) => {
  const pinned = nodeVersion.trim().replace(/^v/, "")
  if (!/^\d+\.\d+\.\d+$/.test(pinned))
    return [
      `.node-version says ${pinned}, so ci and the hosting platform take the newest release of it. Pin an exact version such as 24.22.3.`,
    ]
  const images = [...dockerfile.matchAll(/^FROM node:([^\s-]+)/gm)].map((match) => match[1])
  return [
    ...(images.length === 0 ? ["self-host.Dockerfile builds from no node image."] : []),
    ...images
      .filter((image) => image !== pinned)
      .map(
        (image) =>
          `self-host.Dockerfile builds from node:${image}, but .node-version pins ${pinned}. Change both together.`,
      ),
    ...(engines === `${pinned.split(".")[0]}.x`
      ? []
      : [
          `package.json engines.node is ${engines}, but .node-version pins ${pinned}. Write ${pinned.split(".")[0]}.x.`,
        ]),
  ]
}

const repoPinFaults = (folder = root) =>
  pinFaults({
    nodeVersion: fs.readFileSync(path.join(folder, ".node-version"), "utf8"),
    dockerfile: fs.readFileSync(path.join(folder, "self-host.Dockerfile"), "utf8"),
    engines: JSON.parse(fs.readFileSync(path.join(folder, "package.json"), "utf8")).engines?.node,
  })

module.exports = { pinnedMajor, nodeMismatch, requirePinnedNode, pinFaults, repoPinFaults }
