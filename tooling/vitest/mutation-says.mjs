export const pullRequestSeconds = 170
const listedSurvivors = 50

const missed = (status) => status === "Survived" || status === "NoCoverage"
const detected = (status) => status === "Killed" || status === "Timeout"

export const scoreOf = (mutants) => {
  const found = mutants.filter(({ status }) => detected(status)).length
  const valid = found + mutants.filter(({ status }) => missed(status)).length
  return valid === 0 ? undefined : Math.floor((found / valid) * 1000) / 10
}

export const totalLine = (mutants) => {
  const count = (...statuses) => mutants.filter(({ status }) => statuses.includes(status)).length
  const score = scoreOf(mutants)
  return `mutants ${mutants.length}  killed ${count("Killed")}  survived ${count("Survived")}  no-coverage ${count("NoCoverage")}  timeout ${count("Timeout")}  errors ${count("CompileError", "RuntimeError")}  score ${score === undefined ? "none" : `${score}%`}`
}

const byPosition = (left, right) =>
  left.fileName.localeCompare(right.fileName) ||
  left.location.start.line - right.location.start.line ||
  left.location.start.column - right.location.start.column ||
  (left.replacement ?? "").localeCompare(right.replacement ?? "")

const oneLine = (text) => text.replace(/\s+/g, " ").trim()

export const plantedLines = (mutants, read) => {
  const lines = new Map()
  const linesOf = (file) => {
    if (!lines.has(file)) lines.set(file, read(file).split("\n"))
    return lines.get(file)
  }
  const original = ({ fileName, location: { start, end } }) => {
    const text = linesOf(fileName).slice(start.line - 1, end.line)
    text[text.length - 1] = text[text.length - 1].slice(0, end.column - 1)
    text[0] = text[0].slice(start.column - 1)
    return oneLine(text.join("\n"))
  }
  const survivors = mutants.filter(({ status }) => missed(status)).toSorted(byPosition)
  const shown = survivors
    .slice(0, listedSurvivors)
    .map(
      (mutant) =>
        `survived ${mutant.fileName}:${mutant.location.start.line}  ${original(mutant)} -> ${oneLine(mutant.replacement ?? "")}${mutant.status === "NoCoverage" ? "  (no test in its own package runs this line; tests in other packages are not counted)" : ""}`,
    )
  return survivors.length > listedSurvivors ? [...shown, `and ${survivors.length - listedSurvivors} more`] : shown
}

export const nothingPlanted = (files) =>
  `No mutant ran on ${files.join(" ")}, though they changed and hold code. That is a fault: a mutation check that plants nothing passes every weak test, so name the tests these files need in tooling/vitest/check-mutation.mjs, or fix why Stryker found none.`

const ownPackages = (files) =>
  [...new Set(files.map((file) => /^(?:packages|apps)\/[^/]+/.exec(file)?.[0]))].join(" or ")

export const nobodyNames = (files, names) =>
  `No test in ${ownPackages(files)} names anything ${files.join(" ")} exports (${names.slice(0, 8).join(", ") || "it exports nothing"}), so no fault can be planted under a test. Mutation runs only each file's own package's tests; a test in another package that uses this code is not counted here. Add a test beside the code that calls it.`

export const untested = (files, chosen) =>
  `None of the ${chosen} tests in ${ownPackages(files)} that name what ${files.join(" ")} exports notices a fault planted in the changed lines: the score is 0%. Mutation runs only each file's own package's tests; a test in another package that uses this code is not counted here. Add a test beside the code that checks what it returns.`

export const unplanted = ({ tested, planned, files, skipped }) =>
  `planted ${tested} of the ${planned} mutants on the changed lines within ${pullRequestSeconds} s, the budget of this step${skipped.length === 0 ? "" : `; none planted in ${skipped.join(" ")}`}. To plant every one, run pnpm check:mutation ${files.join(" ")}`

export const outOfTime = (files) =>
  `No fault was planted on ${files.join(" ")} within ${pullRequestSeconds} s, the budget of this step: the first run of the chosen tests did not finish. That is a fault, since a check that plants nothing passes every weak test: lower namedTestLimit in tooling/vitest/check-mutation.mjs.`

export const survivorCount = (mutants) => mutants.filter(({ status }) => missed(status)).length
