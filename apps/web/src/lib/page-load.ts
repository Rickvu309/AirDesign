import { reloadOnce, servesNewerBuild } from "./newer-build"

const loadFailure =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/

export const failedLoad = (error: unknown): boolean => error instanceof Error && loadFailure.test(error.message)

export type Recovery = {
  readonly waits: readonly number[]
  wait(pause: number): Promise<void>
  newerBuild(): Promise<boolean>
  reload(): boolean
  report(error: unknown): void
}

export const browserRecovery = (report: (error: unknown) => void): Recovery => ({
  waits: [500, 1_500, 3_000],
  wait: (pause) => new Promise((done) => setTimeout(done, pause)),
  newerBuild: () => servesNewerBuild(),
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
    if ((await recovery.newerBuild()) && recovery.reload()) return new Promise<never>(() => undefined)
    recovery.report(error)
    return undefined
  }
}
