import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { AiraTasks } from "./aira-tasks"

it("leaves a tool from an interrupted reply out of Todo", () => {
  const view = renderToStaticMarkup(
    <AiraTasks
      steps={[{ kind: "tool", id: "draft", name: "airdesign_execute", state: "stopped" }]}
      history={[]}
      activeTool={undefined}
    />,
  )
  expect(view).toBe("")
})
