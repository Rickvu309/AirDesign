import { expect, it } from "vitest"

type Fs = {
  readdirSync(path: string, options: { recursive: true }): readonly string[]
  readFileSync(path: string, encoding: "utf8"): string
}

const smallText =
  /text-\[length:var\(--type-(?:body|dense|caption|badge|initial)\)\]|\btext-(?:xs|sm)\b|text-\[(?:[0-9]|1[0-4])px\]/
const tightened = /tracking-\[-|\btracking-tight(?:er)?\b/

it("never tightens the letters of text 14 px or smaller, where whole-pixel glyph advances already close up the spaces", async () => {
  const fsName = "node:fs"
  const fs = (await import(fsName)) as Fs
  const folder = new URL("./", import.meta.url).pathname
  const tight = fs
    .readdirSync(folder, { recursive: true })
    .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
    .flatMap((file) =>
      [...fs.readFileSync(`${folder}${file}`, "utf8").matchAll(/"[^"\n]*"/g)]
        .map(([classes]) => classes)
        .filter((classes) => tightened.test(classes) && smallText.test(classes))
        .map((classes) => `${file}: ${classes}`),
    )
  expect(tight).toEqual([])
})
