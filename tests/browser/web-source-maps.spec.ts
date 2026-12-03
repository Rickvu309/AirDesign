import { readFile, readdir } from "node:fs/promises"
import path from "node:path"
import { expect, test } from "./deck-test"

const assets = "apps/web/dist/assets"

test("web scripts name public source maps whose sources are repo files, packages as TypeScript", async () => {
  const page = await readFile("apps/web/dist/index.html", "utf8")
  const entry = /<script type="module" crossorigin src="\/assets\/([^"]+\.js)"/.exec(page)?.[1]
  expect(entry).toBeDefined()

  const repo = path.resolve()
  const mapped = []
  for (const script of (await readdir(assets)).filter((file) => file.endsWith(".js"))) {
    const named = /\/\/# sourceMappingURL=(\S+)\s*$/.exec(await readFile(path.join(assets, script), "utf8"))?.[1]
    if (named === undefined) continue
    expect(named).toBe(`${script}.map`)
    mapped.push(script)
    const map = JSON.parse(await readFile(path.join(assets, named), "utf8")) as {
      sources: string[]
      sourcesContent: (string | null)[]
    }
    map.sources.forEach((source, index) => {
      const file = path.relative(repo, path.resolve(assets, source))
      expect(path.isAbsolute(source), `${script}: ${source}`).toBe(false)
      expect(file.startsWith(".."), `${script}: ${source}`).toBe(false)
      expect(file, script).not.toMatch(/^packages\/[^/]+\/dist\/.*\.js$/)
      expect(map.sourcesContent[index], `${script}: ${source}`).toEqual(expect.any(String))
    })
  }
  expect(mapped).toContain(entry)
})
