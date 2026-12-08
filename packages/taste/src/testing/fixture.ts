export type Sample = Readonly<Record<string, unknown>>

export type Fixture = {
  readonly sample?: Sample
  readonly variantSamples?: Readonly<Record<string, Sample>>
  readonly fixtureVariants?: Readonly<Record<string, Sample>>
  readonly variantProperty?: string
  readonly defaultVariant?: string
  readonly parts?: readonly string[]
  readonly deviations?: Readonly<Record<string, string>>
  readonly handEdit?: Readonly<Record<string, unknown>>
}
