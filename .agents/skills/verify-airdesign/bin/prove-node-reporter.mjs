import path from "node:path"

const counts = (event) => {
  const { file, skip, todo, details, nesting, name } = event.data
  if (file === undefined || skip || todo || details?.type === "suite") return false
  return !(nesting === 0 && name === path.basename(file))
}

export default async function* passedPerFile(source) {
  const files = {}
  for await (const event of source) {
    if (event.type !== "test:pass" && event.type !== "test:fail") continue
    const { file } = event.data
    if (file === undefined) continue
    files[file] ??= 0
    if (event.type === "test:pass" && counts(event)) files[file] += 1
  }
  yield `${JSON.stringify(files)}\n`
}
