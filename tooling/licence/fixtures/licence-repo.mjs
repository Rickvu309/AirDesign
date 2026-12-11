import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { gzipSync } from "node:zlib"
import { configFile, placeholder } from "../licence.mjs"

export const put = (root, file, text) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  fs.writeFileSync(path.join(root, file), text)
}

export const config = (extra = {}) => ({
  holder: placeholder,
  year: 2026,
  product: "MIT",
  trademark: "draft",
  contributorTerms: "off",
  history: "unanswered",
  marks: [{ name: "The Example mark", owner: "Example Inc", files: ["apps/web/src/example-mark.svg"] }],
  ownArtwork: [{ file: "apps/web/public/favicon-art.svg", reason: "the tab icon, drawn by us" }],
  thirdParty: [
    { name: "Icons", licence: "ISC", files: ["apps/web/src/icons/LICENSE"], fingerprints: ["l16 6.5a.5.5 0 0 1"] },
  ],
  ...extra,
})

export const repo = ({ settings = config() } = {}) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "licence-"))
  execFileSync("git", ["init", "-q"], { cwd: root })
  put(root, configFile, `${JSON.stringify(settings, null, 2)}\n`)
  put(root, "package.json", '{\n  "name": "airdesign",\n  "version": "0.0.1",\n  "private": true\n}\n')
  put(
    root,
    "packages/doom/package.json",
    '{\n  "name": "@airdesign/doom",\n  "version": "0.0.0",\n  "private": true\n}\n',
  )
  put(root, "apps/web/package.json", '{\n  "name": "web",\n  "private": true\n}\n')
  put(root, "apps/site/package.json", '{\n  "name": "@airdesign/site",\n  "private": true\n}\n')
  put(root, "CONTRIBUTING.md", "# Contributing\n\nRun the checks.\n")
  put(root, "apps/web/src/icons/LICENSE", "ISC License\n")
  put(root, "tooling/assets/icon-packs/sources.yml", "k8s:\n  version: icons\n  terms: Apache-2.0\n")
  put(root, "apps/api/logos/sources.json", '{ "sources": { "logos": { "version": "1", "licence": "CC0-1.0" } } }\n')
  fs.writeFileSync(
    path.join(root, "apps/api/logos/logo-set.json.gz"),
    gzipSync(JSON.stringify({ made: "2026-12-04", brands: [{ name: "A" }, { name: "B" }] })),
  )
  put(root, "apps/web/src/example-mark.svg", '<svg viewBox="0 0 24 24"><path d="M1 1h2"/></svg>\n')
  put(root, "apps/web/public/favicon-art.svg", '<svg viewBox="0 0 24 24"><path d="M1 1h2"/></svg>\n')
  put(
    root,
    "packages/taste/files/air-mode/SKILL.md",
    '---\nname: air-mode\ndescription: "Start here."\n---\n\nRead kit.\n',
  )
  put(root, "packages/taste/files/playbooks/new-deck/SKILL.md", '---\nname: new-deck\ndescription: "New."\n---\n')
  put(root, "packages/taste/files/principles/plain-words/SKILL.md", '---\nname: plain-words\ndescription: "P."\n---\n')
  put(root, "packages/taste/files/procedures/kit/SKILL.md", '---\nname: kit\ndescription: "K."\n---\n\n{{jobs}}\n')
  put(root, "packages/taste/files/procedures/kit/notes.md", "A note.\n")
  put(root, "packages/taste/files/rules/one-accent/SKILL.md", '---\nname: one-accent\ndescription: "R."\n---\n')
  put(root, "packages/taste/files/cards/firm.md", "A card that must never ship in the plugin.\n")
  return root
}
