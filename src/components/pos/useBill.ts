import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { computeBill, gstRateFor, manualDiscountLimit, redeemablePoints } from '@/lib/billing'
import { inr } from '@/lib/format'
import { productMap, useStore, variantMap, type CartLine } from '@/lib/store'
import type { PayMode } from '@/lib/types'

export type TenderMode = 'cash' | 'upi' | 'card' | 'split'
export type SplitKey = 'cash' | 'upi' | 'card'
export interface Pay { mode: TenderMode; tendered: string; split: Record<SplitKey, string>; cnNo?: string }
const PAY0: Pay = { mode: 'cash', tendered: '', split: { cash: '', upi: '', card: '' } }
const n = (s: string) => Math.max(0, Number(s) || 0)

// All POS bill state + derived totals in one place; Pos owns it, cart/sheet render it.
export function useBill() {
  const products = useStore((s) => s.products)
  const variants = useStore((s) => s.variants)
  const customers = useStore((s) => s.customers)
  const offers = useStore((s) => s.offers)
  const creditNotes = useStore((s) => s.creditNotes)
  const pointValue = useStore((s) => s.settings.pointValue)
  const maxDiscountPct = useStore((s) => s.settings.maxDiscountPct)
  const role = useStore((s) => s.users.find((u) => u.id === s.currentUserId)?.role)

  const [lines, setLines] = useState<CartLine[]>([])
  const [customerId, setCustomerId] = useState<string>()
  const [offerCode, setOfferCode] = useState<string>()
  const [manual, setManual] = useState('')
  const [redeem, setRedeem] = useState(false)
  const [pay, setPay] = useState<Pay>(PAY0)
  const [flash, setFlash] = useState({ id: '', n: 0 })

  const vmap = useMemo(() => variantMap(variants), [variants])
  const pmap = useMemo(() => productMap(products), [products])
  const rows = useMemo(() => lines.map((l) => {
    const v = vmap.get(l.variantId)!
    const p = pmap.get(v.productId)!
    return { ...l, v, p, price: p.price, gstRate: gstRateFor(p.price) }
  }), [lines, vmap, pmap])

  const customer = customers.find((c) => c.id === customerId)
  const offer = offers.find((o) => o.code === offerCode)
  const manualDiscount = n(manual)
  const pre = computeBill(rows, { offer, manualDiscount })
  const pointsToRedeem = redeem && customer
    ? redeemablePoints(customer.loyaltyPoints, pre.subtotal - pre.offerDiscount - pre.manualDiscount, pointValue)
    : 0
  const totals = computeBill(rows, { offer, manualDiscount, pointsRedeemed: pointsToRedeem * pointValue })
  const items = lines.reduce((t, l) => t + l.qty, 0)

  const cn = creditNotes.find((c) => c.no === pay.cnNo)
  const cnAmount = cn ? Math.min(cn.balance, totals.total) : 0
  const due = totals.total - cnAmount

  const payments: { mode: PayMode; amount: number }[] = []
  if (cnAmount) payments.push({ mode: 'credit-note', amount: cnAmount })
  let payError = ''
  let change = 0
  if (due > 0) {
    if (pay.mode === 'split') {
      const parts = (Object.keys(pay.split) as SplitKey[]).map((k) => ({ mode: k, amount: n(pay.split[k]) })).filter((p) => p.amount > 0)
      const sum = parts.reduce((t, p) => t + p.amount, 0)
      if (sum !== due) payError = sum < due ? `${inr(due - sum)} still to allocate` : `${inr(sum - due)} over the total`
      payments.push(...parts)
    } else {
      payments.push({ mode: pay.mode, amount: due })
      if (pay.mode === 'cash' && pay.tendered) {
        change = n(pay.tendered) - due
        if (change < 0) payError = `Tendered is ${inr(-change)} short`
      }
    }
  }
  // The same limits the server enforces, so the cashier sees them before charging.
  const discountLimit = manualDiscountLimit(pre.subtotal, role, maxDiscountPct)
  const error = !lines.length ? 'Cart is empty'
    : manualDiscount > discountLimit ? `Discount limit ${inr(discountLimit)} (${maxDiscountPct}%)`
    : cn?.customerId && cn.customerId !== customerId ? `${cn.no} belongs to another customer`
    : payError

  const add = (variantId: string) => {
    const v = vmap.get(variantId)
    if (!v) return
    const inCart = lines.find((l) => l.variantId === variantId)?.qty ?? 0
    if (inCart >= v.stockOffline) {
      toast.error(v.stockOffline ? `Only ${v.stockOffline} in store for ${variantId}` : `${pmap.get(v.productId)?.name} (${v.size}/${v.color}) is out of stock`)
      return
    }
    // Decide from the latest lines, not this render's: two scans in the same instant must make one line of 2.
    setLines((ls) => (ls.some((l) => l.variantId === variantId)
      ? ls.map((l) => (l.variantId === variantId ? { ...l, qty: l.qty + 1 } : l))
      : [{ variantId, qty: 1 }, ...ls]))
    setFlash((f) => ({ id: variantId, n: f.n + 1 }))
  }
  const setQty = (variantId: string, qty: number) => {
    const max = vmap.get(variantId)?.stockOffline ?? 0
    if (qty > max) return toast.error(`Only ${max} in store`)
    setLines((ls) => (qty <= 0 ? ls.filter((l) => l.variantId !== variantId) : ls.map((l) => (l.variantId === variantId ? { ...l, qty } : l))))
  }

  // returns an error message, or '' when applied
  const applyOffer = (code: string) => {
    const o = offers.find((x) => x.code.toLowerCase() === code.trim().toLowerCase())
    if (!o) return 'Invalid code'
    if (!o.active) return 'This offer has expired'
    if (pre.subtotal < o.minBill) return `Needs a bill of ${inr(o.minBill)}+`
    setOfferCode(o.code)
    return ''
  }

  const reset = () => {
    setLines([]); setCustomerId(undefined); setOfferCode(undefined); setManual(''); setRedeem(false); setPay(PAY0)
  }
  const load = (l: CartLine[], cId?: string) => { reset(); setLines(l); setCustomerId(cId) }

  return {
    lines, rows, items, customer, customerId, setCustomerId: (id?: string) => { setCustomerId(id); setRedeem(false) },
    offer, offerCode, setOfferCode, applyOffer, manual, setManual, redeem, setRedeem, pointsToRedeem,
    pay, setPay, cn, cnAmount, due, payments, change, error, totals, flash,
    add, setQty, reset, load,
  }
}

export type Bill = ReturnType<typeof useBill>
