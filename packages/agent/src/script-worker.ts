import { parentPort, receiveMessageOnPort, type MessagePort } from "node:worker_threads"
import { newQuickJSWASMModuleFromVariant, type QuickJSContext, type QuickJSHandle } from "quickjs-emscripten-core"

export type ScriptLimits = {
  readonly memory: number
  readonly stack: number
  readonly logs: number
  readonly chars: number
  readonly spinMs: number
}

export type ScriptJob = {
  readonly script: string
  readonly hidden: readonly string[]
  readonly port: MessagePort
  readonly flag: Int32Array
}

export type ScriptStart = { readonly verbs: readonly string[]; readonly limits: ScriptLimits; readonly standIn: string }

export type OpReply =
  | { readonly ok: true; readonly value?: unknown; readonly json?: string; readonly standIn?: true }
  | { readonly ok: false; readonly message: string }

export type FromScript =
  | { readonly kind: "op"; readonly verb: string; readonly json: string | undefined }
  | { readonly kind: "log"; readonly text: string }
  | { readonly kind: "done"; readonly ok: true; readonly result: unknown }
  | {
      readonly kind: "done"
      readonly ok: false
      readonly name: string
      readonly message: string
      readonly line?: number
    }

const quickjs = await newQuickJSWASMModuleFromVariant(import("@jitl/quickjs-wasmfile-release-sync"))

const shown = (value: unknown) => (typeof value === "string" ? value : (JSON.stringify(value) ?? String(value)))
const replyTries = 1000
const counted = (count: number) => count.toLocaleString("en")
const cut = (text: string, chars: number) =>
  text.length <= chars ? text : `${text.slice(0, chars)}… (cut at ${counted(chars)} characters)`

function lineOf(stack: unknown): number | undefined {
  const found = /script\.js:(\d+)/.exec(typeof stack === "string" ? stack : "")
  return found === null ? undefined : Number(found[1])
}

function thrown(error: unknown, chars: number): Omit<Extract<FromScript, { ok: false }>, "kind" | "ok"> {
  if (typeof error !== "object" || error === null) return { name: "Error", message: cut(shown(error), chars) }
  const { name, message, stack } = error as { name?: unknown; message?: unknown; stack?: unknown }
  const line = lineOf(stack)
  return {
    name: typeof name === "string" ? cut(name, chars) : "Error",
    message: cut(typeof message === "string" ? message : shown(error), chars),
    ...(line === undefined ? {} : { line }),
  }
}

type Sandbox = { readonly vm: QuickJSContext; readonly dispose: () => void; job?: ScriptJob }

function sandbox(start: ScriptStart): Sandbox {
  const vm = quickjs.newContext()
  vm.runtime.setMemoryLimit(start.limits.memory)
  vm.runtime.setMaxStackSize(start.limits.stack)
  const json = vm.getProp(vm.global, "JSON")
  const parse = vm.getProp(json, "parse")
  const stringify = vm.getProp(json, "stringify")
  json.dispose()
  const standIn = vm.unwrapResult(
    vm.evalCode(
      `(() => { const mark = () => ${JSON.stringify(start.standIn)}; const p = new Proxy(() => {}, { get: (_, key) => key === Symbol.toPrimitive || key === "toJSON" || key === "toString" ? mark : key === Symbol.iterator ? function* () {} : p, apply: () => p, has: () => false, ownKeys: () => [] }); return p })()`,
    ),
  )
  const named = vm.unwrapResult(
    vm.evalCode('(key, value) => typeof value === "number" && !Number.isFinite(value) ? String(value) : value'),
  )
  const box: Sandbox = {
    vm,
    dispose: () => {
      parse.dispose()
      stringify.dispose()
      standIn.dispose()
      named.dispose()
      vm.dispose()
    },
  }
  const send = (message: FromScript) => box.job?.port.postMessage(message)
  const textOf = (arg: QuickJSHandle | undefined) => {
    if (arg === undefined) return undefined
    const text = vm.unwrapResult(vm.callFunction(stringify, vm.undefined, arg, named))
    try {
      return vm.typeof(text) === "string" ? vm.getString(text) : undefined
    } finally {
      text.dispose()
    }
  }
  const intoScript = (reply: Extract<OpReply, { ok: true }>): QuickJSHandle => {
    if (reply.standIn === true) return standIn.dup()
    if (typeof reply.value === "string") return vm.newString(reply.value)
    if (reply.json === undefined) return vm.undefined
    const text = vm.newString(reply.json)
    try {
      return vm.unwrapResult(vm.callFunction(parse, vm.undefined, text))
    } finally {
      text.dispose()
    }
  }
  for (const verb of start.verbs) {
    const operation = vm.newFunction(verb, (arg) => {
      const job = box.job
      if (job === undefined) throw new Error(`${verb} has no script to answer.`)
      send({ kind: "op", verb, json: textOf(arg) })
      const until = performance.now() + start.limits.spinMs
      while (Atomics.load(job.flag, 0) === 0 && performance.now() < until);
      Atomics.wait(job.flag, 0, 0)
      Atomics.store(job.flag, 0, 0)
      let reply = receiveMessageOnPort(job.port)?.message as OpReply | undefined
      for (let tries = replyTries; reply === undefined && tries > 0; tries -= 1) {
        Atomics.wait(job.flag, 0, 0, 1)
        reply = receiveMessageOnPort(job.port)?.message as OpReply | undefined
      }
      if (reply === undefined) throw new Error(`${verb} got no answer.`)
      if (!reply.ok) throw new Error(reply.message)
      return intoScript(reply)
    })
    vm.setProp(vm.global, verb, operation)
    operation.dispose()
  }
  let printed = 0
  let room = start.limits.chars
  const print = vm.newFunction("print", (...args) => {
    if (room < 0) return
    printed += 1
    if (printed > start.limits.logs) {
      room = -1
      send({ kind: "log", text: `Logs were cut at ${counted(start.limits.logs)} prints: print less.` })
      return
    }
    const text = args.map((each) => shown(vm.dump(each))).join(" ")
    if (text.length <= room) {
      room -= text.length
      send({ kind: "log", text })
      return
    }
    send({ kind: "log", text: `${text.slice(0, room)}…` })
    send({ kind: "log", text: `Logs were cut at ${counted(start.limits.chars)} characters: print less.` })
    room = -1
  })
  const logger = vm.newObject()
  vm.setProp(logger, "log", print)
  vm.setProp(vm.global, "console", logger)
  vm.setProp(vm.global, "print", print)
  logger.dispose()
  print.dispose()
  return box
}

function run(box: Sandbox, job: ScriptJob): void {
  box.job = job
  const { vm } = box
  const send = (message: FromScript) => job.port.postMessage(message)
  try {
    for (const name of job.hidden) vm.unwrapResult(vm.evalCode(`delete globalThis[${JSON.stringify(name)}]`)).dispose()
    const ran = vm.evalCode(job.script, "script.js")
    if (ran.error) {
      const error = vm.dump(ran.error) as unknown
      ran.error.dispose()
      send({ kind: "done", ok: false, ...thrown(error, start.limits.chars) })
    } else {
      const result = vm.dump(ran.value) as unknown
      ran.value.dispose()
      send({ kind: "done", ok: true, result })
    }
  } catch (error) {
    send({ kind: "done", ok: false, ...thrown(error, start.limits.chars) })
  } finally {
    box.dispose()
    job.port.close()
  }
}

const start = (await new Promise((resolve) => parentPort?.once("message", resolve))) as ScriptStart
let ready = sandbox(start)
parentPort?.on("message", (job: ScriptJob) => {
  const box = ready
  run(box, job)
  ready = sandbox(start)
})
