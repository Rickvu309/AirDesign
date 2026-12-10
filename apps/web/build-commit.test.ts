import { expect, it } from "vitest"
import { builtCommit, type Git } from "./build-commit.ts"

const commit = "4acc95d3ec1b2a7f0e9d8c6b5a4f3e2d1c0b9a87"

const git =
  (answers: Readonly<Record<string, string>>): Git =>
  (args) => {
    const answer = answers[args.join(" ")]
    if (answer === undefined) throw new Error("not a git repository")
    return answer
  }

const checkout = { "rev-parse --show-prefix": "\n", "rev-parse HEAD": `${commit}\n` }

it("names the commit a clean checkout was built from", () => {
  expect(builtCommit(git({ ...checkout, "status --porcelain --untracked-files=no": "" }))).toBe(commit)
})

it("says unknown for a checkout with changes, so no error names a commit it was not built from", () => {
  expect(
    builtCommit(git({ ...checkout, "status --porcelain --untracked-files=no": " M apps/web/src/main.tsx\n" })),
  ).toBe("unknown")
})

it("says unknown for source unpacked inside another repository, which would lend its own commit", () => {
  expect(
    builtCommit(
      git({
        ...checkout,
        "rev-parse --show-prefix": "vendor/airdesign/",
        "status --porcelain --untracked-files=no": "",
      }),
    ),
  ).toBe("unknown")
})

it("says unknown without git, as a self-host image builds", () => {
  expect(builtCommit(git({}))).toBe("unknown")
})
