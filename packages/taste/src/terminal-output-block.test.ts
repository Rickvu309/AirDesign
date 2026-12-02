import { expect, it } from "vitest"
import { block, formats, styles } from "./index.js"
import { layersOf } from "./testing/layers.js"
import { terminalOutput } from "./testing/measures/terminal-output.js"

const { theme } = styles[0]!
const format = formats[0]!
const draw = (props: object = {}) => block("terminal-output", props, { theme, size: format.size })

it("separates the literal command and its checked result", () => {
  const layers = layersOf("terminal-output", theme, format)
  const named = (name: string) => layers.find((layer) => layer.name === name)
  expect(named("Input line 1 text")?.chars).toBe("$ df --output=source,pcent,target --exclude-type=FILESYSTEM_TYPE")
  expect(named("Placeholder")?.chars).toBe(
    "Replace FILESYSTEM_TYPE with the filesystem type to hide, such as squashfs.",
  )
  expect(named("Placeholder")?.box.y).toBeGreaterThan(named("Input")!.box.y)
  expect(named("Placeholder")?.box.y).toBeLessThan(named("Output cue")!.box.y)
  expect(named("Output line 1 text")?.chars).toBe("Filesystem     Use% Mounted on")
  expect(named("Output line 2 text")?.chars).toBe("...")
  expect(named("Output line 3 text")?.chars).toMatch(/90% \/$/u)
  expect(named("Output cue")?.box.y).toBeGreaterThan(named("Input")!.box.y)
  expect(terminalOutput["terminal-output-transcript-gap"](layers)[0]).toBeGreaterThanOrEqual(1.2)
})

it("supports continuations, placeholder explanations, explicit silence and twelve output lines", () => {
  const command = ["git rev-parse \\", "    PROJECT_REF"].join("\n")
  expect(() =>
    draw({ command, placeholder: "PROJECT_REF", placeholderMeaning: "a local branch name", output: "" }),
  ).not.toThrow()
  const output = [...Array.from({ length: 11 }, () => "7bf652704553"), "..."].join("\n")
  expect(() =>
    draw({ command, output, placeholder: "PROJECT_REF", placeholderMeaning: "a local branch name" }),
  ).not.toThrow()
  expect(() => draw({ output: [output, "..."].join("\n") })).toThrow(/output.*relevant excerpt/i)
  expect(() => draw({ output: "…" })).toThrow(/output.*three periods/i)
  expect(() => draw({ command: "git rev-parse\n    HEAD" })).toThrow(/command.*continuation/i)
  expect(() => draw({ command, placeholder: "PROJECT_REF" })).toThrow(/placeholderMeaning/i)
})
