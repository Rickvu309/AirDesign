import reload from "./reload-stamp.json" with { type: "json" }

export const reloadStamp: number = reload.stamp

export const reloadHeader = "x-airdesign-reload"

export function newerBuild(raw: string | null): boolean {
  return raw !== null && /^\d{1,6}$/.test(raw) && Number(raw) > reloadStamp
}
