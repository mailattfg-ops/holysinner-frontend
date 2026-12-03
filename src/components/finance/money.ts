import { addMonths, format, startOfMonth } from 'date-fns'
import { profitAndLoss, type PnlInput } from '@/lib/money'
import type { User } from '@/lib/types'

export type PnlSlice = PnlInput

/** Month window [from, to) — offset 0 = this month, -1 = last month. */
export function monthWindow(offset = 0, now = new Date()) {
  const from = startOfMonth(addMonths(now, offset))
  return { from, to: addMonths(from, 1), key: format(from, 'yyyy-MM'), label: format(from, 'MMM') }
}

/** Last n calendar months, oldest first, each with its P&L. */
export function monthlyPnl(s: PnlSlice, n = 6, now = new Date()) {
  return Array.from({ length: n }, (_, i) => {
    const m = monthWindow(i - n + 1, now)
    return { ...m, ...profitAndLoss(s, m.from, m.to) }
  })
}

export type PeriodKey = 'this' | 'last' | '3m' | '6m'
export const PERIOD_LABEL: Record<PeriodKey, string> = { this: 'This month', last: 'Last month', '3m': 'Last 3 months', '6m': 'Last 6 months' }

export function periodRange(p: PeriodKey, now = new Date()) {
  const thisM = monthWindow(0, now)
  if (p === 'this') return { from: thisM.from, to: thisM.to }
  if (p === 'last') return { from: monthWindow(-1, now).from, to: thisM.from }
  return { from: monthWindow(p === '3m' ? -2 : -5, now).from, to: thisM.to }
}

export const inRange = (d: string, from: Date, to: Date) => { const t = new Date(d).getTime(); return t >= from.getTime() && t < to.getTime() }

export const holdersOf = (users: User[]) => users.filter((u) => (u.sharePct ?? 0) > 0)

export const pctOf = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0)
