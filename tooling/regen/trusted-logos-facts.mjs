import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import { svgSignature } from "@airdesign/doom"

const set = JSON.parse(
  gunzipSync(readFileSync(new URL("../../apps/api/logos/logo-set.json.gz", import.meta.url))).toString("utf8"),
)
const signed = new Set()
for (const brand of set.brands)
  for (const logo of brand.logos) {
    const signature = logo.svg === undefined ? null : svgSignature(new TextEncoder().encode(logo.svg))
    if (signature !== null) signed.add(createHash("sha256").update(signature).digest("hex").slice(0, 32))
  }
process.stdout.write(`${JSON.stringify([...signed].sort())}\n`)
