import { gstRateFor } from '@/lib/billing'
import { lastSoldByProduct } from '@/lib/store'
import type { Category, Product, Sale, Variant } from '@/lib/types'

export const CATEGORIES: Category[] = [
  'Shirts', 'T-Shirts', 'Jeans', 'Trousers', 'Ethnic', 'Jackets', 'Sneakers', 'Formal Shoes', 'Sandals', 'Accessories',
]

const APPAREL = ['S', 'M', 'L', 'XL', 'XXL']
const WAIST = ['28', '30', '32', '34', '36']
const SHOE = ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10']
export const SIZE_PRESET: Record<Category, string[]> = {
  Shirts: APPAREL, 'T-Shirts': APPAREL, Ethnic: APPAREL, Jackets: APPAREL,
  Jeans: WAIST, Trousers: WAIST,
  Sneakers: SHOE, 'Formal Shoes': SHOE, Sandals: SHOE,
  Accessories: ['Free'],
}
export const HSN: Record<Category, string> = {
  Shirts: '6205', 'T-Shirts': '6109', Jeans: '6203', Trousers: '6203', Ethnic: '6211', Jackets: '6201',
  Sneakers: '6404', 'Formal Shoes': '6403', Sandals: '6402', Accessories: '4203',
}

export const DAY = 86400000

// margin on the GST-exclusive selling price
export function marginPct(price: number, cost: number) {
  const net = price / (1 + gstRateFor(price) / 100)
  return net ? ((net - cost) / net) * 100 : 0
}

export const totalQty = (v: Variant) => v.stockOffline + v.stockOnline
export const isLow = (v: Variant) => totalQty(v) <= v.reorderLevel

// red low / amber near / normal
export function levelClass(qty: number, reorder: number) {
  if (qty <= reorder) return 'bg-primary/12 text-primary ring-primary/25'
  if (qty <= reorder * 2) return 'bg-amber-500/12 text-amber-700 ring-amber-500/25 dark:text-amber-400'
  return 'bg-muted/60 text-foreground ring-border'
}

export type DeadAction = 'Clearance 30%' | 'Bundle offer' | 'Return to supplier' | 'Move online'
export interface DeadRow { product: Product; lastSold?: string; idleDays: number; units: number; online: number; value: number; action: DeadAction }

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
