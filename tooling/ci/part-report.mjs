import fs from "node:fs"
import { fileURLToPath } from "node:url"

export const softParts = {
  FINDINGS: "design-findings",
  MUTATION: "mutation",
}

export const softTitles = [...Object.values(softParts), "self-host walk"]

export const partReport = (env) => {
  const outcomes = [
    [env.PART, env.CHECKED],
    ["pdf", env.PDF],
    [softParts.FINDINGS, env.FINDINGS],
    [softParts.MUTATION, env.MUTATION],
  ].filter(([name, outcome]) => name && outcome && outcome !== "skipped")
  const lines = outcomes.map(([name, outcome]) => `${name}: ${outcome}`)
  const errors = outcomes
    .filter(([name, outcome]) => Object.values(softParts).includes(name) && outcome === "failure")
    .map(
      ([name]) =>
        `::error title=${name}::${name} failed. It blocks nothing in ci; its step above in this job says why.`,
    )
  return { lines, errors }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { lines, errors } = partReport(process.env)
  for (const line of [...lines, ...errors]) console.log(line)
  if (process.env.GITHUB_STEP_SUMMARY)
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.map((line) => `- ${line}\n`).join(""))
}
