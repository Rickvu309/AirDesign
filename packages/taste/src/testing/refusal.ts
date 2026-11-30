import { BlockPropertyError, block, formats, styles } from "../index.js"

export function refusal(name: string, props: object): BlockPropertyError {
  const { theme } = styles[0]!
  try {
    block(name, props, { theme, size: formats[0]!.size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`${name} drew ${JSON.stringify(props)}`)
}
