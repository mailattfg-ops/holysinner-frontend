import type { Offer } from './types'

// GST on apparel & footwear (Sept 2025 slabs): ≤ ₹2500 per piece → 5%, above → 18%
export const gstRateFor = (unitPrice: number) => (unitPrice <= 2500 ? 5 : 18)

export const round2 = (n: number) => Math.round(n * 100) / 100

export interface BillLine { price: number; qty: number; gstRate: number }

export interface BillOpts {
  manualDiscount?: number // flat ₹
  offer?: Offer
  pointsRedeemed?: number // ₹ value
  interState?: boolean
}

export interface BillTotals {
  subtotal: number
  offerDiscount: number
  manualDiscount: number
  pointsRedeemed: number
  discount: number // offer + manual (excludes points: points are a payment-like reduction)
  taxable: number
  cgst: number
  sgst: number
  igst: number
  taxTotal: number
  roundOff: number
  total: number
  slabs: { rate: number; taxable: number; tax: number }[]
}

export function offerDiscountFor(offer: Offer | undefined, subtotal: number) {
  if (!offer || !offer.active || subtotal < offer.minBill) return 0
  return round2(offer.type === 'percent' ? (subtotal * offer.value) / 100 : Math.min(offer.value, subtotal))
}

// Prices are GST-inclusive. Discounts are spread across lines pro-rata, then tax is backed out per slab.
export function computeBill(lines: BillLine[], opts: BillOpts = {}): BillTotals {
  const subtotal = round2(lines.reduce((s, l) => s + l.price * l.qty, 0))
  const offerDiscount = offerDiscountFor(opts.offer, subtotal)
  const manualDiscount = Math.min(opts.manualDiscount ?? 0, subtotal - offerDiscount)
  const pointsRedeemed = Math.min(opts.pointsRedeemed ?? 0, subtotal - offerDiscount - manualDiscount)
  const reduction = offerDiscount + manualDiscount + pointsRedeemed
  const factor = subtotal ? (subtotal - reduction) / subtotal : 0

  const bySlab = new Map<number, number>()
  for (const l of lines) bySlab.set(l.gstRate, (bySlab.get(l.gstRate) ?? 0) + l.price * l.qty * factor)
  const slabs = [...bySlab].map(([rate, gross]) => {
    const taxable = round2(gross / (1 + rate / 100))
    return { rate, taxable, tax: round2(gross - taxable) }
  })
  const taxTotal = round2(slabs.reduce((s, x) => s + x.tax, 0))
  const taxable = round2(slabs.reduce((s, x) => s + x.taxable, 0))
  const exact = round2(subtotal - reduction)
  const total = Math.round(exact)
  const half = round2(taxTotal / 2)
  return {
    subtotal, offerDiscount, manualDiscount, pointsRedeemed,
    discount: round2(offerDiscount + manualDiscount),
    taxable,
    cgst: opts.interState ? 0 : half,
    sgst: opts.interState ? 0 : round2(taxTotal - half),
    igst: opts.interState ? taxTotal : 0,
    taxTotal, roundOff: round2(total - exact), total, slabs,
  }
}

export const pointsEarned = (total: number, per100: number) => Math.floor(total / 100) * per100

// Splits net profit by share %; last holder absorbs rounding so the parts always sum to the whole.
export function splitProfit(net: number, holders: { id: string; sharePct: number }[]) {
  let given = 0
  return holders.map((h, i) => {
    const amount = i === holders.length - 1 ? round2(net - given) : round2((net * h.sharePct) / 100)
    given += amount
    return { id: h.id, sharePct: h.sharePct, amount }
  })
}

// EAN-13 check digit
export function ean13(base12: string) {
  const sum = base12.split('').reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0)
  return base12 + ((10 - (sum % 10)) % 10)
}
