import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { browserModuleSystemFaults, describeFault } from "./browser-module-systems.mjs"
import { worktreeFiles } from "../../scripts/git-files.mjs"

const root = path.resolve(process.argv[2] ?? ".")
const temporary = mkdtempSync(path.join(os.tmpdir(), "browser-imports-config-"))
const tree = path.join(temporary, "tree")
const config = path.join(temporary, "tsconfig.json")
const compiler = fileURLToPath(new URL("../../node_modules/typescript/bin/tsc", import.meta.url))
const importErrors = new Set([1192, 2305, 2306, 2307, 2459, 2498, 2613, 2614, 2724])
const checkedFolders = ["tests/browser/", ".agents/skills/verify-airdesign/"]
const code = /\.(?:[cm]?[jt]s|[jt]sx)$/
const unchecked = (source) => source.replace(/^(#![^\n]*\n)?/, "$1// @ts-nocheck\n")
try {
  const tracked = worktreeFiles(root)
  const roots = tracked.filter((file) => code.test(file) && checkedFolders.some((folder) => file.startsWith(folder)))
  const kept = new Set(roots)
  for (const file of tracked) {
    const target = path.join(tree, file)
    mkdirSync(path.dirname(target), { recursive: true })
    if (!code.test(file) || kept.has(file)) symlinkSync(path.join(root, file), target)
    else writeFileSync(target, unchecked(readFileSync(path.join(root, file), "utf8")))
  }
  const packageDirs = ["", ...tracked.filter((file) => file.endsWith("/package.json")).map(path.dirname)]
  for (const dir of packageDirs)
    if (existsSync(path.join(root, dir, "node_modules")))
      symlinkSync(path.join(root, dir, "node_modules"), path.join(tree, dir, "node_modules"), "dir")
  const sourceFolders = new Set(
    tracked.flatMap((file) => file.match(/^(?:apps|packages)\/[^/]+\/src(?=\/)/)?.[0] ?? []),
  )
  for (const source of sourceFolders)
    if (!existsSync(path.join(tree, path.dirname(source), "dist")))
      symlinkSync("src", path.join(tree, path.dirname(source), "dist"), "dir")
  writeFileSync(
    config,
    JSON.stringify({
      compilerOptions: {
        noEmit: true,
        allowJs: true,
        checkJs: true,
        allowImportingTsExtensions: true,
        skipLibCheck: true,
        target: "ESNext",
        module: "ESNext",
        moduleResolution: "Bundler",
        jsx: "react-jsx",
        paths: { "@airdesign/*": [path.join(tree, "packages/*/src/index.ts")] },
      },
      files: roots.map((file) => path.join(tree, file)),
    }),
  )
  const checked = spawnSync(process.execPath, [compiler, "--project", config, "--pretty", "false"], {
    cwd: tree,
    encoding: "utf8",
    maxBuffer: 16 * 2 ** 20,
  })
  if (
    checked.error ||
    checked.signal ||
    ![0, 1, 2].includes(checked.status) ||
    (checked.status !== 0 && !/error TS\d+:/.test(checked.stdout))
  ) {
    throw new Error(checked.error?.message ?? `${checked.stdout}${checked.stderr}`)
  }
  const failures = checked.stdout.split("\n").filter((line) => {
    const diagnostic = line.match(/^(.+)\(\d+,\d+\): error TS(\d+):/)
    if (!diagnostic) return /^error TS/.test(line)
    return (
      importErrors.has(Number(diagnostic[2])) &&
      checkedFolders.some((folder) => path.resolve(tree, diagnostic[1]).startsWith(path.join(tree, folder)))
    )
  })
  failures.push(...browserModuleSystemFaults(root).map(describeFault))
  if (failures.length > 0) {
    console.error(failures.join("\n"))
    process.exitCode = 1
  } else {
    console.log("test-imports: browser and verification imports resolve, and each loads by one module system")
  }
} finally {
  rmSync(temporary, { recursive: true, force: true })
}
