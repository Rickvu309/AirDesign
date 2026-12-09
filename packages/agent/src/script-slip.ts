import { Script } from "node:vm"

const quotedChars = 80

const joined: Readonly<Record<string, string>> = { "(": "a call on", "[": "an index into" }

const endsValue = /[\w$)\]"'`]$/

const commented = /\/\/|\/\*|\*\//

function complete(code: string): boolean {
  try {
    new Script(code)
    return true
  } catch {
    return false
  }
}

export function slipNote(script: string, name: string, message: string, line: number | undefined): string {
  const lines = script.split("\n")
  const text = line === undefined ? undefined : lines[line - 1]?.trim()
  if (line === undefined || text === undefined) return `The script threw ${name}: ${message}.`
  if (name === "SyntaxError" && message.startsWith("return not in a function"))
    return `Line ${String(line)} uses return, which works only inside a function. Make the value you want the script's last line, without return.`
  const above = lines
    .slice(0, line - 1)
    .map((each, at) => ({ each: each.trim(), at: at + 1 }))
    .findLast(({ each }) => each !== "")
  const reads = joined[text.charAt(0)]
  if (
    reads !== undefined &&
    above !== undefined &&
    name !== "SyntaxError" &&
    endsValue.test(above.each) &&
    !commented.test(above.each) &&
    complete(lines.slice(0, above.at).join("\n"))
  )
    return `Line ${String(line)} starts with "${text.charAt(0)}", so JavaScript reads it as ${reads} line ${String(above.at)}. End line ${String(above.at)} with a semicolon.`
  const quoted = text.length <= quotedChars ? text : `${text.slice(0, quotedChars)}…`
  return `The script threw ${name}: ${message} at line ${String(line)}: ${quoted}`
}
