import { fileURLToPath } from "node:url"
import fc from "fast-check"
import { parseArgs } from "./land.mjs"
import { propertyParameters } from "../../scripts/property-seed.mjs"
import { same } from "../../scripts/same.mjs"

const test = "reads each word of a land command once, as a switch, a flag's value or an unknown word"
const parameters = propertyParameters({
  env: process.env,
  parameters: { numRuns: 500 },
  file: fileURLToPath(import.meta.url),
  test,
  index: 0,
})

const switches = ["--status", "--watch", "--check", "--no-follow", "--help", "-h"]
const valued = ["--pr", "--title", "--body-file"]
const word = fc.oneof(
  fc.constantFrom(...switches, ...valued),
  fc.constantFrom("394", "Add land", "/tmp/body.md", "--merge", "-x", ""),
)

const read = (argv) => {
  const seen = new Set()
  const values = {}
  const unknown = []
  for (let at = 0; at < argv.length; at += 1) {
    const each = argv[at]
    if (valued.includes(each)) {
      if (!(each in values)) values[each] = argv[at + 1]
      at += 1
    } else if (switches.includes(each)) seen.add(each)
    else unknown.push(each)
  }
  return {
    help: seen.has("--help") || seen.has("-h"),
    unknown,
    status: seen.has("--status"),
    watch: seen.has("--watch"),
    checkOnly: seen.has("--check"),
    follow: !seen.has("--no-follow"),
    pr: values["--pr"] === undefined ? undefined : Number(values["--pr"]),
    title: values["--title"],
    bodyFile: values["--body-file"],
  }
}

fc.assert(
  fc.property(fc.array(word, { maxLength: 8 }), (argv) => {
    same(test, parseArgs(argv), read(argv))
  }),
  parameters,
)
