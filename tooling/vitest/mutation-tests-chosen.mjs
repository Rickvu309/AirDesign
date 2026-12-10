import path from "node:path"

export const namedTestLimit = 12

const exportedName =
  /export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|enum)\s+([A-Za-z_$][\w$]*)|export\s*\{([^}]*)\}(?!\s*from)/g

export const exportedNames = (source) => [
  ...new Set(
    [...source.matchAll(exportedName)].flatMap(([, one, list]) =>
      one !== undefined
        ? [one]
        : list
            .split(",")
            .map((name) =>
              name
                .trim()
                .split(/\s+as\s+/)
                .at(-1),
            )
            .filter((name) => /^[A-Za-z_$][\w$]*$/.test(name ?? "")),
    ),
  ),
]

const wordsIn = (text) => new Set(text.match(/[A-Za-z_$][\w$]*/g))

export const namingTests = ({ files, tests, read, seconds = {} }) => {
  const names = [...new Set(files.flatMap((file) => exportedNames(read(file))))]
  const stems = files.map((file) => path.posix.basename(file).replace(/\.tsx?$/, ""))
  const ranked = tests
    .flatMap((test) => {
      let text
      try {
        text = read(test)
      } catch {
        return [{ test, rank: 0 }]
      }
      const words = wordsIn(text)
      const named = names.filter((name) => words.has(name)).length
      const beside = stems.some((stem) => path.posix.basename(test).startsWith(`${stem}.`))
      return named > 0 || beside ? [{ test, rank: (beside ? names.length + 1 : 0) + named }] : []
    })
    .sort(
      (left, right) =>
        right.rank - left.rank ||
        (seconds[left.test] ?? 1) - (seconds[right.test] ?? 1) ||
        left.test.localeCompare(right.test),
    )
  return {
    names,
    named: ranked.length,
    chosen: ranked
      .slice(0, namedTestLimit)
      .map(({ test }) => test)
      .sort(),
  }
}
