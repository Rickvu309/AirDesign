export type ModelTool = {
  readonly name: string
  readonly description: string
  readonly input_schema: Readonly<Record<string, unknown>>
}

export function modelTool(
  name: string,
  description: string,
  schema: () => Readonly<Record<string, unknown>>,
): ModelTool {
  let built: Readonly<Record<string, unknown>> | undefined
  return {
    name,
    description,
    get input_schema() {
      return (built ??= schema())
    },
  }
}
