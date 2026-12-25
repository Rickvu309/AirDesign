export type Later<Value> = {
  readonly promise: Promise<Value>
  readonly resolve: (value: Value) => void
  readonly reject: (reason: unknown) => void
}

export function later<Value>(): Later<Value> {
  let resolve: Later<Value>["resolve"] = () => undefined
  let reject: Later<Value>["reject"] = () => undefined
  const promise = new Promise<Value>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}
