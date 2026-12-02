import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { AiraTasks } from "./aira-tasks"

it("shows the whole plan with one active task and a completion count", () => {
  const plan = { tasks: ["Review the outline", "Rewrite the opening", "Check the figures"], completed: 1 }
  const view = renderToStaticMarkup(<AiraTasks plan={plan} working />)
  expect(view).toContain("(1/3)")
  for (const task of plan.tasks) expect(view).toContain(task)
  expect(view.match(/aria-current="step"/g)).toHaveLength(1)
  const stopped = renderToStaticMarkup(<AiraTasks plan={plan} working={false} />)
  expect(stopped).toContain("(1/3)")
  expect(stopped).not.toContain('aria-current="step"')
})
