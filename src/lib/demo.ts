// The offline demo's stand-in for the API. Each function works out what the server would answer for the same
// request, from the demo's in-memory data, so the store applies a demo answer and a server answer the same way.
// ponytail: no real invoice series, oversell guard or ledger here (see progress.md "Known issues"); the server has them.
import { allocateFifo, computeBill, ean13, gstRateFor, pointsEarned, pointsToReverse, returnAmounts, returnsWholeBill, variantSkus } from './billing'
import type { SeedData } from './seed'
import type { CheckoutInput, ReturnInput } from './store'
import type { Channel, CreditNote, Customer, Product, Purchase, ReturnEntry, Sale, Transfer, Variant } from './types'

type Data = SeedData & { currentUserId: string }
export interface CheckoutResult { sale: Sale; variants: Variant[]; customer?: Customer; creditNote?: CreditNote }
export interface ReturnResult { return: ReturnEntry; sale: Sale; variants: Variant[]; creditNote?: CreditNote; customer?: Customer }

export const STOCK_KEY = { store: 'stockOffline', online: 'stockOnline' } as const satisfies Record<Channel, keyof Variant>
export const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
export const nowIso = () => new Date().toISOString()
const DEMO_FY = '26-27'
const BARCODE_PREFIX = '8904821' // as the backend's

export function demoCheckout(s: Data, input: CheckoutInput): CheckoutResult {
  const channel = input.channel ?? 'store'
  const key = STOCK_KEY[channel]
  const items = input.lines.map(({ variantId, qty }) => {
    const v = s.variants.find((x) => x.id === variantId)!
    const p = s.products.find((x) => x.id === v.productId)!
    return { variantId, productId: p.id, name: p.name, size: v.size, color: v.color, qty, price: p.price, cost: p.cost, gstRate: gstRateFor(p.price) }
  })
  const offer = s.offers.find((o) => o.code === input.offerCode)
  const bill = computeBill(items, { offer, manualDiscount: input.manualDiscount, pointsRedeemed: (input.pointsToRedeem ?? 0) * s.settings.pointValue, interState: input.interState })
  const storeCount = s.sales.filter((x) => x.channel === 'store').length
  const c = s.customers.find((x) => x.id === input.customerId)
  const earned = c ? pointsEarned(bill.total, s.settings.pointsPer100) : 0
  const sale: Sale = {
    id: uid('s'),
    invoiceNo: channel === 'store' ? `HS/${DEMO_FY}/${String(storeCount + 1).padStart(5, '0')}` : `#SHP${1001 + s.sales.length - storeCount}`,
    date: nowIso(), channel, customerId: input.customerId, items,
    subtotal: bill.subtotal, discount: bill.discount, offerCode: bill.offerDiscount ? offer?.code : undefined,
    pointsRedeemed: bill.pointsRedeemed, pointsEarned: earned, taxTotal: bill.taxTotal, total: bill.total,
    payments: input.payments, cashierId: s.currentUserId, interState: !!input.interState, status: 'paid',
  }
  const variants = input.lines.map((l) => { const v = s.variants.find((x) => x.id === l.variantId)!; return { ...v, [key]: Math.max(0, v[key] - l.qty) } })
  const customer = c && { ...c, loyaltyPoints: c.loyaltyPoints - (input.pointsToRedeem ?? 0) + earned }
  const cn = s.creditNotes.find((x) => x.no === input.creditNoteNo)
  const used = input.payments.find((p) => p.mode === 'credit-note')?.amount ?? 0
  return { sale, variants, customer, creditNote: cn && { ...cn, balance: Math.max(0, cn.balance - used) } }
}

export function demoReturn(s: Data, { saleId, items, mode, reason }: ReturnInput): ReturnResult {
  const bill = s.sales.find((x) => x.id === saleId)!
  const refunded = s.returns.filter((r) => r.saleId === saleId).reduce((t, r) => t + r.amount, 0)
  const amounts = returnAmounts(items.map((i) => ({ price: bill.items.find((x) => x.variantId === i.variantId)!.price, qty: i.qty })), bill, refunded, returnsWholeBill(bill.items, items))
  const lines = items.map((i, k) => ({ ...i, amount: amounts[k]! }))
  const amount = lines.reduce((t, l) => t + l.amount, 0)
  const creditNoteNo = mode !== 'refund' ? `CN-${101 + s.creditNotes.length}` : undefined // an exchange's note pays the replacement
  const entry: ReturnEntry = { id: uid('r'), saleId, date: nowIso(), items: lines, mode, amount, creditNoteNo, reason, userId: s.currentUserId }
  const qtyOf = (variantId: string) => items.find((i) => i.variantId === variantId)?.qty ?? 0
  const saleItems = bill.items.map((it) => ({ ...it, returnedQty: (it.returnedQty ?? 0) + qtyOf(it.variantId) }))
  const sale: Sale = { ...bill, items: saleItems, status: saleItems.every((it) => it.returnedQty >= it.qty) ? 'returned' : 'partial-return' }
  const key = STOCK_KEY[bill.channel]
  const variants = items.map((i) => { const v = s.variants.find((x) => x.id === i.variantId)!; return { ...v, [key]: v[key] + i.qty } })
  const creditNote = creditNoteNo ? { no: creditNoteNo, customerId: bill.customerId, amount, balance: amount, date: entry.date } : undefined
  const c = s.customers.find((x) => x.id === bill.customerId)
  const points = pointsToReverse(bill, refunded, amount)
  const customer = c && points ? { ...c, loyaltyPoints: Math.max(0, c.loyaltyPoints - points) } : undefined
  return { return: entry, sale, variants, creditNote, customer }
}

export function demoAddProduct(s: Data, p: Omit<Product, 'id' | 'createdAt' | 'hue'>, sizes: string[], colors: string[], stock: number) {
  const n = s.products.length + 1
  const product: Product = { ...p, id: `p${String(n).padStart(3, '0')}`, createdAt: nowIso(), hue: Math.floor(Math.random() * 360) }
  let barcodeNo = s.variants.length
  const variants: Variant[] = variantSkus(p.category, n, colors, sizes).map(({ sku, color, size }) => ({
    id: sku, productId: product.id, size, color,
    barcode: ean13(`${BARCODE_PREFIX}${String(++barcodeNo).padStart(5, '0')}`),
    stockOffline: stock, stockOnline: 0, reorderLevel: 3,
  }))
  return { product, variants }
}

export function demoTransfer(s: Data, variantId: string, qty: number, from: Channel) {
  const v = s.variants.find((x) => x.id === variantId)!
  const to = from === 'store' ? 'online' : 'store'
  const variant = { ...v, [STOCK_KEY[from]]: v[STOCK_KEY[from]] - qty, [STOCK_KEY[to]]: v[STOCK_KEY[to]] + qty }
  const transfer: Transfer = { id: uid('tr'), date: nowIso(), variantId, qty, from, userId: s.currentUserId }
  return { transfer, variant }
}

export function demoPurchase(s: Data, p: Omit<Purchase, 'id' | 'total'>) {
  const purchase: Purchase = { ...p, id: uid('pu'), total: p.items.reduce((t, i) => t + i.qty * i.cost, 0) }
  const key = STOCK_KEY[p.channel]
  const variants = s.variants.flatMap((v) => {
    const qty = p.items.filter((i) => i.variantId === v.id).reduce((t, i) => t + i.qty, 0)
    return qty ? [{ ...v, [key]: v[key] + qty }] : []
  })
  return { purchase, variants }
}

// Oldest unpaid bills first (the server's FIFO); `paid` is what actually fitted.
export function demoPaySupplier(s: Data, supplierId: string, amount: number) {
  const alloc = new Map(allocateFifo(s.purchases.filter((p) => p.supplierId === supplierId), amount).map((a) => [a.purchaseId, a.amount]))
  const purchases = s.purchases.filter((p) => alloc.has(p.id)).map((p) => ({ ...p, paid: p.paid + alloc.get(p.id)! }))
  return { purchases, paid: [...alloc.values()].reduce((t, a) => t + a, 0) }
}
