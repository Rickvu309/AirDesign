import { testsFor } from "./gate.mjs"

const same = (what, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${what}\n${JSON.stringify(actual)}\n${JSON.stringify(expected)}`)
  }
}

const document = Array.from({ length: 300 }, (_, at) => `packages/document/src/t${String(at).padStart(3, "0")}.test.ts`)
const inventory = [...document, "packages/oauth/src/grant.test.ts"]
const map = { everything: false, unitTests: ["packages/document/"], readers: [], parts: {} }
same(
  "a changed source file's own test runs even untimed, and a test named like it in another folder does not",
  testsFor({
    map,
    related: [],
    inventory: [...inventory, "packages/document/src/bound.test.ts", "packages/document/src/deep/bound.test.ts"],
    changed: ["packages/document/src/bound.ts"],
    seconds: Object.fromEntries(document.map((file) => [file, 0])),
  }).files,
  ["packages/document/src/bound.test.ts"],
)
same(
  "a tsx source file's own test runs",
  testsFor({
    map,
    related: [],
    inventory: [...inventory, "packages/document/src/panel.test.tsx"],
    changed: ["packages/document/src/panel.tsx"],
  }).files,
  ["packages/document/src/panel.test.tsx"],
)
same(
  "a related test with no recorded time weighs the median of the recorded ones",
  testsFor({
    map,
    related: document.slice(0, 3),
    inventory,
    changed: ["packages/document/src/x.ts"],
    seconds: { [document[0]]: 4, [document[1]]: 30, [document[2]]: 4 },
  }).files,
  [document[0], document[2]],
)
same(
  "an untimed related test fits the budget when every recorded test is cheap",
  testsFor({
    map,
    related: [document[0], document[5]],
    inventory,
    changed: ["packages/document/src/x.ts"],
    seconds: { [document[0]]: 2, [document[1]]: 2, [document[2]]: 2 },
  }).files,
  [document[0], document[5]],
)
console.log("gate own-test tests passed")
