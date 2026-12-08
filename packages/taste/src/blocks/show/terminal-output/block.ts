import { BlockPropertyError, filled, text, counts } from "../../../block-props.js"
import { codeLines } from "../../../code-property.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { flat } from "../../../families/graphs/network.js"
import { columnFrame, originBox } from "../../../block-tree.js"

const limits = counts({ input: 2, output: 12, columns: 64 })
const rootRow = "/dev/sda1       90% /"
const advice = "Use a relevant excerpt or a separate slide. Use api-example to pair an HTTP request with its response."
const refuse = (field: string, reason: string): never => {
  throw new BlockPropertyError(field, `terminal-output: ${field}: ${reason}. ${advice}`)
}

export const terminalOutput = defineBlock({
  name: "terminal-output",
  evidence: ["Code, an API exchange or command output"],
  purpose: "Show a shell command, its output, and the value to copy or check.",
  guidance:
    "Supply one shell command without a prompt, using a backslash and four-space indentation for a continuation. Use up to two input lines and twelve output lines. Keep column spacing and headers in the output. Mark skipped output with three periods on a line by themselves. Set output to empty only for a command that produces no output. For a placeholder, supply its uppercase token in placeholder and explain it in placeholderMeaning. Say what to check or copy in check and use focus to highlight the matching output line.",
  layout: "sequence",
  minimum: { w: "{sizing.terminalOutput.minimum.w}", h: "{sizing.terminalOutput.minimum.h}" },
  advice,
  props: {
    heading: filled("The root filesystem is 90% full"),
    command: text("df --output=source,pcent,target", "one shell command without a prompt"),
    output: text(
      [
        "Filesystem     Use% Mounted on",
        "...",
        rootRow,
        "tmpfs            1% /dev/shm",
        "tmpfs            0% /run/lock",
        "/dev/sda16      15% /boot",
        "/dev/sda15       6% /boot/efi",
        "tmpfs            1% /run/user/1000",
      ].join("\n"),
    ),
    focus: text(rootRow, "the literal output line to highlight, or empty for plain output"),
    placeholder: text(""),
    placeholderMeaning: text(""),
    check: filled("Check Use% on the row mounted at /."),
  },
  variants: [],
  build: ({ heading, command, output, focus, placeholder, placeholderMeaning, check }, kit) => {
    const input = codeLines(command)
    if (input.length > limits.input || input.some((line) => line.trim() === "" || /^\s*\$\s/u.test(line)))
      refuse("command", "give one command on up to two lines without shell prompts")
    if (
      input.some((line, at) => line.endsWith(" \\") !== at < input.length - 1) ||
      input.slice(1).some((line) => !/^ {4}\S/u.test(line))
    )
      refuse("command", "end the first line with a space and a continuation backslash, then indent four spaces")
    const transcript = input.map((line) => `$ ${line}`)
    if (transcript.some((line) => [...line].length > limits.columns))
      refuse("command", "break the command at a shell boundary within 64 columns")
    const stdout = codeLines(output)
    if (stdout.length > limits.output || stdout.some((line) => [...line].length > limits.columns))
      refuse("output", "show up to twelve lines within 64 columns, keeping values and headers whole")
    if (stdout.some((line) => line.trim() === "…"))
      refuse("output", "mark omitted lines with three periods on a line by themselves")
    if (
      placeholder !== "" &&
      (!/^[A-Z][A-Z_0-9]*$/u.test(placeholder) || !command.split(/[^\w]+/u).includes(placeholder))
    )
      refuse("placeholder", "name an uppercase placeholder token that appears in the command")
    if ((placeholder !== "") !== filled("").accepts(placeholderMeaning))
      refuse("placeholderMeaning", "supply a one-line explanation with a placeholder, or leave both fields empty")

    const focusedLine = codeLines(focus).join("\n").trim()
    const focused = focusedLine === "" ? -1 : stdout.findIndex((line) => line.trim() === focusedLine)

    return columnFrame(
      "Terminal output",
      {
        box: originBox("{layout.region.terminalOutput.w}", "{layout.region.terminalOutput.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{space.100}",
        padding: flat,
      },
      [
        kit.part("header", { name: "Heading", text: heading, size: "regular" }),
        kit.part(
          "panel",
          { name: "Command panel", title: "", density: "compact" },
          {
            children: [
              kit.part("code-snippet", {
                name: "Input",
                code: transcript.join("\n"),
                density: "compact",
                numbers: "hide",
              }),
            ],
          },
        ),
        ...(placeholder === ""
          ? []
          : [
              kit.part("code-mark", {
                name: "Placeholder",
                before: "Replace ",
                code: placeholder,
                after: ` with ${placeholderMeaning}.`,
              }),
            ]),
        kit.part("label", {
          name: "Output cue",
          text: output.trim() === "" ? "The command produces no output." : "The output is similar to the following:",
          size: "caption",
          emphasis: "muted",
        }),
        ...(output.trim() === ""
          ? []
          : [
              kit.part(
                "panel",
                { name: "Output panel", title: "", density: "compact" },
                {
                  sizing: { w: "hug", h: "hug", maxW: "{layout.region.terminalOutput.w}" },
                  children: [
                    kit.part("code-snippet", {
                      name: "Output",
                      code: output,
                      density: "compact",
                      numbers: "hide",
                      highlight: focused === -1 ? null : focused + 1,
                    }),
                  ],
                },
              ),
            ]),
        kit.part("label", { name: "Check", text: check, size: "caption" }),
      ],
    )
  },
})
