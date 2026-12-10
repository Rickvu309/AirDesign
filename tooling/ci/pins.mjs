import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"
import { worktreeFiles } from "../shared/git-files.mjs"

const require = createRequire(import.meta.url)
const { repoPinFaults } = require("../gate/node-version.cjs")

const digest = /@sha256:[0-9a-f]{64}$/
const commit = /^[0-9a-f]{40}$/
const machine = [/\brunner\.os\b/, /\brunner\.arch\b/]

const unquoted = (value) => value.trim().replace(/^["']|["']$/g, "")

export const actionFaults = (file, text) =>
  [...text.matchAll(/^\s*(?:-\s+)?uses:\s*(\S+)/gm)]
    .map((match) => unquoted(match[1]))
    .filter((target) => !target.startsWith("./") && !target.startsWith("docker://"))
    .filter((target) => !commit.test(target.split("@")[1] ?? ""))
    .map(
      (target) =>
        `${file}: uses ${target}, which moves when its owner moves the tag. Write uses: ${target.split("@")[0]}@<the 40-character commit>, found with gh api repos/${target.split("@")[0].split("/").slice(0, 2).join("/")}/commits/${target.split("@")[1] ?? "<tag>"} -q .sha.`,
    )

const imageFault = (file, image) =>
  `${file}: image ${image} is a tag, which the registry can point at new bytes. Write ${image}@sha256:<index digest>, the digest docker buildx imagetools inspect ${image} prints.`

export const dockerfileFaults = (file, text) => {
  const stages = new Set()
  return [...text.matchAll(/^FROM\s+(?:--platform=\S+\s+)?(\S+)(?:\s+AS\s+(\S+))?/gim)].flatMap((match) => {
    const image = match[1]
    const known = stages.has(image.toLowerCase())
    if (match[2]) stages.add(match[2].toLowerCase())
    return known || digest.test(image) ? [] : [imageFault(file, image)]
  })
}

export const composeFaults = (file, text) =>
  text
    .split(/^(?= {2}\S)/m)
    .filter((service) => !/^\s+build:/m.test(service))
    .flatMap((service) => [...service.matchAll(/^\s+image:\s*(\S+)/gm)].map((match) => unquoted(match[1])))
    .filter((image) => !digest.test(image))
    .map((image) => imageFault(file, image))

export const workflowImageFaults = (file, text) =>
  [...text.matchAll(/^\s*(?:image|container):\s*(\S+)\s*$/gm)]
    .map((match) => unquoted(match[1]))
    .filter((image) => !image.startsWith("${{") && !digest.test(image))
    .map((image) => imageFault(file, image))

export const cacheKeyFaults = (file, text) =>
  [...text.matchAll(/^(\s*)(?:-\s+)?uses:\s*actions\/cache\S*\n((?:\1(?:[^\s-]|\s+).*\n?)*)/gm)].flatMap((match) =>
    [...match[2].matchAll(/^\s*(key|restore-keys):\s*(.+)$/gm)]
      .filter((key) => !machine.every((part) => part.test(key[2])))
      .map(
        (key) =>
          `${file}: cache ${key[1]} ${key[2].trim()} does not name the machine, so a runner of another system or architecture restores files built for this one. Put \${{ runner.os }}-\${{ runner.arch }} after its name.`,
      ),
  )

export const setupNodeFaults = (file, text) =>
  [...text.matchAll(/^\s*node-version:\s*(\S+)/gm)].map(
    (match) =>
      `${file}: node-version ${match[1]} sets Node apart from the pin. Write node-version-file: .node-version.`,
  )

export const managerFaults = ({ packageJson, dockerfile }) => {
  const manager = JSON.parse(packageJson).packageManager ?? ""
  const pinned = /^pnpm@(\d+\.\d+\.\d+)(\+sha\d+\.[0-9a-f]+)?$/.exec(manager)
  if (!pinned)
    return [`package.json packageManager is ${manager || "missing"}. Write an exact release such as pnpm@12.10.1.`]
  return [...dockerfile.matchAll(/\bpnpm@(\S+)/g)]
    .filter((match) => match[1] !== pinned[1])
    .map(
      (match) =>
        `self-host.Dockerfile installs pnpm@${match[1]}, but package.json packageManager pins pnpm@${pinned[1]}. Write pnpm@${pinned[1]}.`,
    )
}

const ciFile = (file) => /^\.github\/(workflows|actions)\/.+\.ya?ml$/.test(file)

export const pinFaults = (files, read) => [
  ...files
    .filter(ciFile)
    .flatMap((file) => [
      ...actionFaults(file, read(file)),
      ...workflowImageFaults(file, read(file)),
      ...cacheKeyFaults(file, read(file)),
      ...setupNodeFaults(file, read(file)),
    ]),
  ...files.filter((file) => /(^|\/)[^/]*Dockerfile$/i.test(file)).flatMap((file) => dockerfileFaults(file, read(file))),
  ...files.filter((file) => /(^|\/)compose\.ya?ml$/.test(file)).flatMap((file) => composeFaults(file, read(file))),
  ...managerFaults({ packageJson: read("package.json"), dockerfile: read("self-host.Dockerfile") }),
]

export const repoFloatingPins = (root) => [
  ...repoPinFaults(root),
  ...pinFaults(worktreeFiles(root), (file) => fs.readFileSync(path.join(root, file), "utf8")),
]
