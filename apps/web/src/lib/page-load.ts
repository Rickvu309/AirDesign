import { reloadOnce, servedBuild } from "./newer-build"

const loadFailure =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|is not a valid JavaScript MIME type/

export const failedLoad = (error: unknown): boolean => error instanceof Error && loadFailure.test(error.message)

export type Recovery = {
  readonly waits: readonly number[]
  wait(pause: number): Promise<void>
  servedBuild(): Promise<"newer" | "same" | "none">
  reloaded(): boolean
  reload(): boolean
  report(error: unknown): void
}

export const browserRecovery = (report: (error: unknown) => void): Recovery => ({
  waits: [300, 1_000, 2_000],
  wait: (pause) => new Promise((done) => setTimeout(done, pause)),
  servedBuild: () => servedBuild(),
  reloaded: () =>
    performance.getEntriesByType("navigation").some((entry) => "type" in entry && entry.type === "reload"),
  reload: () => reloadOnce(),
  report,
})

export async function recovered<Loaded>(load: () => Promise<Loaded>, recovery: Recovery): Promise<Loaded | undefined> {
  for (const pause of recovery.waits) {
    try {
      return await load()
    } catch (error) {
      if (!failedLoad(error)) throw error
      await recovery.wait(pause)
    }
  }
  try {
    return await load()
  } catch (error) {
    if (!failedLoad(error)) throw error
    const served = await recovery.servedBuild()
    const worth = served === "newer" || (served === "same" && !recovery.reloaded())
    if (worth && recovery.reload()) return new Promise<never>(() => undefined)
    recovery.report(error)
    return undefined
  }
}
