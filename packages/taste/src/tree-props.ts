import { bytesOf, limits } from "@airdesign/doom"

import { type Finding, type Property, findings, text } from "./block-props.js"

export type Branch = {
  readonly text: string
  readonly status?: Finding
  readonly children?: readonly Branch[]
}

export function branches(fallback: readonly Branch[], deepest: number): Property<readonly Branch[]> {
  const words = text("")
  const keys: ReadonlySet<string> = new Set(["text", "status", "children"])
  const isBranch = (value: unknown, depth: number): value is Branch => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false
    const { text: said, status, children } = value as Record<string, unknown>
    return (
      Object.keys(value).every((key) => keys.has(key)) &&
      words.accepts(said) &&
      said.trim() !== "" &&
      (status === undefined || findings.some((each) => each === status)) &&
      (children === undefined || isList(children, depth + 1))
    )
  }
  const isList = (value: unknown, depth: number): value is readonly Branch[] =>
    Array.isArray(value) && depth <= deepest && value.every((each) => isBranch(each, depth))
  return {
    type: `a list of { text, status?, children? }, status ${findings.join(", ")}, at most ${String(deepest)} levels deep`,
    default: fallback,
    accepts: (value): value is readonly Branch[] =>
      isList(value, 1) && bytesOf(JSON.stringify(value)) <= limits.valueBytes,
  }
}

export type Answer = {
  readonly answer: string
  readonly question?: string
  readonly answers?: readonly Answer[]
  readonly outcome?: string
}

export function answers(fallback: readonly Answer[], deepest: number): Property<readonly Answer[]> {
  const words = text("")
  const keys: ReadonlySet<string> = new Set(["answer", "question", "answers", "outcome"])
  const isAnswer = (value: unknown, depth: number): value is Answer => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false
    const { answer, question, answers: next, outcome } = value as Record<string, unknown>
    return (
      Object.keys(value).every((key) => keys.has(key)) &&
      words.accepts(answer) &&
      (question === undefined || words.accepts(question)) &&
      (outcome === undefined || words.accepts(outcome)) &&
      (next === undefined || isList(next, depth + 1))
    )
  }
  const isList = (value: unknown, depth: number): value is readonly Answer[] =>
    Array.isArray(value) && depth <= deepest && value.every((each) => isAnswer(each, depth))
  return {
    type: `a list of { answer, question?, answers?, outcome? }: answer labels the branch; the branch then asks a question with its own answers, or ends in an outcome; at most ${String(deepest)} questions deep`,
    default: fallback,
    accepts: (value): value is readonly Answer[] =>
      isList(value, 1) && bytesOf(JSON.stringify(value)) <= limits.valueBytes,
  }
}

export type SubGoal = {
  readonly goal: string
  readonly measure?: string
  readonly subgoals?: readonly SubGoal[]
}

export function subgoals(fallback: readonly SubGoal[], deepest: number): Property<readonly SubGoal[]> {
  const words = text("")
  const keys: ReadonlySet<string> = new Set(["goal", "measure", "subgoals"])
  const isGoal = (value: unknown, depth: number): value is SubGoal => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false
    const { goal, measure, subgoals: next } = value as Record<string, unknown>
    return (
      Object.keys(value).every((key) => keys.has(key)) &&
      words.accepts(goal) &&
      (goal as string).trim() !== "" &&
      (measure === undefined || words.accepts(measure)) &&
      (next === undefined || isList(next, depth + 1))
    )
  }
  const isList = (value: unknown, depth: number): value is readonly SubGoal[] =>
    Array.isArray(value) && depth <= deepest && value.every((each) => isGoal(each, depth))
  return {
    type: `a list of { goal, measure?, subgoals? }: goal names a change in a measure, measure gives its target, current value or status; at most ${String(deepest)} levels below the goal`,
    default: fallback,
    accepts: (value): value is readonly SubGoal[] =>
      isList(value, 1) && bytesOf(JSON.stringify(value)) <= limits.valueBytes,
  }
}
