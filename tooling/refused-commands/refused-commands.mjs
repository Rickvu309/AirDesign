import path from "node:path"
import { fileURLToPath } from "node:url"

const separators = new Set([";", "&", "|", "(", ")", "`", "\n"])
const wordEnds = new Set([" ", "\t", "<", ">"])

const heredocStart = (line, at) => {
  let index = at + 2
  const stripTabs = line[index] === "-"
  if (stripTabs) index += 1
  while (line[index] === " " || line[index] === "\t") index += 1
  let delimiter = ""
  while (index < line.length && !wordEnds.has(line[index]) && !separators.has(line[index])) {
    if (line[index] !== "'" && line[index] !== '"' && line[index] !== "\\") delimiter += line[index]
    index += 1
  }
  return { delimiter, stripTabs, next: index }
}

const skipHeredocs = (line, at, heredocs) => {
  let index = at
  for (const { delimiter, stripTabs } of heredocs) {
    while (index < line.length) {
      const end = line.indexOf("\n", index)
      const text = line.slice(index, end === -1 ? line.length : end)
      index = end === -1 ? line.length : end + 1
      if ((stripTabs ? text.replace(/^\t+/, "") : text) === delimiter) break
    }
  }
  return index
}

const parse = (line, start, nested) => {
  const commands = []
  let pipeline = 0
  let words = []
  let word
  let heredocs = []
  let depth = 0
  const endWord = () => {
    if (word !== undefined) words.push(word)
    word = undefined
  }
  const endCommand = () => {
    endWord()
    if (words.length > 0) commands.push(Object.assign(words, { pipeline }))
    words = []
  }
  const substitution = (at) => {
    const inner = parse(line, at + 2, true)
    commands.push(...inner.commands.map((each) => Object.assign(each, { pipeline })))
    return inner.end + 1
  }
  let index = start
  while (index < line.length) {
    const char = line[index]
    if (char === "\\") {
      if (line[index + 1] !== "\n") word = (word ?? "") + (line[index + 1] ?? "")
      index += 2
    } else if (char === "'") {
      const end = line.indexOf("'", index + 1)
      word = (word ?? "") + line.slice(index + 1, end === -1 ? line.length : end)
      index = end === -1 ? line.length : end + 1
    } else if (char === '"') {
      let text = ""
      index += 1
      while (index < line.length && line[index] !== '"') {
        if (line[index] === "$" && line[index + 1] === "(") {
          index = substitution(index)
          continue
        }
        if (line[index] === "\\" && index + 1 < line.length) index += 1
        text += line[index]
        index += 1
      }
      word = (word ?? "") + text
      index += 1
    } else if (char === "$" && line[index + 1] === "(") {
      word = word ?? ""
      index = substitution(index)
    } else if (char === "#" && word === undefined) {
      while (index < line.length && line[index] !== "\n") index += 1
    } else if (char === "<" && line[index + 1] === "<" && line[index + 2] !== "<") {
      endWord()
      const heredoc = heredocStart(line, index)
      heredocs.push(heredoc)
      index = heredoc.next
    } else if (char === "&" && (line[index - 1] === ">" || line[index - 1] === "<" || line[index + 1] === ">")) {
      endWord()
      index += 1
    } else if (char === "&" && line[index - 1] === "|") {
      index += 1
    } else if (char === "\n") {
      endCommand()
      if (!/(?<!\|)\|&?[ \t]*$/.test(line.slice(start, index))) pipeline += 1
      index = skipHeredocs(line, index + 1, heredocs)
      heredocs = []
    } else if (char === ")" && depth === 0 && nested) {
      endCommand()
      return { commands, end: index }
    } else if (separators.has(char)) {
      if (char === "(") depth += 1
      if (char === ")") depth = Math.max(0, depth - 1)
      endCommand()
      const piped = (char === "|" && line[index + 1] !== "|" && line[index - 1] !== "|") || char === "`"
      if (!piped) pipeline += 1
      index += 1
    } else if (wordEnds.has(char)) {
      endWord()
      index += 1
    } else {
      word = (word ?? "") + char
      index += 1
    }
  }
  endCommand()
  return { commands, end: index }
}

export const simpleCommands = (line) => parse(line, 0, false).commands

const wrapper = (values = [], { positional = 0, scripts = [], joins = false } = {}) => ({
  values: new Set(values),
  positional,
  scripts: new Set(scripts),
  joins,
})
const xargsValueFlags = ["-n", "-L", "-P", "-s", "-I", "-E", "-d", "-a"]
const wrappers = new Map([
  ["env", wrapper(["-u", "--unset", "-C", "--chdir"], { scripts: ["-S", "--split-string"] })],
  ["command", wrapper()],
  ["builtin", wrapper()],
  ["exec", wrapper(["-a"])],
  ["time", wrapper(["-f", "--format", "-o", "--output"])],
  ["nohup", wrapper()],
  ["setsid", wrapper()],
  ["unbuffer", wrapper()],
  ["sudo", wrapper(["-u", "-g", "-h", "-p", "-C", "-D", "-r", "-t", "-U", "-T"])],
  ["doas", wrapper(["-u", "-C"])],
  ["nice", wrapper(["-n", "--adjustment"])],
  ["ionice", wrapper(["-c", "--class", "-n", "--classdata", "-p", "-P", "-u"])],
  ["stdbuf", wrapper(["-i", "-o", "-e"])],
  ["timeout", wrapper(["-s", "--signal", "-k", "--kill-after"], { positional: 1 })],
  ["taskset", wrapper([], { positional: 1 })],
  [
    "flock",
    wrapper(["-w", "--timeout", "-E", "--conflict-exit-code"], { positional: 1, scripts: ["-c", "--command"] }),
  ],
  ["xargs", wrapper(xargsValueFlags)],
  ["watch", wrapper(["-n", "--interval"], { joins: true })],
  ["eval", wrapper([], { joins: true })],
])
const reserved = new Set(["if", "then", "elif", "else", "do", "while", "until", "!", "{", "}"])
const shells = new Set(["sh", "bash", "zsh", "dash"])
const assignment = /^[A-Za-z_][A-Za-z0-9_]*=/
const gitOptionsWithValue = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env"])
const commitShortWithValue = new Set(["m", "F", "c", "C", "t"])
const commitShortAttachedValue = new Set(["S", "u"])
const commitLongWithValue = new Set([
  "--message",
  "--file",
  "--author",
  "--date",
  "--template",
  "--reuse-message",
  "--reedit-message",
  "--fixup",
  "--squash",
  "--cleanup",
  "--trailer",
  "--pathspec-from-file",
])
const skipsHooks = (word) => word.startsWith("--no-v") && "--no-verify".startsWith(word.split("=")[0])
const emptiesHooksPath = (value) => /^core\.hookspath=/i.test(value)

const commitSkipsHooks = (args) => {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === "--") return false
    if (skipsHooks(arg)) return true
    if (commitLongWithValue.has(arg)) index += 1
    else if (/^-[^-]/.test(arg)) {
      for (let at = 1; at < arg.length; at += 1) {
        const flag = arg[at]
        if (flag === "n") return true
        if (commitShortWithValue.has(flag)) {
          if (at === arg.length - 1) index += 1
          break
        }
        if (commitShortAttachedValue.has(flag)) break
      }
    }
  }
  return false
}

const wrapped = (args, { values, positional, scripts, joins }) => {
  let at = 0
  let left = positional
  while (at < args.length) {
    if (args[at] === "--") at += 1
    else if (scripts.has(args[at])) return { script: args[at + 1] ?? "" }
    else if (args[at].startsWith("-")) at += values.has(args[at]) ? 2 : 1
    else if (left > 0) {
      left -= 1
      at += 1
    } else break
  }
  const command = args.slice(at)
  return joins ? { script: command.join(" ") } : { command }
}

const unwrapped = (words) => {
  let rest = words
  while (rest.length > 0) {
    const [first, ...args] = rest
    const wrapper = wrappers.get(path.basename(first))
    if (reserved.has(first) || assignment.test(first)) rest = args
    else if (wrapper === undefined) break
    else {
      const inner = wrapped(args, wrapper)
      if (inner.script !== undefined) return inner
      rest = inner.command
    }
  }
  return { command: rest }
}

const gitRefusal = (args) => {
  let hooksEmptied = false
  let index = 0
  while (index < args.length && args[index].startsWith("-")) {
    const option = args[index]
    if (gitOptionsWithValue.has(option)) {
      if (option === "-c" && emptiesHooksPath(args[index + 1] ?? "")) hooksEmptied = true
      index += 2
    } else index += 1
  }
  const [subcommand, ...rest] = args.slice(index)
  if (subcommand === "stash" && rest[0] !== "list" && rest[0] !== "show") return refusals.stash
  if (subcommand === "commit" && (hooksEmptied || commitSkipsHooks(rest))) return refusals.commit
  if (subcommand === "push" && deletesGreen(rest)) return refusals.green
  if (subcommand === "push" && (hooksEmptied || rest.some(skipsHooks))) return refusals.push
  return undefined
}

const killsByName = new Set(["pkill", "killall"])
const searchers = new Set(["ps", "pgrep", "pidof", "lsof", "fuser"])
const bodyFlags = new Set(["--body", "--body-file", "-b", "-F"])
const bodyField = /^body=/

const green = /^(?:refs\/heads\/)?green$/
const deletesGreen = (args) =>
  args.some((arg) => /^:(?:refs\/heads\/)?green$/.test(arg)) ||
  (args.some((arg) => arg === "--delete" || arg === "-d") && args.some((arg) => green.test(arg)))

const ghValueFlags = new Set([
  "-X",
  "--method",
  "-f",
  "--raw-field",
  "-F",
  "--field",
  "-H",
  "--header",
  "-q",
  "--jq",
  "-t",
  "--template",
  "--input",
  "-p",
  "--preview",
  "--hostname",
  "--cache",
])
const ghOptions = (args) => {
  const options = []
  const paths = []
  for (let at = 0; at < args.length; at += 1) {
    const arg = args[at]
    const equals = arg.indexOf("=")
    if (arg.startsWith("--") && equals !== -1) options.push([arg.slice(0, equals), arg.slice(equals + 1)])
    else if (ghValueFlags.has(arg)) {
      options.push([arg, args[at + 1] ?? ""])
      at += 1
    } else if (/^-[A-Za-z]./.test(arg) && ghValueFlags.has(arg.slice(0, 2)))
      options.push([arg.slice(0, 2), arg.slice(2).replace(/^=/, "")])
    else if (!arg.startsWith("-")) paths.push(arg)
  }
  return { options, paths }
}
const fieldFlags = new Set(["-f", "--raw-field", "-F", "--field"])

const ghRefusal = (args) => {
  const [group, action] = args
  if (group === "pr" && action === "edit" && args.some((arg) => bodyFlags.has(arg.split("=")[0]))) return refusals.body
  if (group !== "api") return undefined
  const { options, paths } = ghOptions(args.slice(1))
  const method = options.findLast(([flag]) => flag === "-X" || flag === "--method")?.[1].toUpperCase()
  if (method === "DELETE" && paths.some((each) => /\/git\/refs\/heads\/green$/.test(each))) return refusals.green
  const pull = paths.some((each) => /\/pulls\/\d+$/.test(each))
  const body = options.some(([flag, value]) => fieldFlags.has(flag) && bodyField.test(value))
  return pull && body && method !== "GET" ? refusals.body : undefined
}

const refusals = {
  kill: {
    kind: "kill",
    message:
      "Refused: agents share this machine, so a kill by name can stop another agent's server, browser or database. Stop only what you started: `node .agents/skills/verify-airdesign/bin/verify-airdesign.mjs stop` stops this worktree's runs, and `kill <pid>` stops a process whose pid you started.",
  },
  green: {
    kind: "green",
    message:
      "Refused: Railway deploys the API from branch `green`, which the deploy workflow moves after `ci` passes on `main`. Never delete it.",
  },
  body: {
    kind: "body",
    message:
      "Refused: a pull request body changed by hand skips the checks `bar` runs on it. Write the body to a file and run `pnpm pr-body <number> <file>`.",
  },
  commit: {
    kind: "commit",
    message:
      'Refused: this commit skips the pre-commit hook. The hook only formats what parses and refuses nothing, so commit through it. For work in progress, run `git commit -m wip`; before `pnpm land`, fold it into one commit with `node tooling/land-pull/linear-branch.mjs --rebuild --message "<title>"`.',
  },
  push: {
    kind: "push",
    message:
      "Refused: this push skips the pre-push hook. Open or update the pull request with `pnpm land --title ... --body-file ...`; it runs `pnpm gate` and pushes a stamped commit.",
  },
  stash: {
    kind: "stash",
    message:
      "Refused: every worktree shares one `git stash`, so another agent can pop or drop your entry. Keep work in progress as a commit with `git commit -m wip`, then rebase or switch branches. To read an old entry, run `git stash list` or `git stash show`, or `git reflog refs/stash` and `git diff <hash>^1 <hash>`.",
  },
}

const scanned = (line) => {
  const kills = new Set()
  const searches = new Set()
  const inner = (script, pipeline) => {
    const found = scanned(script)
    if (found.searches) searches.add(pipeline)
    if (found.kills) kills.add(pipeline)
    return found.refusal
  }
  const result = (refusal) => ({
    refusal,
    kills: kills.size > 0,
    searches: searches.size > 0,
  })
  for (const words of simpleCommands(line)) {
    const { command, script } = unwrapped(words)
    if (script !== undefined) {
      const refusal = inner(script, words.pipeline)
      if (refusal) return result(refusal)
      continue
    }
    const [program, ...args] = command
    if (program === undefined) continue
    const name = path.basename(program)
    if (searchers.has(name)) searches.add(words.pipeline)
    if (name === "kill") kills.add(words.pipeline)
    if (killsByName.has(name)) return result(refusals.kill)
    if (name === "gh") {
      const refusal = ghRefusal(args)
      if (refusal) return result(refusal)
    } else if (shells.has(name)) {
      const at = args.findIndex((arg) => /^-[a-z]*c[a-z]*$/.test(arg))
      const refusal = at === -1 ? undefined : inner(args[at + 1] ?? "", words.pipeline)
      if (refusal) return result(refusal)
    } else if (name === "git") {
      const refusal = gitRefusal(args)
      if (refusal) return result(refusal)
    }
  }
  return result([...kills].some((pipeline) => searches.has(pipeline)) ? refusals.kill : undefined)
}

export const refusedCommand = (line) => scanned(line).refusal

const readStdin = async () => {
  let text = ""
  for await (const chunk of process.stdin) text += chunk
  return text
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const input = JSON.parse((await readStdin()) || "{}")
  const command = input.tool_input?.command
  const refusal = typeof command === "string" ? refusedCommand(command) : undefined
  if (refusal) {
    process.stderr.write(`${refusal.message}\n`)
    process.exitCode = 2
  }
}
