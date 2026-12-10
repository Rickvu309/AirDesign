import { Script } from "node:vm"

const quotedChars = 80

const compiledChars = 200_000

const joined: Readonly<Record<string, string>> = { "(": "a call on", "[": "an index into", "`": "a tagged template on" }

const endsValue = /[\w$)\]"'`]$/

const commented = /\/\/|\/\*|\*\//

type Budget = { left: number }

type Above = { readonly each: string; readonly at: number; readonly end: number }

function complete(script: string, end: number, budget: Budget): boolean {
  if (end > budget.left) return false
  budget.left -= end
  try {
    new Script(script.slice(0, end))
    return true
  } catch {
    return false
  }
}

function lineAbove(lines: readonly string[], line: number): Above | undefined {
  let end = lines.slice(0, line - 1).reduce((sum, each) => sum + each.length + 1, -1)
  for (let at = line - 1; at >= 1; at -= 1) {
    const each = lines[at - 1]!.trim()
    if (each !== "") return { each, at, end }
    end -= lines[at - 1]!.length + 1
  }
  return undefined
}

function joinNote(
  script: string,
  text: string,
  lead: string,
  above: Above | undefined,
  budget: Budget,
): string | undefined {
  const reads = joined[text.charAt(0)]
  if (reads === undefined || above === undefined) return undefined
  if (!endsValue.test(above.each) || commented.test(above.each) || !complete(script, above.end, budget))
    return undefined
  const fix = `End line ${String(above.at)} with a semicolon.`
  return `${lead} starts with "${text.charAt(0)}", so JavaScript reads it as ${reads} line ${String(above.at)}. ${fix}`
}

export function otherJoin(script: string, except?: number): string {
  const lines = script.split("\n")
  const budget = { left: compiledChars }
  let above: Above | undefined
  let end = -1
  for (let line = 1; line <= lines.length; line += 1) {
    const each = lines[line - 1]!.trim()
    end += lines[line - 1]!.length + 1
    const found = line === except ? undefined : joinNote(script, each, `Line ${String(line)} also`, above, budget)
    if (found !== undefined) return `\n${found}`
    if (each !== "") above = { each, at: line, end }
  }
  return ""
}

export function slipNote(script: string, name: string, message: string, line: number | undefined): string {
  const lines = script.split("\n")
  const text = line === undefined ? undefined : lines[line - 1]?.trim()
  if (line === undefined || text === undefined) return `The script threw ${name}: ${message}.${otherJoin(script, line)}`
  if (name === "SyntaxError" && message.startsWith("return not in a function"))
    return `Line ${String(line)} uses return, which works only inside a function. Make the value you want the script's last line, without return.`
  const join =
    name === "SyntaxError"
      ? undefined
      : joinNote(script, text, `Line ${String(line)}`, lineAbove(lines, line), { left: compiledChars })
  if (join !== undefined) return join
  const quoted = text.length <= quotedChars ? text : `${text.slice(0, quotedChars)}…`
  return `The script threw ${name}: ${message} at line ${String(line)}: ${quoted}${otherJoin(script, line)}`
}
