export const variantSuffix = ({ variant, defaultSample }) =>
  variant === undefined || defaultSample ? "" : `--${variant}`
export const sheetName = (sheet) => `${sheet.block}${variantSuffix(sheet)}`
export const imageOf = (sheet, style) => `${sheetName(sheet)}-${style}.png`

export function requested(sheet, asks = undefined) {
  const byId = new Map(sheet.rules.map((rule) => [rule.id, rule]))
  const styles = asks === undefined ? sheet.styles : Object.keys(asks)
  if (styles.length === 0) throw new Error(`${sheetName(sheet)} has no requested images.`)
  return styles.map((style) => {
    if (!sheet.styles.includes(style)) throw new Error(`Unknown image style ${style} for ${sheetName(sheet)}.`)
    if (asks === undefined) return [style, sheet.rules]
    const ids = asks[style]
    if (!Array.isArray(ids) || ids.length === 0 || new Set(ids).size !== ids.length)
      throw new Error(`${imageOf(sheet, style)} needs a nonempty list of distinct rule ids.`)
    return [
      style,
      ids.map((id) => {
        const rule = byId.get(id)
        if (!rule) throw new Error(`${imageOf(sheet, style)} has no checklist rule ${id}.`)
        return rule
      }),
    ]
  })
}

export const selfCheckHeading = "\n## Self-check before you report\n"

export const selfCheck = ({ repo }) => `${selfCheckHeading}
Before reporting, save your answers as \`answers.json\` in the folder that holds this file, then run the recorder's dry run from the folder that holds this file:

\`\`\`sh
node ${repo}/tooling/judge/judge-blocks.mjs record . answers.json --vendor <vendor> --model <model> --dry-run
\`\`\`

Re-view the image and rewrite by hand every refused answer until the dry run reports 0 refused. Write no script that writes answers or evidence. Your report must include the dry run's final summary line.
`

export function judgeText(sheets, conditionOf, judged) {
  const requests = sheets.map((sheet) => ({ sheet, images: requested(sheet, sheet.asks) }))
  const total = requests.reduce(
    (sum, { images }) => sum + images.reduce((count, [, rules]) => count + rules.length, 0),
    0,
  )
  const [style, rules] = requests[0].images[0]
  return `If any file named below is missing, stop and report it; do not answer.

# Block judge

${requests
  .map(
    ({ sheet, images }) =>
      `- **${sheetName(sheet)}** has ${images.length} images and ${images.reduce((sum, [, rules]) => sum + rules.length, 0)} requested answers.`,
  )
  .join("\n")}

**Folder total: ${total} answers.**

The \`images/\` folder contains a slide for each requested block and style. \`images.json\` names the sheet each image shows.
${sheets.some(({ companion }) => companion !== undefined) ? `\nSome slides also show content above the block, such as a chart above a callout box, because the block qualifies it. Judge only the block \`images.json\` names, and use the content above only for rules about where the block sits.\n` : ""}
Read only this file, \`images.json\` and the images.

View each image yourself. Write each answer and its evidence yourself. Answer only the rule ids requested for that image.

1. Answer "yes" when the image follows the rule and "no" when it breaks it. If a rule expects a feature the image omits, answer "no" and describe the missing feature.
2. Answer "n/a" only on a rule marked **Only with**, and only when the image lacks that condition. Name the absent condition and give at least one detail of what this image shows instead, for example "No stacked bars: two grouped navy and sky bars per state." A bare denial such as "No stacked bars." is refused. Every unmarked rule takes "yes" or "no".
3. Never answer "yes" because the rule's subject is missing. A "yes" describes what the image shows that follows the rule.
4. Give a concrete observation for every answer. For visual rules, describe the actual treatment in that image. Write evidence specific to this image: repeating the same evidence across images, with only the style or colour words changed, is refused.

${requests
  .map(({ sheet, images }) => {
    const byRule = new Map()
    for (const [style, rules] of images)
      for (const rule of rules) {
        if (!byRule.has(rule.id)) byRule.set(rule.id, { rule, images: [] })
        byRule.get(rule.id).images.push(imageOf(sheet, style))
      }
    const markers =
      sheet.itemOrder === undefined
        ? ""
        : `List markers on ${sheet.block} are ${sheet.itemOrder.kind}: ${sheet.itemOrder.reason}\n\n`
    const labels = sheet.labelContext === undefined ? "" : `${sheet.labelContext}\n\n`
    return `## Rules for ${sheetName(sheet)}\n\n${markers}${labels}| Rule id | Question | Answer for these images |\n|---|---|---|\n${[
      ...byRule.values(),
    ]
      .map(
        ({ rule, images }) =>
          `| \`${rule.id}\` | ${rule.rule}${conditionOf(sheet, rule) === undefined ? "" : ` **Only with ${conditionOf(sheet, rule)}.**`} | ${images.map((image) => `\`${image}\``).join(", ")} |`,
      )
      .join("\n")}`
  })
  .join("\n\n")}

## Output

Write one JSON object, keyed by image and then by rule id, to the file you were asked for:

\`\`\`json
{ "${imageOf(sheets[0], style)}": { "${rules[0].id}": { "answer": "yes", "evidence": "one line of what you saw" } } }
\`\`\`

Every answer is exactly \`"yes"\`, \`"no"\` or \`"n/a"\`, lower case.
${judged === undefined ? "" : selfCheck(judged)}`
}
