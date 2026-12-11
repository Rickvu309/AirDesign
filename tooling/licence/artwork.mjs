import fs from "node:fs"
import path from "node:path"
import { worktreeFiles } from "../shared/git-files.mjs"

const read = (root, file) => fs.readFileSync(path.join(root, file), "utf8")
const exists = (root, file) => fs.existsSync(path.join(root, file))

const pathData = /[Mm]\s?-?[\d.][\d.,\s\-MmLlCcHhVvAaQqSsTtZz]{160,}/
const shapeFormula = /"[A-Za-z][A-Za-z0-9]* (?:\*\/|\+-|\+\/|\?:|pin|at2|cat2|sat2)(?: [A-Za-z0-9-]+){2,3}"/g
const binary = /\.(?:png|jpe?g|webp|gif|wasm|ttf|otf|woff2?|gz|pdf|pptx|zip)$/
export const scannedFolders = ["apps", "packages", "plugins", "tooling"]
const licenceTool = "tooling/licence/"
export const iconPackFolder = "packages/render/src/icon-packs/"

const scanned = (root) =>
  worktreeFiles(
    root,
    scannedFolders.filter((folder) => exists(root, folder)),
  )
    .filter((file) => !binary.test(file) && !file.startsWith(licenceTool))
    .map((file) => ({ file, text: read(root, file) }))

const drawn = ({ file, text }) =>
  file.endsWith(".svg") || pathData.test(text) || (text.match(shapeFormula) ?? []).length >= 3

export const artworkFiles = (root) =>
  scanned(root)
    .filter(drawn)
    .map(({ file }) => file)

export const artworkFaults = (root, config, configFile) => {
  const ours = config.ownArtwork.map(({ file }) => file)
  const known = new Set([
    ...config.marks.flatMap((mark) => mark.files),
    ...ours,
    ...config.thirdParty.flatMap((entry) => entry.files),
  ])
  const files = scanned(root)
  return [
    ...[...config.marks.flatMap((mark) => mark.files), ...ours]
      .filter((file) => !exists(root, file))
      .map((file) => `${configFile} lists ${file}, which is missing`),
    ...config.ownArtwork
      .filter(({ reason }) => typeof reason !== "string" || reason.trim() === "")
      .map(({ file }) => `${configFile} calls ${file} ours with no reason: say in one line what it is and who drew it`),
    ...files
      .filter((each) => drawn(each) && !known.has(each.file) && !each.file.startsWith(iconPackFolder))
      .map(
        ({ file }) =>
          `${file} holds drawn artwork or shape tables that ${configFile} does not place: list it under marks with its owner when it is another company's logo or mark, under ownArtwork with a reason when it is ours, or under thirdParty with its licence`,
      ),
    ...config.thirdParty.flatMap((entry) =>
      files
        .filter(
          ({ file, text }) =>
            !entry.files.includes(file) && (entry.fingerprints ?? []).some((print) => text.includes(print)),
        )
        .map(
          ({ file }) => `${file} holds a path from ${entry.name}; list it under that entry's files in ${configFile}`,
        ),
    ),
  ]
}

const raster = /\.(?:png|jpe?g|webp|gif|avif)$/i
export const testLogo = /^tests\/browser\/fixtures\/logo-.+\.png$/

const filler = new Set([
  "a",
  "an",
  "the",
  "of",
  "picture",
  "image",
  "photo",
  "screenshot",
  "file",
  "todo",
  "tbd",
  "none",
  "n/a",
])
const namesNothing = (file, shows) =>
  shows.trim() === path.basename(file) ||
  shows
    .toLowerCase()
    .split(/[^a-z0-9/'-]+/)
    .every((word) => word === "" || filler.has(word))

export const pictureFaults = (root, config, configFile) => {
  const pictures = config.pictures ?? []
  const listed = new Set(pictures.map(({ file }) => file))
  return [
    ...worktreeFiles(root)
      .filter((file) => raster.test(file) && !testLogo.test(file) && !listed.has(file))
      .map(
        (file) =>
          `${file} is a picture that ${configFile} does not describe: add it under pictures with a line saying what it shows; a picture of another company's product, site or document also names that company under company`,
      ),
    ...pictures
      .filter(({ file }) => !exists(root, file))
      .map(({ file }) => `${configFile} describes the picture ${file}, which is missing`),
    ...pictures
      .filter(({ file, shows }) => typeof shows !== "string" || namesNothing(file, shows))
      .map(({ file }) => `${configFile} lists the picture ${file} with no line saying what it shows`),
    ...pictures
      .filter(({ company }) => company !== undefined && (typeof company !== "string" || company.trim() === ""))
      .map(({ file }) => `${configFile} marks the picture ${file} as another company's with no company named`),
  ]
}

export const companyPictures = (config) => {
  const pictures = (config.pictures ?? []).filter(({ company }) => company !== undefined)
  return pictures.length === 0
    ? []
    : [
        `- Photos used only by tests that show other companies' products or names, to be replaced with pictures that show none: ${pictures.map(({ file, company }) => `${file} (${company})`).join(", ")}.`,
      ]
}
