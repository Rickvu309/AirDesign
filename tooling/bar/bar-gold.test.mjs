import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { goldLowerings } from "./bar-gold.mjs"
import { countersignBody } from "./countersign.mjs"
import { same } from "../shared/same.mjs"

const file = "packages/taste/gold/block/kpi.gold.json"
const overflow = { code: "overflow", message: '{"need":358,"room":344}', at: "Number text#0: Sample" }
const small = { code: "small-text", message: '{"size":9}', at: "Caption" }
const gold = (looks, cases) =>
  `${JSON.stringify({ skiair: "gold 1", unit: "block/kpi", looks, ...(cases === undefined ? {} : { cases }) }, null, 2)}\n`
const look = (findings, by = "no judge", data = "sha256:a") => ({
  data,
  by,
  at: "2026-12-08",
  ...(findings.length === 0 ? {} : { findings }),
})
const judged = (base, head) => goldLowerings(file, { base, head })

same(
  "a finding added with no reason is refused, naming the unit, the look and the finding, and what to run",
  judged(gold({ dark: look([]) }), gold({ dark: look([overflow]) })),
  [
    {
      text: 'block/kpi gains findings in 1 looks with no reason in its gold. dark: overflow at Number text#0: Sample. If the findings are intended, run pnpm skiair:accept block/kpi --by "<why they are intended>" and commit the gold; otherwise fix the drawing.',
      refused: true,
    },
  ],
)
same(
  "a finding added with a reason lowers the bar and names the reason",
  judged(gold({ dark: look([]) }), gold({ dark: look([overflow], "the sample is long on purpose") })),
  [
    {
      text: 'block/kpi gains findings in 1 looks, accepted by "the sample is long on purpose". dark: overflow at Number text#0: Sample.',
    },
  ],
)
same(
  "a finding reworded is a new finding",
  judged(
    gold({ dark: look([overflow], "kept") }),
    gold({ dark: look([{ ...overflow, message: '{"need":400,"room":344}' }], "wider sample") }),
  ).length,
  1,
)
same(
  "a finding removed lowers nothing",
  judged(gold({ dark: look([overflow, small], "kept") }), gold({ dark: look([small]) })),
  [],
)
same(
  "findings reordered lower nothing: skiair stores them sorted and compares them as a list sorted by code, place and message",
  judged(gold({ dark: look([overflow, small], "kept") }), gold({ dark: look([small, overflow]) })),
  [],
)
same(
  "a change of data with the same findings lowers nothing",
  judged(gold({ dark: look([overflow], "kept") }), gold({ dark: look([overflow], "no judge", "sha256:b") })),
  [],
)
same(
  "a second copy of a finding the gold holds once is a new finding",
  judged(gold({ dark: look([overflow], "kept") }), gold({ dark: look([overflow, overflow]) })).map(
    (each) => each.refused,
  ),
  [true],
)
same(
  "a new unit born with a finding lowers the bar",
  goldLowerings(file, { base: undefined, head: gold({ dark: look([overflow], "the sample overflows by design") }) })
    .length,
  1,
)
same(
  "a new unit born with a finding and no reason is refused",
  goldLowerings(file, { base: undefined, head: gold({ dark: look([overflow]) }) }).map((each) => each.refused),
  [true],
)
same("a new unit with no finding lowers nothing", goldLowerings(file, { head: gold({ dark: look([]) }) }), [])
same("a gold file removed lowers nothing", judged(gold({ dark: look([overflow]) }), undefined), [])
same(
  "a finding added in a case names the case and the look",
  judged(
    gold({}, { long: { dark: look([]) } }),
    gold({}, { long: { dark: look([overflow], "kept long") } }),
  )[0].text.includes("long/dark: overflow"),
  true,
)
same(
  "looks signed and unsigned in one unit give one line each",
  judged(
    gold({ dark: look([]), light: look([]) }),
    gold({ dark: look([overflow], "kept"), light: look([overflow]) }),
  ).map((each) => each.refused ?? false),
  [false, true],
)
same(
  "only gold files are read",
  goldLowerings("packages/taste/src/kpi.json", {
    base: gold({ dark: look([]) }),
    head: gold({ dark: look([overflow]) }),
  }),
  [],
)
same(
  "gold that is not JSON is refused",
  judged(gold({}), "<<<<<<< HEAD").map((each) => each.refused),
  [true],
)

const head = "c".repeat(40)
const fork = "f".repeat(40)
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "bar-gold-"))
process.on("exit", () => fs.rmSync(folder, { recursive: true, force: true }))
fs.writeFileSync(
  path.join(folder, "gh"),
  `#!/usr/bin/env node
const args = process.argv.slice(2).join(" ")
if (args.includes("/comments")) process.stdout.write(process.env.FAKE_COMMENTS)
else if (args.includes("/files")) console.log(JSON.stringify({ name: ${JSON.stringify(file)}, status: "modified" }))
else if (args.includes("/compare/")) console.log("${fork}")
else if (args.includes("/contents/packages/")) process.stdout.write(args.includes("ref=${fork}") ? process.env.FAKE_BASE : process.env.FAKE_HEAD)
else if (args.includes("/contents/")) console.log("{}")
else if (args.includes("-X")) process.exit(0)
else if (args.includes("/pulls/")) console.log(JSON.stringify({ head: "${head}", base: "b", baseRef: "main", files: 1, body: "", author: { login: "owners-agent", type: "User", association: "MEMBER" } }))
`,
  { mode: 0o755 },
)

const barOn = ({ by, comments = [] }) => {
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("./bar.mjs", import.meta.url)), "Rickvu309/AirDesign", "776"],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${folder}:${process.env.PATH}`,
        FAKE_BASE: gold({ dark: look([]) }),
        FAKE_HEAD: gold({ dark: look([overflow], by) }),
        FAKE_COMMENTS: comments.map((comment) => `${JSON.stringify(comment)}\n`).join(""),
      },
    },
  )
  return { status: result.status, out: `${result.stdout}${result.stderr}` }
}
const signedBy = (reason) => [{ body: countersignBody({ head, verdict: "right", reason }), association: "OWNER" }]

same("a finding with a reason and no countersign fails the bar", barOn({ by: "long on purpose" }).status, 1)
same(
  "a finding with a reason and a countersign passes the bar",
  barOn({ by: "long on purpose", comments: signedBy("the overflow is the sample's point") }).status,
  0,
)
const refused = barOn({ by: "no judge", comments: signedBy("looks fine") })
same("a finding with no reason fails the bar even with a countersign", refused.status, 1)
same(
  "and the bar says why and what to run",
  refused.out.includes("Refused at") && refused.out.includes("pnpm skiair:accept block/kpi --by"),
  true,
)

console.log("bar gold tests passed")
