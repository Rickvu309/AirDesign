import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { browserModuleSystemFaults, describeFault } from "./browser-module-systems.mjs"
import { worktreeFiles } from "./git-files.mjs"

const root = path.resolve(process.argv[2] ?? ".")
const temporary = mkdtempSync(path.join(os.tmpdir(), "browser-imports-config-"))
const config = path.join(temporary, "tsconfig.json")
const compiler = fileURLToPath(new URL("../node_modules/typescript/bin/tsc", import.meta.url))
const importErrors = new Set([1192, 2305, 2306, 2307, 2459, 2498, 2613, 2614, 2724])
try {
  const sourceFolders = new Set(
    worktreeFiles(root, ["apps", "packages"]).flatMap(
      (file) => file.match(/^(?:apps|packages)\/[^/]+\/src(?=\/)/)?.[0] ?? [],
    ),
  )
  for (const source of sourceFolders) {
    const target = path.join(temporary, path.dirname(source))
    mkdirSync(target, { recursive: true })
    symlinkSync(path.join(root, source), path.join(target, "dist"), "dir")
  }
  const files = worktreeFiles(root, ["tests/browser", ".agents/skills/verify-airdesign"])
    .filter((file) => /\.(?:[cm]?[jt]s|[jt]sx)$/.test(file))
    .map((file) => path.join(root, file))
  writeFileSync(
    config,
    JSON.stringify({
      compilerOptions: {
        rootDirs: [root, temporary],
        noEmit: true,
        allowJs: true,
        checkJs: true,
        allowImportingTsExtensions: true,
        skipLibCheck: true,
        target: "ESNext",
        module: "ESNext",
        moduleResolution: "Bundler",
        jsx: "react-jsx",
        paths: { "@airdesign/*": [path.join(root, "packages/*/src/index.ts")] },
      },
      files,
    }),
  )
  const checked = spawnSync(process.execPath, [compiler, "--project", config, "--pretty", "false"], {
    cwd: root,
    encoding: "utf8",
    timeout: 30_000,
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
      ["tests/browser/", ".agents/skills/verify-airdesign/"].some((folder) =>
        path.resolve(root, diagnostic[1]).startsWith(path.join(root, folder)),
      )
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
