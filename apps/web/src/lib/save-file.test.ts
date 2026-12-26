import { afterEach, expect, it, vi } from "vitest"
import { saveFile } from "@/lib/save-file"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it("saves a file under its name, leaves nothing on the page, and lets the file go after a minute", () => {
  vi.useFakeTimers()
  const done: string[] = []
  const link = {
    href: "",
    download: "",
    click: () => void done.push(`click ${link.download} ${link.href}`),
    remove: () => void done.push("remove"),
  }
  vi.stubGlobal("document", { createElement: () => link, body: { append: () => void done.push("append") } })
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:film")
  const gone = vi.spyOn(URL, "revokeObjectURL").mockReturnValue()
  saveFile({ blob: new Blob(["film"]), name: "Kite.mp4" })
  expect(done).toEqual(["append", "click Kite.mp4 blob:film", "remove"])
  expect(gone).not.toHaveBeenCalled()
  vi.advanceTimersByTime(60_000)
  expect(gone).toHaveBeenCalledWith("blob:film")
})
