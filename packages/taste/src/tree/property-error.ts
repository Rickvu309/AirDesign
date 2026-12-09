export class BlockPropertyError extends Error {
  readonly field: string

  constructor(field: string, note: string) {
    super(note)
    this.field = field
  }
}

export class PartPropertyError extends BlockPropertyError {
  readonly value: unknown

  constructor(refused: BlockPropertyError, value: unknown) {
    super(refused.field, refused.message)
    this.value = value
  }
}
