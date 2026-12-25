import { watch } from "node:fs"
import { readFile } from "node:fs/promises"
import path from "node:path"

export const clusterFile = () => path.join(process.cwd(), "node_modules/.cache/airdesign-api-postgres.json")

export function publishedCluster<T>(file: string, limitMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false
    const watcher = watch(path.dirname(file), () => look())
    const timer = setTimeout(
      () => settle(() => reject(new Error(`No Postgres cluster was published in ${file}.`))),
      limitMs,
    )
    function settle(then: () => void): void {
      if (settled) return
      settled = true
      watcher.close()
      clearTimeout(timer)
      then()
    }
    function look(): void {
      readFile(file, "utf8").then(
        (text) => {
          const cluster = JSON.parse(text) as T | { readonly error: string }
          settle(() =>
            typeof cluster === "object" && cluster !== null && "error" in cluster
              ? reject(new Error(cluster.error))
              : resolve(cluster),
          )
        },
        () => undefined,
      )
    }
    look()
  })
}
