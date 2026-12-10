import { spawnSync } from "node:child_process"

export const allStylesVariable = "AIRDESIGN_STYLES"

export const pullRequestStyles = ["house", "midnight"]

const everyStyle = ["clinical", "consulting", "editorial", "house", "midnight", "neutral", "technical"]

const product = (folder) => new RegExp(`^${folder}/(?!.*\\.test\\.[cm]?[jt]s$)`)

const sweepsEveryStyle = [
  /^packages\/taste\/files\/procedures\/choose-style\/styles\//,
  /^packages\/taste\/src\/variables\//,
  /^packages\/taste\/files\/variables\//,
  /^packages\/doom\/src\/model\/(?:theme|variables|text-faces|color)\.ts$/,
  /^packages\/taste\/src\/(?:restyled-blocks|older-drawing)\.ts$/,
  /^packages\/taste\/src\/saved-decks\//,
  /^packages\/agent\/src\/operations\/variables\.ts$/,
  product("packages/taste/src/parts"),
  product("packages/doom/src/layout"),
  product("packages/fonts/src"),
]

export const styleSweepFile = (changed) =>
  changed === null
    ? "the change could not be read"
    : changed.find((file) => sweepsEveryStyle.some((pattern) => pattern.test(file)))

export const stylesFor = (changed, { full = false } = {}) => {
  const because = full ? "--full runs every style" : styleSweepFile(changed)
  return because === undefined ? { styles: "" } : { styles: "all", stylesBecause: because }
}

export const styleLine = (result) =>
  result.styles === "all"
    ? `every style: ${result.stylesBecause}`
    : "styles: House and Midnight; a style, theme, shared part, text layout or old-deck file runs them all"

const sweptSuite = /^packages\/(?:agent\/src\/(?:taste-fitness|block-sizes)|taste\/src\/block-style-switch)\//

const stylesNamed = (name) => everyStyle.filter((style) => new RegExp(`(?:^|[\\s/>])${style}(?=[\\s/]|$)`).test(name))

export const sweepOnly = (test) => {
  if (!sweptSuite.test(test.file ?? "")) return false
  const named = stylesNamed(test.name ?? "")
  return named.length > 0 && named.some((style) => !pullRequestStyles.includes(style))
}

const onGitHubCi = (env) => env.GITHUB_ACTIONS === "true"

const lines = (answer) => (answer.status === 0 ? answer.stdout.split("\n").filter(Boolean) : [])

export const localChange = (root) => {
  const git = (args) => spawnSync("git", args, { cwd: root, encoding: "utf8" })
  const base = git(["merge-base", "origin/main", "HEAD"])
  if (base.status !== 0) return []
  return [
    ...lines(git(["diff", "--name-only", "--no-renames", base.stdout.trim()])),
    ...lines(git(["ls-files", "--others", "--exclude-standard"])),
  ]
}

export const localStyles = ({ env = process.env, changed }) => {
  if (env[allStylesVariable] !== undefined || onGitHubCi(env)) return { env: {} }
  const because = styleSweepFile(changed())
  return because === undefined
    ? { env: {} }
    : {
        env: { [allStylesVariable]: "all" },
        said: `style-matrix suites sweep every style, as ci will: this change touches ${because}`,
      }
}
