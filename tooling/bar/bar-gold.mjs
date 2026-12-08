const goldFile = /^packages\/taste\/gold\/.+\.gold\.json$/

const unsigned = new Set([undefined, "", "no judge"])

const parsed = (text) => {
  if (text === undefined) return {}
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

const entriesOf = (gold) => [
  ...Object.entries(gold.looks ?? {}).map(([look, entry]) => [look, entry]),
  ...Object.entries(gold.cases ?? {}).flatMap(([name, looks]) =>
    Object.entries(looks ?? {}).map(([look, entry]) => [`${name}/${look}`, entry]),
  ),
]

const keyOf = (finding) => JSON.stringify([finding.code, finding.at ?? "", finding.message])

const gained = (before = [], after = []) => {
  const left = new Map()
  for (const finding of before) left.set(keyOf(finding), (left.get(keyOf(finding)) ?? 0) + 1)
  return after.filter((finding) => {
    const held = left.get(keyOf(finding)) ?? 0
    if (held > 0) left.set(keyOf(finding), held - 1)
    return held === 0
  })
}

const named = (finding) => `${finding.code}${finding.at === undefined ? "" : ` at ${finding.at}`}`

const listed = (words, most = 3) =>
  words.length <= most ? words.join(", ") : `${words.slice(0, most).join(", ")} and ${String(words.length - most)} more`

const summary = (looks) => {
  const findings = [...new Set(looks.flatMap(({ findings }) => findings.map(named)))]
  return `${listed(looks.map(({ look }) => look))}: ${listed(findings)}`
}

export const goldLowerings = (file, read) => {
  if (!goldFile.test(file)) return []
  const { base, head } = read
  if (head === undefined) return []
  const before = parsed(base)
  const after = parsed(head)
  if (before === undefined || after === undefined) {
    return [{ text: `${file} is not gold skiair can read.`, refused: true }]
  }
  const unit = after.unit ?? file
  const was = new Map(entriesOf(before))
  const looks = entriesOf(after).flatMap(([look, entry]) => {
    const findings = gained(was.get(look)?.findings, entry?.findings)
    return findings.length === 0 ? [] : [{ look, by: entry?.by, findings }]
  })
  if (looks.length === 0) return []
  const bare = looks.filter(({ by }) => unsigned.has(by))
  const signed = looks.filter(({ by }) => !unsigned.has(by))
  const bys = [...new Set(signed.map(({ by }) => `"${by}"`))].join(", ")
  return [
    ...(signed.length === 0
      ? []
      : [
          {
            text: `${unit} gains findings in ${String(signed.length)} looks, accepted by ${bys}. ${summary(signed)}.`,
          },
        ]),
    ...(bare.length === 0
      ? []
      : [
          {
            text: `${unit} gains findings in ${String(bare.length)} looks with no reason in its gold. ${summary(bare)}. If the findings are intended, run pnpm skiair:accept ${unit} --by "<why they are intended>" and commit the gold; otherwise fix the drawing.`,
            refused: true,
          },
        ]),
  ]
}
