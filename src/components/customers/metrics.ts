import { DAY } from '@/lib/catalog'
import { saleNet } from '@/lib/money'
import type { Customer, Sale } from '@/lib/types'

export interface CustStat { bills: number; spend: number; last?: string }
export type Segment = 'VIP' | 'Regular' | 'New' | 'Dormant'

export function statsByCustomer(sales: Sale[]) {
  const m = new Map<string, CustStat>()
  for (const s of sales) {
    if (!s.customerId) continue
    const x = m.get(s.customerId) ?? { bills: 0, spend: 0 }
    x.bills++
    x.spend += saleNet(s).revenue
    if (!x.last || s.date > x.last) x.last = s.date
    m.set(s.customerId, x)
  }
  return m
}

export const SEGMENTS: Record<Segment, (c: Customer, st: CustStat, now: number) => boolean> = {
  VIP: (_, st) => st.spend >= 25000,
  Regular: (_, st) => st.bills >= 3,
  New: (c, _, now) => now - new Date(c.createdAt).getTime() <= 30 * DAY,
  Dormant: (c, st, now) => now - new Date(st.last ?? c.createdAt).getTime() > 90 * DAY,
}

// badge priority: VIP beats everything; a new customer isn't "dormant"
export function segmentOf(c: Customer, st: CustStat, now: number): Segment | null {
  return (['VIP', 'New', 'Dormant', 'Regular'] as const).find((k) => SEGMENTS[k](c, st, now)) ?? null
}

export const SEG_CLASS: Record<Segment, string> = {
  VIP: 'bg-primary text-primary-foreground',
  Regular: 'bg-secondary text-secondary-foreground',
  New: 'border-emerald-500/40 text-emerald-700 dark:text-emerald-400',
  Dormant: 'border-border text-muted-foreground',
}
