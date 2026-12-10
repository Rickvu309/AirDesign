import { createHash } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { gunzipSync } from "node:zlib"
import YAML from "yaml"
import { worktreeFiles } from "../shared/git-files.mjs"
import { artworkFaults } from "./artwork.mjs"
import { agreementFaults, agreementFile, agreementText, termsHeading, termsParagraph } from "./contributor-terms.mjs"
import { guideFolder, pluginFiles, pluginOwns, pluginRoot } from "./skills-plugin.mjs"

export const configFile = "tooling/licence/licence.json"
export const placeholder = "<COPYRIGHT HOLDER>"
export const agplSha256 = "0d96a4ff68ad6d4b6f1f30f713b18d5184912ba8dd389f86aa7710db079abcb0"
export const productIds = ["AGPL-3.0-only", "AGPL-3.0-or-later"]
const trademarkStates = ["draft", "yes", "no"]
const termsStates = ["off", "on"]
const write = "pnpm regen --only licence"

const read = (root, file) => fs.readFileSync(path.join(root, file), "utf8")
const exists = (root, file) => fs.existsSync(path.join(root, file))

export const readConfig = (root) => JSON.parse(read(root, configFile))

const standIns = /^(?:tbd|tba|todo|name|holder|owner|placeholder|copyright holder|n\/a|none|x+|\?+)$/i

export const holderNamed = (holder) =>
  typeof holder === "string" && holder.trim() !== "" && !/[<>[\]{}]/.test(holder) && !standIns.test(holder.trim())

const copyrightLine = (config) => `Copyright (c) ${String(config.year)} ${config.holder}`

const holderWithContact = (config) => (config.contact ? `${config.holder} <${config.contact}>` : config.holder)

export const mitText = (config) =>
  [
    "MIT License",
    "",
    copyrightLine(config),
    "",
    'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:',
    "",
    "The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.",
    "",
    'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
    "",
  ].join("\n")

const productWords = {
  "AGPL-3.0-only": "the GNU Affero General Public License, version 3 only (AGPL-3.0-only)",
  "AGPL-3.0-or-later": "the GNU Affero General Public License, version 3 or any later version (AGPL-3.0-or-later)",
}

const iconPacks = (root) =>
  Object.entries(YAML.parse(read(root, "tooling/assets/icon-packs/sources.yml"))).map(
    ([name, source]) => `- ${name}, ${source.version}: ${source.terms}`,
  )

const logoCount = (root) =>
  JSON.parse(gunzipSync(fs.readFileSync(path.join(root, "apps/api/logos/logo-set.json.gz"))).toString("utf8")).brands
    .length

const logoSets = (root) =>
  Object.entries(JSON.parse(read(root, "apps/api/logos/sources.json")).sources).map(
    ([name, source]) => `- ${name}, ${source.version}: ${source.terms ?? source.licence}`,
  )

const testLogoFolder = "tests/browser/fixtures"

const testLogos = (root) => {
  const files = exists(root, testLogoFolder)
    ? fs
        .readdirSync(path.join(root, testLogoFolder))
        .filter((name) => /^logo-.+\.png$/.test(name))
        .sort()
        .map((name) => `${testLogoFolder}/${name}`)
    : []
  return files.length === 0
    ? []
    : [
        `- Logos of other projects and companies, used only by tests: ${files.join(", ")}. Each one's owner, source and terms are in ${testLogoFolder}/sample-pictures.json.`,
      ]
}

const npmFonts = (root) =>
  ["apps/web", "apps/site"]
    .flatMap((app) =>
      Object.keys(JSON.parse(read(root, `${app}/package.json`)).dependencies ?? {})
        .filter((name) => name.startsWith("@fontsource"))
        .map((name) => ({ app, name })),
    )
    .map(({ app, name }) => {
      const file = `${app}/node_modules/${name}/package.json`
      const licence = exists(root, file) ? JSON.parse(read(root, file)).license : "not installed, run pnpm install"
      return `- ${name}: ${licence}`
    })
    .filter((line, index, lines) => lines.indexOf(line) === index)
    .sort()

export const noticeText = (root, config) =>
  [
    "AirDesign",
    `Copyright (c) ${String(config.year)} ${holderWithContact(config)}`,
    "",
    `AirDesign is licensed under ${productWords[config.product]}. Its text is in LICENSE.`,
    "",
    "These folders are licensed under the MIT License instead, each with its own LICENSE file:",
    "",
    ...config.mit.map((folder) => `- ${folder}`),
    "",
    "Other companies' names, logos and marks in this repository are not under AGPL-3.0 or MIT. They belong to their owners, and these licences give no right to use them. These files hold them:",
    "",
    ...config.marks.map((mark) => `- ${mark.name}, owned by ${mark.owner}: ${mark.files.join(", ")}.`),
    ...testLogos(root),
    "",
    "Third-party material in this repository keeps its own licence. Each entry names its files.",
    "",
    ...config.thirdParty.map(
      (entry) => `- ${entry.name}. Licence: ${entry.licence}. Files: ${entry.files.join(", ")}.`,
    ),
    "",
    "Icon packs compiled into packages/render/src/icon-packs and packages/catalog/src/icon-packs, as tooling/assets/icon-packs/sources.yml records them. They are not under AGPL-3.0 or MIT: each pack is provided under its vendor's own terms, below, and may be removed at its owner's request. Logos and service icons remain trademarks of their owners.",
    "",
    ...iconPacks(root),
    "",
    `The logo set in apps/api/logos/logo-set.json.gz holds the logos of ${logoCount(root).toLocaleString("en-US")} brands. They are not under AGPL-3.0 or MIT: they belong to their owners, and each comes from a source below, as apps/api/logos/sources.json records it, with that source's terms.`,
    "",
    ...logoSets(root),
    "",
    "Fonts installed from npm and bundled into the built editor and site:",
    "",
    ...npmFonts(root),
    "",
    "Fonts that the API fetches by name at run time keep the licence of their source.",
    "",
    `This file is written by ${write} from ${configFile} and the source lists it names.`,
    "",
  ].join("\n")

export const trademarkText = (config) =>
  [
    "# The AirDesign name and logo",
    "",
    ...(config.trademark === "draft"
      ? ["Draft: this note waits for the copyright holder's yes and is not in force yet.", ""]
      : []),
    "The licences in LICENSE and NOTICE give you the code. They do not give you the name AirDesign or its logo.",
    "",
    "You may:",
    "",
    "- say that your work uses, connects to or is built on AirDesign;",
    "- run an unchanged copy for yourself or your own organisation and call it AirDesign.",
    "",
    `You may not, without written permission from ${config.holder}:`,
    "",
    "- give a fork, a changed copy or another product the name AirDesign, or a name or logo that could be taken for it;",
    "- offer a hosted copy to other people, changed or not, under the AirDesign name or logo;",
    `- suggest that ${config.holder} made, endorses or supports your copy.`,
    "",
    `A fork is welcome under another name. Take the AirDesign name and logo out of what people see, and write "based on AirDesign" if you like. To ask for permission, ${config.contact ? `write to ${config.holder} at ${config.contact}` : "open an issue on this repository"}.`,
    "",
  ].join("\n")

const sectionIn = (text, heading, paragraph, before) => {
  const body = `${heading}\n\n${paragraph}\n`
  const at = text.indexOf(`\n${heading}\n`)
  if (at === -1) {
    const ahead = before === undefined ? -1 : text.indexOf(`\n${before}\n`)
    return ahead === -1
      ? `${text.trimEnd()}\n\n${body}`
      : `${text.slice(0, ahead + 1)}${body}\n${text.slice(ahead + 1)}`
  }
  const next = text.indexOf("\n## ", at + heading.length + 1)
  return `${text.slice(0, at + 1)}${body}${next === -1 ? "" : text.slice(next)}`
}

const withSection = (file, heading, paragraph, before) => sectionIn(`\n${file}`, heading, paragraph, before).slice(1)

export const readmeLicence = (config) =>
  [
    "AirDesign is open source under the [GNU Affero General Public License, version 3](LICENSE). You may run, change and share it, for any purpose. If you change it and let other people use your changed copy over a network, you must offer them its source code under the same licence.",
    ...config.mit.map(
      (folder) =>
        `The agent skills in [${folder}](${folder}) are under the MIT License instead, so you can copy them into any agent or project with no such duty: they are instructions for agents, and they are most useful where any agent can carry them.`,
    ),
    "Other companies' names, logos and marks in this repository, such as the agent logos and the bundled logo set, are under neither licence: they belong to their owners, and these licences give no right to use them. [NOTICE](NOTICE) lists them, and the third-party code, fonts, icons and pictures here with the licence each keeps.",
    ...(config.trademark === "no"
      ? []
      : ["[TRADEMARK.md](TRADEMARK.md) says how the AirDesign name and logo may be used."]),
    ...(config.contact
      ? [
          `For a commercial licence${config.trademark === "no" ? "" : ", or permission to use the name or logo"}, write to ${config.holder} at ${config.contact}.`,
        ]
      : []),
  ].join(" ")

export const expectedFiles = (root, config) => {
  const version = JSON.parse(read(root, "package.json")).version
  const files = new Map(pluginFiles(root, { version, licence: mitText(config) }))
  files.set("NOTICE", noticeText(root, config))
  for (const folder of config.mit) files.set(`${folder}/LICENSE`, mitText(config))
  files.set("TRADEMARK.md", config.trademark === "no" ? null : trademarkText(config))
  files.set(
    "CONTRIBUTING.md",
    withSection(read(root, "CONTRIBUTING.md"), termsHeading, termsParagraph[config.contributorTerms]),
  )
  if (exists(root, "README.md"))
    files.set("README.md", withSection(read(root, "README.md"), "## Licence", readmeLicence(config), "## Contributing"))
  files.set(agreementFile, config.contributorTerms === "on" ? agreementText(config.holder) : null)
  return files
}

const inside = (folder, file) => folder === "." || file === folder || file.startsWith(`${folder}/`)

export const manifestLicence = (config, manifest) => {
  const folder = path.posix.dirname(manifest)
  if (config.mit.some((mit) => inside(mit, folder))) return "MIT"
  if (config.mit.some((mit) => inside(folder, mit))) return `${config.product} AND MIT`
  return config.product
}

const manifests = (root) => worktreeFiles(root, ["package.json", ":(glob)**/package.json"])

export const withLicence = (text, licence) => {
  if (/^ {2}"license": "[^"]*",?$/m.test(text)) return text.replace(/^( {2}"license": )"[^"]*"/m, `$1"${licence}"`)
  const lines = text.split("\n")
  const at = ["private", "version", "name"]
    .map((key) => lines.findIndex((line) => line.startsWith(`  "${key}": `) && line.endsWith(",")))
    .find((index) => index !== -1)
  if (at === undefined) throw new Error(`a package.json has no "name" line to put "license" after`)
  return [...lines.slice(0, at + 1), `  "license": "${licence}",`, ...lines.slice(at + 1)].join("\n")
}

const codeFile = /\.(?:[cm]?[jt]sx?)$/
const specifiers = (text) =>
  [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)["']([^"']+)["']/gm)].map(
    (match) => match[1],
  )

export const importFaults = (root, config) =>
  config.mit.flatMap((folder) =>
    worktreeFiles(root, [folder])
      .filter((file) => codeFile.test(file))
      .flatMap((file) =>
        specifiers(read(root, file))
          .filter((spec) => {
            if (spec.startsWith("@airdesign/")) return true
            if (!spec.startsWith(".")) return false
            const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec))
            return !config.mit.some((mit) => inside(mit, target))
          })
          .map((spec) => `${file} imports ${spec}, which is not MIT, so ${folder} cannot be used without AGPL code`),
      ),
  )

const licenceFile =
  /(?:^|\/)(?:(?:LICEN[CS]E|COPYING|NOTICE)(?:\.(?:txt|md))?|[^/]*-(?:LICEN[CS]E|OFL)\.txt)$|(?:^|\/)licenses\/[^/]+$/i

export const thirdPartyFaults = (root, config) => {
  const own = new Set(["LICENSE", "NOTICE", ...config.mit.map((folder) => `${folder}/LICENSE`)])
  const listed = new Set(config.thirdParty.flatMap((entry) => entry.files))
  return [
    ...[...listed].filter((file) => !exists(root, file)).map((file) => `${configFile} lists ${file}, which is missing`),
    ...worktreeFiles(root)
      .filter((file) => licenceFile.test(file) && !own.has(file) && !listed.has(file) && !pluginOwns(file))
      .map((file) => `${file} is a licence notice that ${configFile} does not list under thirdParty`),
  ]
}

export const answerFaults = (root) => {
  if (!exists(root, "LICENSE")) return []
  const config = readConfig(root)
  return [
    ...(holderNamed(config.holder)
      ? []
      : [
          `${configFile} has no copyright holder yet. Only the owner names it, then: pnpm licence set holder="<the holder's legal name>"`,
        ]),
    ...(config.trademark === "draft"
      ? ["TRADEMARK.md is a draft. Once the owner answers: pnpm licence set trademark=yes, or trademark=no"]
      : []),
    ...(typeof config.history === "string" && config.history.trim() !== "" && config.history !== "unanswered"
      ? []
      : [
          'The owner has not said what happens to the public history before the licence lands. Once the owner answers: pnpm licence set history="<what was done>"',
        ]),
  ]
}

const configFaults = (config) => [
  ...(productIds.includes(config.product) ? [] : [`product must be one of ${productIds.join(", ")}`]),
  ...(trademarkStates.includes(config.trademark) ? [] : [`trademark must be one of ${trademarkStates.join(", ")}`]),
  ...(termsStates.includes(config.contributorTerms)
    ? []
    : [`contributorTerms must be one of ${termsStates.join(", ")}`]),
]

export const staleFiles = (root, config) => {
  const expected = expectedFiles(root, config)
  const extra = worktreeFiles(root, [pluginRoot, ".claude-plugin"]).filter((file) => !expected.has(file))
  return [
    ...[...expected]
      .filter(([file, text]) => (text === null ? exists(root, file) : !exists(root, file) || read(root, file) !== text))
      .map(([file]) => file),
    ...extra,
  ]
}

const manifestFaults = (root, config) =>
  manifests(root).filter((file) => JSON.parse(read(root, file)).license !== manifestLicence(config, file))

export const licenceWrites = [
  "NOTICE",
  "TRADEMARK.md",
  "CONTRIBUTING.md",
  "package.json",
  "**/package.json",
  ".claude-plugin/marketplace.json",
  "plugins/**",
]

export const licenceInputs = [
  configFile,
  "LICENSE",
  `${guideFolder}/**/SKILL.md`,
  `${guideFolder}/procedures/**`,
  "**/package.json",
  "tooling/assets/icon-packs/sources.yml",
  "apps/api/logos/sources.json",
]

export const licenceStale = (root) => {
  if (!exists(root, "LICENSE")) return []
  const config = readConfig(root)
  return [...staleFiles(root, config), ...manifestFaults(root, config)].map((file) => ({
    file,
    why: `differs from what ${configFile} says`,
  }))
}

export const licenceFaults = (root) => {
  const terms = () => agreementFaults(root, readConfig(root).contributorTerms)
  if (!exists(root, "LICENSE")) return exists(root, configFile) ? terms() : []
  const config = readConfig(root)
  const hash = createHash("sha256")
    .update(fs.readFileSync(path.join(root, "LICENSE")))
    .digest("hex")
  return [
    ...configFaults(config),
    ...(hash === agplSha256
      ? []
      : ["LICENSE differs from the FSF's AGPL-3.0 text. Restore it from https://www.gnu.org/licenses/agpl-3.0.txt"]),
    ...manifestFaults(root, config).map((file) => `${file} must say "license": "${manifestLicence(config, file)}"`),
    ...staleFiles(root, config).map((file) => `${file} is not what ${write} writes`),
    ...artworkFaults(root, config, configFile),
    ...importFaults(root, config),
    ...thirdPartyFaults(root, config),
    ...terms(),
  ]
}

export const writeLicence = (root) => {
  const config = readConfig(root)
  for (const [file, text] of expectedFiles(root, config)) {
    const target = path.join(root, file)
    if (text === null) {
      fs.rmSync(target, { force: true })
      continue
    }
    fs.mkdirSync(path.dirname(target), { recursive: true })
    if (!fs.existsSync(target) || fs.readFileSync(target, "utf8") !== text) fs.writeFileSync(target, text)
  }
  const expected = expectedFiles(root, config)
  for (const file of worktreeFiles(root, [pluginRoot, ".claude-plugin"]).filter((each) => !expected.has(each)))
    fs.rmSync(path.join(root, file))
  for (const file of manifests(root)) {
    const text = read(root, file)
    const next = withLicence(text, manifestLicence(config, file))
    if (next !== text) fs.writeFileSync(path.join(root, file), next)
  }
}

const settable = {
  holder: String,
  product: String,
  trademark: String,
  contributorTerms: String,
  history: String,
  contact: String,
  year: Number,
}

export const legalKeys = [
  "legalName",
  "address",
  "legalEmail",
  "privacyEmail",
  "governingLaw",
  "courts",
  "liabilityCap",
  "effectiveDate",
  "backupWindow",
  "exportWindow",
  "logWindow",
  "transferTool",
]

const setLegal = (config, key, value) => {
  if (!legalKeys.includes(key)) throw new Error(`legal takes one of: ${legalKeys.join(", ")}`)
  if (/[[\]<>{}\r\n]/.test(value))
    throw new Error(`a legal value is the owner's own words on one line, with no bracket: ${value}`)
  config.legal = { ...Object.fromEntries(legalKeys.map((name) => [name, ""])), ...config.legal, [key]: value.trim() }
}

export const setConfig = (root, pairs) => {
  const config = readConfig(root)
  for (const pair of pairs) {
    const at = pair.indexOf("=")
    const key = pair.slice(0, at)
    if (key.startsWith("legal.")) {
      setLegal(config, key.slice("legal.".length), pair.slice(at + 1))
      continue
    }
    if (at < 1 || !(key in settable))
      throw new Error(`set takes key=value, with a key from: ${Object.keys(settable).join(", ")}`)
    config[key] = settable[key](pair.slice(at + 1))
  }
  fs.writeFileSync(path.join(root, configFile), `${JSON.stringify(config, null, 2)}\n`)
  writeLicence(root)
}

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const root = path.resolve(path.dirname(self), "../..")
  const [command, ...rest] = process.argv.slice(2)
  if (command === "set") setConfig(root, rest)
  else if (command === "write") writeLicence(root)
  const faults =
    command === "--answers" ? answerFaults(root) : [...licenceFaults(root), ...(command ? answerFaults(root) : [])]
  if (faults.length > 0) {
    process.stderr.write(`licence:\n${faults.map((fault) => `  ${fault}`).join("\n")}\n`)
    process.exitCode = 1
  } else if (command === undefined || command === "--answers")
    process.stdout.write("licence: the licence files agree with tooling/licence/licence.json\n")
}
