const piped = /(?<!\|)\|&?\s*grep(?:\s+-[A-Za-z]+)*\s+(?:-[A-Za-z]*q[A-Za-z]*|--quiet|--silent)\b/
const continued = /\|\s*\\?\s*$/

export const quietGrepFaults = (file, text) =>
  text
    .split("\n")
    .flatMap((line, index, lines) =>
      piped.test(continued.test(line) ? `${line.replace(/\\\s*$/, "")} ${lines[index + 1] ?? ""}` : line)
        ? [
            `${file}:${String(index + 1)} pipes into a quiet grep. grep leaves at the first match, the command before it is cut off, and under pipefail a match then counts as a failure. Read all of the input first, as found() does in tests/self-host/walk.sh, or test the text with [[ ]].`,
          ]
        : [],
    )
