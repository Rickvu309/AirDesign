import { readFileSync } from "node:fs"
import path from "node:path"
import ts from "typescript-api"
import { expect, it } from "vitest"

const root = path.resolve(import.meta.dirname, "..")

const exportedNames = (file: string) => {
  const source = ts.createSourceFile(file, readFileSync(path.join(root, file), "utf8"), ts.ScriptTarget.Latest, true)
  return source.statements
    .flatMap((statement) =>
      ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)
        ? statement.exportClause.elements.map((element) => element.name.text)
        : [],
    )
    .sort()
}

const pinned = (file: string) =>
  `${file} hands out other names than the pin. If that change is reviewed and meant, run pnpm test:unit tests/doom-exports.test.ts -u and commit the list it writes; otherwise put the names back.`

it("hands other packs only the Doom names they import", async () => {
  const file = "packages/doom/src/index.ts"
  await expect(`${exportedNames(file).join("\n")}\n`, pinned(file)).toMatchFileSnapshot("./doom-exports/root.txt")
})

it("hands tests and the bench the Doom names only they import, behind @airdesign/doom/testing", async () => {
  const file = "packages/doom/src/testing/index.ts"
  await expect(`${exportedNames(file).join("\n")}\n`, pinned(file)).toMatchFileSnapshot("./doom-exports/testing.txt")
})
