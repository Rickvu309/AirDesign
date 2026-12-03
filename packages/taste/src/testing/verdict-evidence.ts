import type { Check, Sheet } from "./cards.js"

const requiredForVariant = ({ block, variant }: Sheet, { variants }: Check): boolean =>
  variant !== undefined && (variants?.includes(variant) === true || variants?.includes(`${block}/${variant}`) === true)

export const conditionOf = (sheet: Sheet, rule: Check): string | undefined =>
  requiredForVariant(sheet, rule) ? undefined : rule.when

export const pixelTolerance = { channelDelta: 8, maxPercent: 0.1 }

export const imageHash = (value: unknown): value is string =>
  typeof value === "string" && /^sha256:[a-f0-9]{64}$/.test(value)

export type ImageDiff = {
  readonly judgedHash: string
  readonly freshHash: string
  readonly channelDelta: number
  readonly percentOverDelta: number
  readonly maxChannelDelta: number
}

export const validImageDiff = (diff: ImageDiff | undefined, freshHash: string | undefined): boolean =>
  diff !== undefined &&
  diff.freshHash === freshHash &&
  imageHash(diff.judgedHash) &&
  diff.channelDelta === pixelTolerance.channelDelta &&
  diff.percentOverDelta >= 0 &&
  diff.percentOverDelta <= pixelTolerance.maxPercent &&
  Number.isInteger(diff.maxChannelDelta) &&
  diff.maxChannelDelta >= 0 &&
  diff.maxChannelDelta <= 255

const styleQuestion =
  /\b(?:contrast|colou?rs?|background|legib\w*|readab\w*|font\w*|typeface|text size|spacing|gaps?|padding|align\w*|overlap\w*|fill\w*|stroke\w*|borders?|line weights?|shadows?)\b/i
const declaresInapplicable =
  /(?:(?:this |the )?rule (?:does not|doesn['’]t|cannot|can['’]t) apply\b|\b(?:is|are) not applicable\b|(?:^|[.,;:]\s*)(?:not applicable|inapplicable|n\/a)\b|\bnothing to (?:check|judge|key|explain)\b)/i
const declaresAbsent = /^(?:there (?:is|are) no|no)\s+(?!(?:one|two|single|pair)\b)[^.!?]+(?:[.!?]|$)/i
const asksForAbsence = /\b(?:free of|avoid\w*|omit\w*|without|no|unboxed)\b/i
const denial =
  /\b(?:no|none|neither|never|without|absent|missing|not (?:shown|drawn|present|used|included|a|an|any)|(?:does|do|is|are)(?: not|n['’]t) (?:show|draw|use|include|have|carry|appear|present)\w*)\b/i
const opensWithDenial = /^\s*(?:no|none|nothing|neither|there (?:is|are) no|not)\b/i
const ignored = new Set([
  "with",
  "from",
  "more",
  "only",
  "than",
  "shown",
  "uses",
  "used",
  "each",
  "that",
  "when",
  "where",
  "some",
])
const plurals: Readonly<Record<string, string>> = { axes: "axis", indices: "index", criteria: "criterion" }

const words = (text: string) => text.toLowerCase().match(/[a-z]+/g) ?? []
const tokens = (text: string) => text.toLowerCase().match(/[a-z]+|\d[\d.,%]*/g) ?? []
const stem = (word: string) => plurals[word] ?? word.replace(/(?:ing|ed|es|s)$/, "")
const mentions = (text: string, condition: string) => {
  const seen = new Set(words(text).map(stem))
  return words(condition).some((word) => word.length > 3 && !ignored.has(word) && seen.has(stem(word)))
}
const clausesOf = (evidence: string) =>
  evidence.split(/(?:[;:.!?](?:\s+|$)|,\s+|\s+(?:but|so|while|because|and)\s+)/i).filter((clause) => clause.trim())
const describesImage = (clause: string) =>
  !opensWithDenial.test(clause) && !declaresInapplicable.test(clause) && tokens(clause).length >= 5

function absenceOf(evidence: string, rule: Check, condition: string | undefined) {
  const clauses = clausesOf(evidence)
  const deniesCondition =
    condition !== undefined && clauses.some((clause) => denial.test(clause) && mentions(clause, condition))
  const claimsAbsence =
    declaresInapplicable.test(evidence) ||
    deniesCondition ||
    (condition === undefined && declaresAbsent.test(evidence) && !asksForAbsence.test(rule.rule))
  const showsAbsence =
    condition !== undefined &&
    mentions(evidence, condition) &&
    clauses.some((clause) => describesImage(clause) && !denial.test(clause))
  return { claimsAbsence, showsAbsence }
}

export function answerIssues(sheet: Sheet, rule: Check, answerAt: (style: string) => unknown, styles = sheet.styles) {
  const condition = conditionOf(sheet, rule)
  const validEvidence = styles.map((style) => {
    const given = answerAt(style)
    return typeof given === "object" && given !== null && "evidence" in given && typeof given.evidence === "string"
      ? given.evidence.trim()
      : ""
  })
  const repeated =
    styles.length > 1 &&
    styles.length === sheet.styles.length &&
    styleQuestion.test(rule.rule) &&
    validEvidence[0] !== "" &&
    validEvidence.every((evidence) => evidence === validEvidence[0])
  return styles.map((style, index) => {
    const given = answerAt(style)
    if (typeof given !== "object" || given === null || !("answer" in given)) return ["missing-answer"]
    const { answer } = given
    if (answer !== "yes" && answer !== "no" && answer !== "n/a") return ["invalid-answer"]
    const evidence = validEvidence[index] ?? ""
    const issues: string[] = []
    const { claimsAbsence, showsAbsence } = absenceOf(evidence, rule, condition)
    if (evidence === "") issues.push("blank-evidence")
    if (answer === "n/a" && condition === undefined) issues.push("applicable-na")
    if (answer === "n/a" && condition !== undefined && evidence !== "" && !showsAbsence)
      issues.push("absence-evidence-required")
    if (answer === "yes" && claimsAbsence) issues.push("absence-evidence")
    if (answer !== "n/a" && repeated) issues.push("repeated-evidence")
    return issues
  })
}

const styleWords = new Set([
  ...["clinical", "consulting", "editorial", "midnight", "neutral", "technical"],
  ...["white", "black", "grey", "gray", "blue", "navy", "red", "green", "yellow", "orange", "purple", "pink"],
  ...["brown", "beige", "cream", "teal", "cyan", "magenta", "violet", "lavender", "periwinkle", "slate"],
  ...["charcoal", "ivory", "tan", "terracotta", "rust", "sky", "steel", "gold", "amber", "indigo", "coral"],
  ...["off", "dark", "light", "pale", "deep", "bright", "muted", "warm", "cool", "soft", "greyish", "bluish"],
])

const templateOf = (image: string, evidence: string) => {
  const own = new Set(
    image
      .replace(/\.png$/, "")
      .toLowerCase()
      .split(/[^a-z0-9%]+/),
  )
  return (evidence.toLowerCase().match(/[a-z0-9%]+/g) ?? [])
    .filter((word) => !styleWords.has(word) && !own.has(word))
    .join(" ")
}

export function templatedEvidence(
  answers: Readonly<Record<string, Readonly<Record<string, unknown>>>>,
  ruleOf: (image: string, id: string) => Pick<Check, "rule"> | undefined,
) {
  const byTemplate = new Map<string, { image: string; rule: string }[]>()
  for (const [image, rules] of Object.entries(answers))
    for (const [rule, given] of Object.entries(rules)) {
      if (typeof given !== "object" || given === null || !("evidence" in given) || typeof given.evidence !== "string")
        continue
      const question = ruleOf(image, rule)?.rule
      if ("answer" in given && given.answer !== "n/a" && question !== undefined && !styleQuestion.test(question))
        continue
      const template = templateOf(image, given.evidence)
      if (template === "") continue
      byTemplate.set(template, [...(byTemplate.get(template) ?? []), { image, rule }])
    }
  return [...byTemplate.values()].filter((found) => new Set(found.map(({ image }) => image)).size > 1).flat()
}
