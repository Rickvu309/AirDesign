import { execFileSync } from "node:child_process"

export const configFile = "tooling/oxlint-plugin-airdesign/oxlintrc.json"
export const ceilingRules = ["airdesign/deck-text-quoted", "airdesign/no-blind-wait"]

export const keptOf = (config, name) => {
  const setting = config.rules?.[name]
  return Array.isArray(setting) ? (setting[1]?.kept ?? {}) : {}
}

export const ceilingFaults = (config, main) =>
  main === undefined
    ? []
    : ceilingRules.flatMap((name) => {
        const was = keptOf(main, name)
        const ruleExisted = main.rules?.[name] !== undefined
        return Object.entries(keptOf(config, name))
          .filter(([file, count]) => ruleExisted && count > (was[file] ?? 0))
          .map(
            ([file, count]) =>
              `${name} keeps ${String(count)} for ${file}, above origin/main's ${String(was[file] ?? 0)}; a kept count only goes down, so quote or fix the new site instead`,
          )
      })

export const mainConfig = (root) => {
  try {
    return JSON.parse(
      execFileSync("git", ["show", `origin/main:${configFile}`], {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }),
    )
  } catch {
    return undefined
  }
}
