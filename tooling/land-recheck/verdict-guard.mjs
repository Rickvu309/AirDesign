export const tastePath = "packages/taste/"
export const verdictTest = "packages/taste/src/verdict-ceiling.test.ts"

const inTaste = (file) => file.startsWith(tastePath)

export const touchesTaste = (commit) => commit.files.some(inTaste)

export const verdictRecheckNeeded = ({ changed, moved }) => changed.some(inTaste) && moved.some(touchesTaste)

export const verdictFault = ({ failing, ceiling }) => {
  const count =
    failing === undefined
      ? "failing verdict pairs (the count did not finish)"
      : `${failing} failing verdict ${failing === 1 ? "pair" : "pairs"} (ceiling ${ceiling})`
  return `${count}: main changed taste parts after CI; rebase, re-render with \`node tooling/judge/judge-blocks.mjs drawings\`, re-judge or bind the part size through partBindings. See ${verdictTest}`
}

export const readCounts = (text) => {
  try {
    const { failing, ceiling } = JSON.parse(text)
    return Number.isInteger(failing) ? { failing, ceiling } : {}
  } catch {
    return {}
  }
}
