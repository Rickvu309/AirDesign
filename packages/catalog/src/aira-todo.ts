import * as z from "zod/v4"

const maxTasks = 32
const input = z.strictObject({
  tasks: z.array(z.string().trim().min(1).max(100)).min(1).max(maxTasks),
  completed: z.number().int().min(0).max(maxTasks),
})

const { $schema: _schema, ...inputSchema } = z.toJSONSchema(input, { io: "input" })

export const airaTodoTool = {
  name: "airdesign_todo",
  description:
    "Show a Todo in Aira's dock for a long request. Send the full ordered list of short task titles, including future tasks. Set completed to 0 initially. The first unfinished task is active. After completing it, send the full list again with completed increased by one. Keep completed titles in place and revise upcoming tasks when needed.",
  input_schema: inputSchema,
}

export function readAiraTodo(raw: unknown) {
  const parsed = input.safeParse(raw)
  if (!parsed.success || parsed.data.completed > parsed.data.tasks.length) return undefined
  return { tasks: Object.freeze(parsed.data.tasks), completed: parsed.data.completed }
}

export type AiraTodo = Readonly<NonNullable<ReturnType<typeof readAiraTodo>>>
