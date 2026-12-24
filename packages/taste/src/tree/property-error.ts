export class BlockPropertyError extends Error {
  readonly field: string
  wider: number | undefined

  constructor(field: string, note: string, wider?: number) {
    super(note)
    this.field = field
    this.wider = wider
  }

  reworded(note: string, scale: number): this {
    this.message = note
    if (this.wider !== undefined) this.wider = Math.ceil(this.wider * scale)
    return this
  }
}

export class PartPropertyError extends BlockPropertyError {
  readonly value: unknown

  constructor(refused: BlockPropertyError, value: unknown) {
    super(refused.field, refused.message)
    this.value = value
  }
}
