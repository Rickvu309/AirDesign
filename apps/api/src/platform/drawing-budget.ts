export type Hold = { readonly ms: number; readonly pooled: boolean }

export type Budget = {
  admit(lane: string): Promise<Hold | undefined>
  spend(lane: string, ms: number, hold?: Hold): void
  readonly time?: () => number
}

export const drawingTime = {
  perAccountMs: 300_000,
  accountBurstMs: 60_000,
  windowMs: 3_600_000,
  newcomerShare: 0.25,
  newcomerBurstMs: 15_000,
  holdMs: 3_000,
} as const

const newcomerMs = 7 * 86_400_000

export const newcomer = (made: Date | "-infinity" | null, now: number): boolean =>
  made === null || (made !== "-infinity" && made.getTime() > now - newcomerMs)

type Level = { readonly level: number; readonly at: number }

const newcomerPool = "\u0000newcomers"
const judgedFor = 600_000
const levelsKept = 10_000

type BudgetOptions = {
  readonly now?: () => number
  readonly perAccountMs?: number
  readonly newcomer?: (lane: string) => Promise<boolean>
}

export class DrawingBudget implements Budget {
  private readonly levels = new Map<string, Level>()
  private readonly judged = new Map<string, { readonly newcomer: boolean; readonly until: number }>()
  private now: () => number
  private readonly perAccountMs: number
  private newcomer: (lane: string) => Promise<boolean>

  constructor(options: BudgetOptions) {
    this.now = options.now ?? (() => 0)
    this.perAccountMs = options.perAccountMs ?? drawingTime.perAccountMs
    this.newcomer = options.newcomer ?? (async () => false)
  }

  judge(newcomer: (lane: string) => Promise<boolean>, now: () => number): void {
    this.newcomer = newcomer
    this.now = now
    this.levels.clear()
    this.judged.clear()
  }

  readonly time = (): number => this.now()

  private hourly(lane: string): number {
    return lane === newcomerPool ? drawingTime.windowMs * drawingTime.newcomerShare : this.perAccountMs
  }

  private most(lane: string): number {
    return Math.min(this.hourly(lane), lane === newcomerPool ? drawingTime.newcomerBurstMs : drawingTime.accountBurstMs)
  }

  private level(lane: string): number {
    const held = this.levels.get(lane)
    if (held === undefined) return this.most(lane)
    return Math.min(this.most(lane), held.level + ((this.now() - held.at) * this.hourly(lane)) / drawingTime.windowMs)
  }

  private take(lane: string, ms: number): void {
    const level = this.level(lane) - ms
    this.levels.delete(lane)
    this.levels.set(lane, { level, at: this.now() })
    for (const [each] of this.levels) {
      if (this.levels.size <= levelsKept) break
      if (this.level(each) >= this.most(each)) this.levels.delete(each)
      else break
    }
  }

  private async isNewcomer(lane: string): Promise<boolean> {
    const known = this.judged.get(lane)
    if (known !== undefined && known.until > this.now()) return known.newcomer
    const newcomer = await this.newcomer(lane).catch(() => true)
    this.judged.delete(lane)
    this.judged.set(lane, { newcomer, until: this.now() + judgedFor })
    if (this.judged.size > levelsKept) this.judged.delete(this.judged.keys().next().value!)
    return newcomer
  }

  async admit(lane: string): Promise<Hold | undefined> {
    const pooled = await this.isNewcomer(lane)
    if (this.level(lane) <= 0 || (pooled && this.level(newcomerPool) <= 0)) return undefined
    this.take(lane, drawingTime.holdMs)
    if (pooled) this.take(newcomerPool, drawingTime.holdMs)
    return { ms: drawingTime.holdMs, pooled }
  }

  spend(lane: string, ms: number, hold?: Hold): void {
    this.take(lane, ms - (hold?.ms ?? 0))
    if (hold?.pooled === true) this.take(newcomerPool, ms - hold.ms)
  }
}
