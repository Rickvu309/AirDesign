export const mixes = ["blocks", "plain", "values", "together"] as const

export type Mix = (typeof mixes)[number]

export const plainActs = [
  "rename",
  "move",
  "type",
  "create",
  "delete",
  "reparent",
  "undo",
  "redo",
  "undo run",
  "offline or online",
  "reload",
  "crash",
  "restyle",
] as const

export const blockActs = [
  "place block",
  "data change",
  "style switch",
  "edit in block",
  "copy block",
  "detach from block",
] as const

export const agentActs = ["agent write", "agent write", "agent place block", "agent call"] as const

export const plainAgentKinds = 2

export const operations = [
  ...plainActs,
  "place block",
  "data change",
  "style switch",
  "recolour",
  "retype",
  "hide",
  "duplicate",
  "paste",
  "detach by delete",
  "detach by move",
  "agent rename",
  "agent move",
  "agent recolour",
  "agent reparent",
  "agent place block",
  "agent call data then look",
  "agent call look then data",
  "agent place saved block",
  "agent save block",
  "agent sets values",
  "agent clears values",
] as const

export type Operation = (typeof operations)[number]

export const plainKinds = plainActs.length

export const blockKinds = blockActs.length

export const agentKinds = agentActs.length

export const valuesAgentKinds = agentKinds + 1
