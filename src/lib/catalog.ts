// The catalogue's categories, size runs and HSN codes (built from the shared seed table), and the stock rules that
// Inventory, the dashboard and the alerts bell all use, so the three always show the same numbers.
import { CATEGORY_INFO } from './seed'
import type { Category, Product, Sale, Variant } from './types'

export { APPAREL_SIZES, SHOE_SIZES } from './seed'
export const CATEGORIES = Object.keys(CATEGORY_INFO) as Category[]
const byCategory = <T>(pick: (c: (typeof CATEGORY_INFO)[Category]) => T) =>
  Object.fromEntries(CATEGORIES.map((c) => [c, pick(CATEGORY_INFO[c])])) as Record<Category, T>
export const SIZE_PRESET = byCategory((c) => c.sizes)
export const HSN = byCategory((c) => c.hsn)

export const DAY = 86_400_000

export const totalQty = (v: Variant) => v.stockOffline + v.stockOnline
export const isLow = (v: Variant) => totalQty(v) <= v.reorderLevel

// Last sale date per product (dead stock, fast movers).
export function lastSoldByProduct(sales: Sale[]) {
  const m = new Map<string, string>()
  for (const s of sales) for (const i of s.items) if ((m.get(i.productId) ?? '') < s.date) m.set(i.productId, s.date)
  return m
}

export type DeadAction = 'Clearance 30%' | 'Bundle offer' | 'Return to supplier' | 'Move online'
export interface DeadRow { product: Product; lastSold?: string; idleDays: number; units: number; online: number; value: number; action: DeadAction }

// Products in stock with no sale for `days` (and older than that). `value` is NaN where the server hides cost.
export function deadStock(products: Product[], variants: Variant[], sales: Sale[], days: number, now = Date.now()): DeadRow[] {
  const last = lastSoldByProduct(sales)
  const byProduct = new Map<string, Variant[]>()
  for (const v of variants) byProduct.set(v.productId, [...(byProduct.get(v.productId) ?? []), v])
  const rows: DeadRow[] = []
  for (const p of products) {
    if (now - new Date(p.createdAt).getTime() < days * DAY) continue
    const lastSold = last.get(p.id)
    if (lastSold && now - new Date(lastSold).getTime() < days * DAY) continue
    const vs = byProduct.get(p.id) ?? []
    const units = vs.reduce((t, v) => t + totalQty(v), 0)
    if (!units) continue
    const online = vs.reduce((t, v) => t + v.stockOnline, 0)
    const idleDays = Math.floor((now - new Date(lastSold ?? p.createdAt).getTime()) / DAY)
    const value = units * p.cost
    // ponytail: rule-of-thumb heuristic for the demo; real build would use sell-through rate per category
    const action: DeadAction = !lastSold && idleDays > 240 ? 'Return to supplier'
      : online === 0 ? 'Move online'
      : value > 15000 ? 'Clearance 30%'
      : 'Bundle offer'
    rows.push({ product: p, lastSold, idleDays, units, online, value, action })
  }
  return rows.sort((a, b) => b.value - a.value)
}
