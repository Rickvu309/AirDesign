import { randomInt } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { PNG } from "pngjs"
import { briefText } from "./briefs.mjs"
import { armRuns, newFolder, readJson, writeJson } from "./files.mjs"

function shuffle(items) {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1)
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}

function pairImage(left, right, dest) {
  const gap = 18
  const sheet = new PNG({ width: left.width + right.width + gap, height: Math.max(left.height, right.height) })
  sheet.data.fill(255)
  PNG.bitblt(left, sheet, 0, 0, left.width, left.height, 0, 0)
  PNG.bitblt(right, sheet, 0, 0, right.width, right.height, left.width + gap, 0)
  writeFileSync(dest, PNG.sync.write(sheet))
}

const preferencePrompt = `You're reviewing paired slide decks. Each image has a left deck and a right deck, divided by a white gutter. Within each deck, read left to right across three columns, then down. Empty last-row cells are padding.

Read the brief before reviewing a pair. Use both halves of the image. Decide which deck you'd put in front of the audience named in the brief. Weigh how well it answers the brief and uses its evidence, how clearly the slide sequence tells the story, how readable the exhibits are, and how consistently the layout and type support the content. Penalize missing or misleading material, awkward hierarchy and unreadable slides. Choose tie if you'd be equally happy with either. Judge pairs independently.

Return a JSON array using one entry per pair. Replace the example pair ID and choose left, right, or tie for the verdict:
`

const actionTitlePrompt = `Review action titles on each half of these Consulting deck images. Read the slides left to right across three columns, then down. Empty last-row cells are padding. Slide numbering starts at 1 on each side.

Count a slide only when its main title is one sentence that states the assertion the slide makes. A category ("Regional results"), an open question, a fragment with no claim, and a missing or unreadable title do not qualify. A title may omit terminal punctuation. For example, "West service improved following the pilot" qualifies and "West pilot results" does not. Evaluate every slide, including covers and section dividers.

Return a JSON array with one entry per listed pair. Replace the example ID and list the slide numbers that qualify on each side:
`

function judgeFiles(folder, packet, listed) {
  const sections = listed.map(({ pair, brief }) => `## ${pair}\n\n${briefText(brief)}`).join("\n\n")
  const example = (value) => `\n\`\`\`json\n${JSON.stringify([value])}\n\`\`\`\n\n`
  writeFileSync(
    path.join(folder, "judge-preference.md"),
    preferencePrompt + example({ packet, pair: "pair-00", choice: "left" }) + sections + "\n",
  )
  const consulting = listed.filter(({ brief }) => ["warehouse-review", "support-capacity"].includes(brief))
  writeFileSync(
    path.join(folder, "judge-action-titles.md"),
    actionTitlePrompt +
      example({ packet, pair: "pair-00", left: [1, 3, 4], right: [2, 3] }) +
      (consulting.length > 0
        ? consulting.map(({ pair }) => `- ${pair}`).join("\n")
        : "There are no consulting pairs in this packet.") +
      "\n",
  )
}

export function blindPairs(left, right, out) {
  const armFolders = [left, right]
  const arms = armFolders.map((folder) => readJson(path.join(folder, "arm.json")).arm)
  const [a, b] = armFolders.map(armRuns)
  if (
    a.length === 0 ||
    a.length !== b.length ||
    a.some((run, i) => run.brief !== b[i].brief || run.sample !== b[i].sample)
  ) {
    throw new Error("Arms must contain the same brief IDs and sample numbers")
  }
  if (arms[0] === arms[1]) throw new Error("Use distinct arm labels")
  newFolder(out)
  const packets = [1, 2].map((packet) => {
    const folder = path.join(out, `packet-${packet}`)
    mkdirSync(folder)
    return { packet, folder, pairs: [] }
  })

  const byBrief = Map.groupBy(
    a.map((run, index) => [run, b[index]]),
    ([run]) => run.brief,
  )
  const ordered = shuffle(
    [...byBrief.values()].flatMap((group) => {
      const firstLeft = randomInt(2)
      return shuffle(group).map((runs, index) => ({ runs, leftArm: (firstLeft + index) % 2 }))
    }),
  )
  for (const [index, { runs, leftArm }] of ordered.entries()) {
    const pair = `pair-${String(index + 1).padStart(2, "0")}`
    const images = runs.map(({ dir }) => PNG.sync.read(readFileSync(path.join(dir, "contact.png"))))
    for (const packet of packets) {
      const left = packet.packet === 1 ? leftArm : 1 - leftArm
      const right = 1 - left
      pairImage(images[left], images[right], path.join(packet.folder, `${pair}.png`))
      packet.pairs.push({
        pair,
        brief: runs[0].brief,
        sample: runs[0].sample,
        left,
        right,
        slideCounts: runs.map(({ slides }) => slides.length),
      })
    }
  }
  for (const { packet, folder, pairs } of packets) judgeFiles(folder, packet, pairs)
  writeJson(path.join(out, "key.json"), { arms, packets: packets.map(({ packet, pairs }) => ({ packet, pairs })) })
}
