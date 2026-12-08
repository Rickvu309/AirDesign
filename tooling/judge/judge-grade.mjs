import { createHash, randomBytes } from "node:crypto"
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs"
import path from "node:path"

import { commitFolder } from "./judge-folder.mjs"
import { pairImage, plantedImage } from "./judge-images.mjs"
import { assertJudgeVendor } from "./judge-models.mjs"
import { pngHash, readJson, replaceJson, writeJson } from "./judge-record.mjs"

const grades = ["Weak", "Close", "Ready"]
const judges = ["anthropic", "openai", "xai"]
const fallbacks = { google: "gemini-4-neon-xhigh", tencent: "hy4-flash-free" }
const vendors = [...judges, ...Object.keys(fallbacks)]
const sides = ["left", "right"]
const maxImages = 30
const plantCount = 4
const hash = (text) => createHash("sha256").update(text).digest("hex")
const newSeed = () => randomBytes(24).toString("hex")

export function blindBatches(subjects, { seed = newSeed(), anchors = 0 } = {}) {
  let serial = 0
  const random = () => hash(JSON.stringify([seed, serial++]))
  const shuffled = (items) =>
    items
      .map((item) => [random(), item])
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, item]) => item)
  const batches = []
  let pending = []
  const overhead = anchors + plantCount * 2
  let used = overhead
  for (const subject of shuffled(subjects)) {
    if (![1, 2].includes(subject.images) || overhead + subject.images > maxImages)
      throw new Error("The subject exceeds the batch image budget.")
    if (used + subject.images > maxImages) {
      batches.push(pending)
      pending = []
      used = overhead
    }
    pending.push({ subject, images: subject.images })
    used += subject.images
  }
  if (pending.length) batches.push(pending)
  return batches.map((batch) =>
    shuffled([...batch, ...Array.from({ length: plantCount }, (_, index) => ({ plant: true, index, images: 2 }))]).map(
      (entry) => ({ ...entry, id: random().slice(0, 12), preferred: sides[parseInt(random()[0], 16) % 2] }),
    ),
  )
}

export function majorityGrade(votes) {
  return (
    grades.find((grade) => votes.filter((vote) => vote === grade).length >= 2) ??
    (votes.length >= 2 ? "Close" : undefined)
  )
}

export function countedJudges(passed) {
  const counted = judges.filter((vendor) => passed.has(vendor))
  const fallback = Object.keys(fallbacks).find((vendor) => passed.has(vendor))
  if (!passed.has("xai") && fallback !== undefined) counted.push(fallback)
  return counted.map((vendor) => passed.get(vendor))
}

export const plantedPass = (wrong, total) => total > 0 && wrong * 10 <= total

export function compareResult(subjects) {
  let incomplete = false
  for (const { kind, votes } of subjects) {
    const preferred = votes.filter(({ prefer }) => prefer === "after").length
    const unseen = kind === "block" && votes.length > 0 && votes.every(({ prefer }) => prefer === "same")
    if (!unseen) {
      if (preferred + (3 - votes.length) < 2) return "fail"
      if (preferred < 2) incomplete = true
    } else if (votes.length < 2) incomplete = true
    if (kind !== "block") continue
    const before = majorityGrade(votes.map((vote) => vote.before))
    const after = majorityGrade(votes.map((vote) => vote.after))
    if (before === undefined || after === undefined) incomplete = true
    else if (grades.indexOf(after) < grades.indexOf(before)) return "fail"
  }
  return incomplete || subjects.length === 0 ? "incomplete" : "pass"
}

const orderFile = "order.json"

export function readOrder(folder) {
  const { order, digest } = readJson(path.join(folder, orderFile))
  if (digest !== hash(JSON.stringify(order))) throw new Error(`${folder}: the frozen order was edited.`)
  return order
}

export function freezeOrder(folder, order) {
  mkdirSync(folder, { recursive: true })
  const file = path.join(folder, orderFile)
  if (existsSync(file)) {
    if (JSON.stringify(readOrder(folder)) !== JSON.stringify(order))
      throw new Error(`${folder}: the frozen order differs.`)
  } else {
    writeFileSync(file, JSON.stringify({ order, digest: hash(JSON.stringify(order)) }, null, 2) + "\n", { flag: "wx" })
  }
}

const anchorNames = ["sheet-ready.png", "sheet-close.png", "sheet-weak.png", "sheet-pendev.png"]

export function anchorsAt(folder) {
  const anchors = anchorNames.slice(0, 3).map((name) => path.join(folder, name))
  const optional = path.join(folder, anchorNames.at(-1))
  if (existsSync(optional)) anchors.push(optional)
  for (const file of anchors) if (!existsSync(file)) throw new Error(`Missing anchor ${file}.`)
  return anchors
}

function judgeInstructions(mode, entries, anchors) {
  const example = {
    ...(mode === "grade"
      ? { "single-image-id": { grade: "Ready", evidence: "One concrete detail you observed" } }
      : {}),
    "side-by-side-image-id": {
      prefer: "left",
      left: "Ready",
      right: "Close",
      evidence: "One concrete detail distinguishing the two sides",
    },
  }
  return `# Blind ${mode === "grade" ? "grading" : "comparison"}

Read this file and open the images it lists. Write one line of concrete visual evidence while each image is in view. Write every answer yourself. Do not generate answers or evidence with scripts, templates or another agent. Do not read other answers, source files, manifests or other batches.

${anchors.length ? "Read sheet-ready.png, sheet-close.png, and sheet-weak.png first as examples of the three grades. If present, sheet-pendev.png is another Ready anchor.\n\n" : ""}Use Ready for clear hierarchy, controlled spacing and alignment, and a polished drawing at the size shown. Use Close for a readable drawing that needs a specific visual fix. Use Weak for a drawing with a serious legibility, hierarchy or composition problem.

For a single image, give a grade of Ready, Close or Weak. For each side-by-side image, choose the stronger side (left or right) and grade both sides independently, even if their grades agree. Describe the visible difference in one line of evidence.${mode === "compare" ? ' If you see no difference between the two sides, answer "same" for prefer and say so in the evidence; never guess a side.' : ""}

${entries.map(({ id }) => `- [${id}](images/${id}.png)`).join("\n")}

Save a JSON file named for your model in this batch folder. Use the image IDs as keys and the example below for the answer fields.

\`\`\`json
${JSON.stringify(example, null, 2)}
\`\`\`
`
}

export async function writeBlindFolder(
  folder,
  { mode, subjects, anchors = [], reference, order, current, revisions, seed = newSeed() },
) {
  if (subjects.length === 0) throw new Error("No images to judge.")
  const batches = blindBatches(subjects, { seed, anchors: anchors.length })
  await commitFolder(folder, (partial) => {
    const required = ["manifest.json"]
    const manifest = {
      mode,
      folder: path.join(realpathSync(path.dirname(folder)), path.basename(folder)),
      revisions,
      seed,
      current,
      batches: [],
    }
    if (order) {
      freezeOrder(partial, order)
      manifest.orderHash = pngHash(path.join(partial, orderFile))
      required.push(orderFile)
    }
    const referencePng = readFileSync(reference)
    const plants = Array.from({ length: plantCount }, (_, index) => plantedImage(referencePng, index))
    batches.forEach((entries, index) => {
      const name = `batch-${String(index + 1).padStart(2, "0")}`
      const here = path.join(partial, name)
      const imageDir = path.join(here, "images")
      mkdirSync(imageDir, { recursive: true })
      const hashes = {}
      const save = (relative, write) => {
        const file = path.join(here, relative)
        write(file)
        hashes[relative] = pngHash(file)
        required.push(path.join(name, relative))
      }
      for (const anchor of anchors) save(path.basename(anchor), (file) => copyFileSync(anchor, file))
      save("judge.md", (file) => writeFileSync(file, judgeInstructions(mode, entries, anchors)))
      const rows = entries.map(({ id, subject, plant, index, preferred, images }) => {
        save(`images/${id}.png`, (file) => {
          if (images === 1) return copyFileSync(subject.file, file)
          const first = plant ? referencePng : readFileSync(subject.after)
          const second = plant ? plants[index] : readFileSync(subject.before)
          writeFileSync(file, pairImage(...(preferred === "left" ? [first, second] : [second, first])))
        })
        return plant
          ? { id, correct: preferred }
          : { id, kind: subject.kind, name: subject.name, ...(images === 2 ? { after: preferred } : {}) }
      })
      manifest.batches.push({ name, hashes, rows })
    })
    writeJson(path.join(partial, "manifest.json"), manifest)
    return required
  })
}

function openBlind(folder) {
  const manifest = readJson(path.join(folder, "manifest.json"))
  if (!["grade", "compare"].includes(manifest.mode) || manifest.folder !== realpathSync(folder))
    throw new Error(`${folder}: use the original blind judge folder.`)
  if (manifest.orderHash !== undefined && manifest.orderHash !== pngHash(path.join(folder, orderFile)))
    throw new Error(`${folder}: the frozen order was edited.`)
  for (const { name, hashes } of manifest.batches)
    for (const [file, expected] of Object.entries(hashes))
      if (pngHash(path.join(folder, name, file)) !== expected) throw new Error(`${name}/${file} was changed.`)
  return manifest
}

const verdictFile = (folder, batch, vendor) => path.join(folder, "grades", batch, `${vendor}.json`)

export function recordGrades(folder, answersFile, { vendor, model, templatedEvidence }) {
  assertJudgeVendor({ vendor, model }, { recording: true })
  if (!vendors.includes(vendor) || (vendor in fallbacks && model !== fallbacks[vendor]))
    throw new Error(
      "Use Claude (anthropic), Codex (openai), Grok (xai), or in place of Grok Neon (google) or Hy4 (tencent).",
    )
  const manifest = openBlind(folder)
  const source = realpathSync(answersFile)
  const batch = manifest.batches.find(({ name }) => path.dirname(source) === path.join(manifest.folder, name))
  if (!batch) throw new Error("Save the answers directly in the original batch folder.")
  const answers = readJson(source)
  if (
    !answers ||
    typeof answers !== "object" ||
    Array.isArray(answers) ||
    Object.keys(answers).length !== batch.rows.length
  )
    throw new Error(`${batch.name}: answer every image exactly once.`)
  const evidence = {}
  for (const { id, correct, after } of batch.rows) {
    const answer = answers[id]
    const line = answer?.evidence
    if (
      typeof line !== "string" ||
      line.trim().split(/\s+/).length < 3 ||
      /[\r\n]/.test(line.trim()) ||
      line === "One concrete detail you observed" ||
      line === "One concrete detail distinguishing the two sides"
    )
      throw new Error(`${id}: give one line of concrete evidence.`)
    if (correct || after) {
      const choices = after ? [...sides, "same"] : sides
      if (!choices.includes(answer.prefer) || !grades.includes(answer.left) || !grades.includes(answer.right))
        throw new Error(`${id}: choose ${after ? "left, right or same" : "left or right"} and grade both sides.`)
    } else if (!grades.includes(answer.grade)) throw new Error(`${id}: grade Ready, Close or Weak.`)
    evidence[id] = { grade: { evidence: line } }
  }
  const repeats = templatedEvidence(evidence, () => undefined)
  if (repeats.length) throw new Error(`Repeated evidence for ${repeats.map(({ image }) => image).join(", ")}.`)
  const file = verdictFile(folder, batch.name, vendor)
  mkdirSync(path.dirname(file), { recursive: true })
  replaceJson(file, { vendor, model, batch: batch.name, binding: hash(JSON.stringify(batch)), answers })
  return file
}

export function tally(folder) {
  const manifest = openBlind(folder)
  const subjects = []
  const dropped = []
  for (const batch of manifest.batches) {
    const controls = batch.rows.filter(({ correct }) => correct)
    const passed = new Map()
    for (const vendor of vendors) {
      const file = verdictFile(folder, batch.name, vendor)
      if (!existsSync(file)) continue
      const { answers, binding } = readJson(file)
      if (binding !== hash(JSON.stringify(batch))) throw new Error(`${file}: answers belong to another batch.`)
      const wrong = controls.filter(({ id, correct }) => answers[id].prefer !== correct).length
      if (plantedPass(wrong, controls.length)) passed.set(vendor, answers)
      else dropped.push(`${batch.name} ${vendor} (${wrong}/${controls.length} planted pairs wrong)`)
    }
    const accepted = countedJudges(passed)
    for (const { id, kind, name, after, correct } of batch.rows) {
      if (correct) continue
      const votes = accepted.map((answers) => answers[id])
      if (manifest.mode === "grade")
        subjects.push({ kind, name, grade: majorityGrade(votes.map(({ grade }) => grade)) })
      else
        subjects.push({
          kind,
          name,
          votes: votes.map((vote) => ({
            prefer: vote.prefer === "same" ? "same" : vote.prefer === after ? "after" : "before",
            before: vote[sides.find((side) => side !== after)],
            after: vote[after],
          })),
        })
    }
  }
  const lines = dropped.map((line) => `Dropped ${line}`)
  if (manifest.mode === "compare") {
    for (const { kind, name, votes } of subjects)
      lines.push(
        `${kind} ${name}\t${compareResult([{ kind, votes }])}\t${votes.filter(({ prefer }) => prefer === "after").length}/3 prefer after`,
      )
    const result = compareResult(subjects)
    return { lines: [...lines, result], result }
  }
  const order = readOrder(folder)
  const bySubject = new Map(subjects.map(({ kind, name, grade }) => [`${kind}/${name}`, grade]))
  for (const [kind, active] of Object.entries(manifest.current)) {
    const frozen = order[kind]
    const names = [
      ...frozen.filter((name) => active.includes(name)),
      ...active.filter((name) => !frozen.includes(name)),
    ]
    let ready = 0
    lines.push(kind === "part" ? "Parts" : "Blocks")
    for (const name of names) {
      const grade = bySubject.get(`${kind}/${name}`)
      if (grade === "Ready") ready++
      lines.push(`${name}\t${grade ?? "Pending"}`)
    }
    lines.push(`${ready} / ${names.length} Ready ${kind === "part" ? "parts" : "blocks"}`)
  }
  return { lines }
}
