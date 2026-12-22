import "./test-home.ts"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { scratchDir } from "./fixture.ts"
import { picturePrompt, type Call } from "./judge.ts"
import { askWith } from "./judge-ask.ts"
import type { Runner } from "./runner.ts"
import { loadTask, type Task } from "./task.ts"

const exhibitTask = path.join(import.meta.dirname, "..", "tasks", "exhibit", "task.json")

describe("the question a judge is asked", () => {
  const asked = async (task: Task) => {
    const prompts: string[] = []
    const runner = {
      launch: (judged: Task) => {
        prompts.push(judged.prompt)
        throw new Error("asked")
      },
      finish: () => undefined,
    } as unknown as Runner
    const folder = scratchDir("trial-judge-ask-")
    const call: Call = {
      id: "deck-1-ab",
      pair: "deck-1",
      brief: "deck",
      build: 1,
      model: "claude-opus-5-5",
      order: "ab",
      first: "a",
      second: "b",
    }
    await expect(askWith(task, runner)(call, folder, 1)).rejects.toThrow("asked")
    return prompts
  }

  it("is the exhibit question unless the task names its own", async () => {
    expect(await asked(loadTask(exhibitTask))).toEqual([picturePrompt])
    const deckTask = loadTask(path.join(import.meta.dirname, "..", "tasks", "deck-bench", "task.json"))
    expect(deckTask.pictureQuestion).toMatch(/^Two contact sheets/)
    expect(await asked(deckTask)).toEqual([deckTask.pictureQuestion])
  })
})
