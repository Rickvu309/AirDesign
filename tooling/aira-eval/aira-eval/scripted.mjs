import { service } from "./briefs.mjs"

const turnFile = new URL("./fixtures/tool.sse", import.meta.url).href
const replyFile = new URL("./fixtures/reply.sse", import.meta.url).href

export function scripted({ id, brief, deck, slides, fold, doom }) {
  const scripts = []
  const tool = (name, input) =>
    scripts.push({
      name: turnFile,
      request: `req_smoke_${scripts.length + 1}`,
      fill: {
        id: `toolu_smoke_${scripts.length + 1}`,
        tool: `airdesign_${name}`,
        input: JSON.stringify(JSON.stringify(input)),
      },
    })
  const edit = (script, summary) => tool("execute", { deck, script, summary })
  const finish = (text) => {
    scripts.push({ name: replyFile, request: "req_smoke_done", fill: { text: JSON.stringify(text) } })
    return scripts
  }
  const first = JSON.stringify(slides[0].id)
  const title = (slide) => doom.childrenOf(fold, slide.id).find((node) => node.text?.chars === "Renewal forecast").id
  if (id === "results-grid") {
    edit(
      `insert({ parent: ${first}, kind: "block", block: "table", box: { x: 120, y: 300 }, rows: [["Metric", "Value"], ["Revenue", "$4.2M"], ["Customers", "1,280"], ["Churn", "2.1%"]] })\nscreenshot({ target: ${first} })`,
      "Add the results grid",
    )
    return finish("The current slide now shows revenue, customers and churn.")
  }
  if (id === "renewal-title") {
    edit(
      `update({ target: ${JSON.stringify(title(slides[0]))}, text: "Renewals are ahead of plan" })\nscreenshot({ target: ${first} })`,
      "Update the renewal heading",
    )
    return finish("Updated one slide.")
  }
  if (id === "service-footer") {
    const updates = slides.flatMap((slide) =>
      doom
        .childrenOf(fold, slide.id)
        .filter((node) => node.text?.chars === "Internal forecast")
        .map((node) => `update({ target: ${JSON.stringify(node.id)}, text: "Board forecast" })`),
    )
    edit(updates.join("\n"), "Update three forecast footers")
    return finish("Updated three slides.")
  }
  if (id === "service-restyle") {
    const tasks = ["Adjust the palette", "Check the slides"]
    tool("todo", { tasks, completed: 0 })
    edit(`variables(${JSON.stringify({ colors: service.restyleColors })})`, "Set the green editorial palette")
    tool("todo", { tasks, completed: 1 })
    for (let i = 0; i < slides.length; i += 4) {
      edit(
        slides
          .slice(i, i + 4)
          .map(({ id: slide }) => `screenshot({ target: ${JSON.stringify(slide)} })`)
          .join("\n"),
        "Review the slide paint",
      )
    }
    tool("todo", { tasks, completed: tasks.length })
    return finish("Restyled 12 slides.")
  }
  const tasks = ["Write the recommendation", "Build the deck"]
  tool("todo", { tasks, completed: 0 })
  for (let i = 0; i < brief.minSlides; i += 1) {
    const name = i === 0 ? brief.title : `Discussion ${i + 1}`
    edit(
      [
        `const s = ${i === 0 ? first : 'insert({ kind: "slide" })'}`,
        `insert({ parent: s, kind: "text", textStyle: "title", text: ${JSON.stringify(name)}, box: { x: 120, y: 110, w: 1680, h: 150 } })`,
        "screenshot({ target: s })",
      ].join("\n"),
      i === 0 ? "Write the recommendation" : `Build slide ${i + 1}`,
    )
    if (i === 0) tool("todo", { tasks, completed: 1 })
  }
  tool("todo", { tasks, completed: tasks.length })
  return finish(`Built a ${brief.minSlides}-slide deck.`)
}
