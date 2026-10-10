import { addMonths, format, startOfMonth } from 'date-fns'
import { profitAndLoss, type State } from '@/lib/store'
import type { Sale, User } from '@/lib/types'

export type PnlSlice = Pick<State, 'sales' | 'expenses' | 'salaryPayments' | 'trips'>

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

export const pctDelta = (cur: number, prev: number) => (prev ? ((cur - prev) / Math.abs(prev)) * 100 : undefined)

export const pctOf = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0)

// GST back-calculation per line: discounts/points spread pro-rata like computeBill, returned qty excluded.
export function gstLines(sale: Sale) {
  const factor = sale.subtotal ? (sale.total + sale.pointsRedeemed) / sale.subtotal : 0
  return sale.items.map((i) => {
    const gross = i.price * (i.qty - (i.returnedQty ?? 0)) * factor
    const tax = gross - gross / (1 + i.gstRate / 100)
    return { rate: i.gstRate, gross, taxable: gross - tax, tax, igst: sale.interState }
  })
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  a.click()
  URL.revokeObjectURL(url)
}
