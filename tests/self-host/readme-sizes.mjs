import { readFileSync } from "node:fs"

const units = { B: 1e-6, KiB: 1024 / 1e6, MiB: 1.048576, GiB: 1073.741824, kB: 1e-3, MB: 1, GB: 1000 }

export function memoryMegabytes(stats) {
  return stats
    .split("\n")
    .map((line) => /\s([0-9.]+)(B|KiB|MiB|GiB|kB|MB|GB)\s*\//.exec(line))
    .filter((match) => match !== null)
    .reduce((sum, [, amount, unit]) => sum + Number(amount) * units[unit], 0)
}

export function readmeSizes(readme) {
  const image = /The image is about ([0-9,]+) MB/.exec(readme)
  const memory = /use about ([0-9,]+) MB of memory/.exec(readme)
  if (image === null || memory === null) return undefined
  return { image: Number(image[1].replaceAll(",", "")), memory: Number(memory[1].replaceAll(",", "")) }
}

const within = (said, measured) => measured <= said * 1.2 && measured * 1.5 >= said

export function sizesVerdict(readme, measured) {
  const said = readmeSizes(readme)
  if (said === undefined)
    return { ok: false, line: "the README no longer says how large the image is and how much memory it uses" }
  const line = `The README says the image is about ${String(said.image)} MB and the app and its database use about ${String(said.memory)} MB of memory; the walk measured ${measured.image.toFixed(0)} MB and ${measured.memory.toFixed(0)} MB.`
  if (!within(said.image, measured.image) || !within(said.memory, measured.memory))
    return {
      ok: false,
      line: `${line} A figure is more than a fifth under what the walk measured or more than half over it: correct it in the README.`,
    }
  return { ok: true, line }
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [command, image, memory] = process.argv.slice(2)
  const input = readFileSync(0, "utf8")
  if (command === "memory") process.stdout.write(`${memoryMegabytes(input).toFixed(1)}\n`)
  else {
    const verdict = sizesVerdict(input, { image: Number(image), memory: Number(memory) })
    process.stdout.write(`${verdict.line}\n`)
    process.exitCode = verdict.ok ? 0 : 1
  }
}
