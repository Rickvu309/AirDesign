import fs from "node:fs"
import path from "node:path"
import { worktreeFiles } from "./git-files.mjs"

const taste = "packages/taste/"
const sources = `${taste}src/`
const registry = `${sources}blocks/by-need/`
const measures = `${sources}testing/measures/`
const fixtures = `${sources}testing/fixtures/`
const card = /^packages\/taste\/files\/cards\/([\w-]+)\.json$/
const blockPaths = [
  /^packages\/taste\/src\/(?:blocks|testing\/measures|testing\/fixtures)\/([\w-]+)\.ts$/,
  card,
  /^packages\/taste\/files\/verdicts\/([\w-]+)\/[^/]+\.json$/,
]
const qualityCardTest = /^packages\/taste\/src\/quality-cards\/([\w-]+)\.test\.ts$/

export const blockScopeFor = (root, changed) => {
  const names = changed.map((file) => blockPaths.map((pattern) => pattern.exec(file)?.[1]).find(Boolean))
  if (names.length === 0 || names.includes(undefined)) return undefined
  const files = worktreeFiles(root, [`:(glob)${sources}**/*.ts`])
  if (
    changed.some((file) => {
      const name = card.exec(file)?.[1]
      return name !== undefined && files.includes(`${sources}parts/${name}.ts`)
    })
  )
    return undefined

  const code = files.map((file) => [file, fs.readFileSync(path.join(root, file), "utf8")])
  const needs = new Set()
  const blocks = new Set(names)
  for (const block of blocks) {
    const owns = code.filter(([file, source]) => file.startsWith(registry) && source.includes(`"../${block}.js"`))
    if (owns.length !== 1) return undefined
    const need = path.basename(owns[0][0], ".ts")
    const reference = new RegExp(String.raw`["'\x60][^"'\x60\n]*/${block}(?:\.[cm]?[jt]s)?["'\x60]`)
    const shared = code.some(
      ([file, source]) =>
        file !== `${registry}${need}.ts` &&
        file !== `${measures}by-need/${need}.ts` &&
        file !== `${fixtures}by-need/${need}.ts` &&
        !file.endsWith(".test.ts") &&
        reference.test(source),
    )
    if (shared) return undefined
    needs.add(need)
  }
  return { blocks, needs }
}

export const qualityCardTestIn = (file, scope) => {
  const need = qualityCardTest.exec(file)?.[1]
  return scope === undefined || need === undefined || scope.needs.has(need)
}

export const testsNamingBlocks = (root, candidates, { blocks }) => {
  const names = [...blocks].join("|")
  const reference = new RegExp(String.raw`["'\x60](?:[^"'\x60\n]*/)?(?:${names})(?:\.[cm]?[jt]s)?["'\x60]`)
  return candidates.filter((file) => reference.test(fs.readFileSync(path.join(root, file), "utf8")))
}
