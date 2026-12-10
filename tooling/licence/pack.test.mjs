import assert from "node:assert/strict"
import { test } from "node:test"
import { packFaults } from "./pack.mjs"

const skill = '---\nname: kit\ndescription: "K."\n---\n'

test("the plugin ships its guides, manifest, server line, README and LICENSE", () => {
  assert.deepEqual(
    packFaults([
      { file: "LICENSE", text: "MIT License\n" },
      { file: "README.md", text: "# AirDesign skills\n" },
      { file: ".mcp.json", text: "{}\n" },
      { file: ".claude-plugin/plugin.json", text: "{}\n" },
      { file: "skills/kit/SKILL.md", text: skill },
      { file: "skills/choose-style/styles/house.json", text: "{}\n" },
    ]),
    [],
  )
})

test("a judge file, a test file, a stray file, a home path or a secret never ships", () => {
  const faults = packFaults([
    { file: "skills/kit/verdicts/a.md", text: skill },
    { file: "skills/kit/testing/a.md", text: skill },
    { file: "notes.txt", text: "x" },
    { file: "skills/kit/SKILL.md", text: "Read /home/someone/tmp/plan.md first." },
    { file: "skills/look/SKILL.md", text: "token sk-ant-api03-abcdefghijklmnopqrstuvwxyz" },
  ]).join("\n")
  assert.match(faults, /skills\/kit\/verdicts\/a\.md looks like a judge, test or card file/)
  assert.match(faults, /skills\/kit\/testing\/a\.md looks like a judge, test or card file/)
  assert.match(faults, /notes\.txt is not a file the plugin ships/)
  assert.match(faults, /skills\/kit\/SKILL\.md holds text shaped like/)
  assert.match(faults, /skills\/look\/SKILL\.md holds text shaped like/)
})
