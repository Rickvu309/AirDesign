export const variantSuffix = ({ variant, defaultSample }) =>
  variant === undefined || defaultSample ? "" : `--${variant}`
export const sheetName = (sheet) => `${sheet.block}${variantSuffix(sheet)}`
export const imageOf = (sheet, style) => `${sheetName(sheet)}-${style}.png`
export const requiredFor = (sheet, rule) =>
  sheet.variant !== undefined &&
  (rule.variants?.includes(sheet.variant) || rule.variants?.includes(`${sheet.block}/${sheet.variant}`))
export const inapplicable = (answer) =>
  /\b(?:not applicable|(?:does|do|did) not apply|doesn['’]t apply|inapplicable|n\/a)\b/i.test(answer.evidence)

export const judgeText = (sheets) => `If any file named below is missing, stop and report it; do not answer.

# Block judge

${sheets
  .map((sheet) => {
    const { rules, styles } = sheet
    return `- **${sheetName(sheet)}**: Answer all ${rules.length} ${rules.length === 1 ? "rule" : "rules"} for each of its ${styles.length} ${styles.length === 1 ? "image" : "images"}: ${rules.length} x ${styles.length} answers.`
  })
  .join("\n")}

**Folder total: ${sheets.reduce((total, { rules, styles }) => total + rules.length * styles.length, 0)} answers.**

You check slide images against yes-or-no rules. This folder holds:

- \`images/\`, each a ${sheets[0].format === "standard" ? "1440" : "1920"} by 1080 slide that shows one block in one style, named \`<block>-<style>.png\` or \`<block>--<variant>-<style>.png\`;
- \`images.json\`, which names the sheet each image shows.
${sheets.some(({ companion }) => companion !== undefined) ? `\nSome slides also show content above the block, such as a chart above a callout box, because the block qualifies it. Judge only the block \`images.json\` names, and use the content above only for rules about where the block sits.\n` : ""}
Read only this file, \`images.json\` and the images.

View every image yourself and write every answer and its evidence yourself: no script may produce answers or templated evidence.

## What to do

1. Look at one image at a time and judge it on its own. Any image may break no rule, one rule or several.
2. Find the sheet in \`images.json\` and answer every rule listed for it below.
3. Answer "yes" when the image follows the rule and "no" when it breaks it. If a rule cannot apply, answer "n/a" and say what makes it inapplicable. For a rule marked Required for this variant, answer "yes" or "no". If the expected feature is missing, answer "no" and describe what is missing.
4. For each answer, write one line of evidence: what in the image made you answer that way.
5. Answer every rule for every image. Do not skip one and do not answer "unsure".

${sheets
  .map(
    (sheet) =>
      `## Rules for ${sheetName(sheet)}\n\n| Rule id | Question |\n|---|---|\n${sheet.rules.map((check) => `| \`${check.id}\` | ${check.rule}${requiredFor(sheet, check) ? " **Required for this variant.**" : ""} |`).join("\n")}`,
  )
  .join("\n\n")}

## Output

Write one JSON object, keyed by image and then by rule id, to the file you were asked for:

\`\`\`json
{ "${imageOf(sheets[0], sheets[0].styles[0])}": { "${sheets[0].rules[0].id}": { "answer": "yes", "evidence": "one line of what you saw" } } }
\`\`\`

Every answer is exactly \`"yes"\`, \`"no"\` or \`"n/a"\`, lower case.
`
