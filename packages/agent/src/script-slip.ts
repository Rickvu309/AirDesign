import { Script } from "node:vm"

const quotedChars = 80

const joined: Readonly<Record<string, string>> = { "(": "a call on", "[": "an index into", "`": "a tagged template on" }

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

function joinNote(lines: readonly string[], line: number, lead: string): string | undefined {
  const text = lines[line - 1]?.trim() ?? ""
  const reads = joined[text.charAt(0)]
  const above = lines
    .slice(0, line - 1)
    .map((each, at) => ({ each: each.trim(), at: at + 1 }))
    .findLast(({ each }) => each !== "")
  if (reads === undefined || above === undefined) return undefined
  if (!endsValue.test(above.each) || commented.test(above.each) || !complete(lines.slice(0, above.at).join("\n")))
    return undefined
  const fix = `End line ${String(above.at)} with a semicolon.`
  return `${lead} starts with "${text.charAt(0)}", so JavaScript reads it as ${reads} line ${String(above.at)}. ${fix}`
}

export function otherJoin(script: string, except?: number): string {
  const lines = script.split("\n")
  for (let line = 2; line <= lines.length; line += 1) {
    const found = line === except ? undefined : joinNote(lines, line, `Line ${String(line)} also`)
    if (found !== undefined) return `\n${found}`
  }
  return ""
}

export function slipNote(script: string, name: string, message: string, line: number | undefined): string {
  const lines = script.split("\n")
  const text = line === undefined ? undefined : lines[line - 1]?.trim()
  if (line === undefined || text === undefined) return `The script threw ${name}: ${message}.${otherJoin(script, line)}`
  if (name === "SyntaxError" && message.startsWith("return not in a function"))
    return `Line ${String(line)} uses return, which works only inside a function. Make the value you want the script's last line, without return.`
  const join = name === "SyntaxError" ? undefined : joinNote(lines, line, `Line ${String(line)}`)
  if (join !== undefined) return join
  const quoted = text.length <= quotedChars ? text : `${text.slice(0, quotedChars)}…`
  return `The script threw ${name}: ${message} at line ${String(line)}: ${quoted}${otherJoin(script, line)}`
}
