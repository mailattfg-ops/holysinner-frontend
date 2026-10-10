import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { computeBill, ean13, gstRateFor, pointsEarned } from './billing'
import { buildSeed, type SeedData } from './seed'
import type {
  Channel, Customer, Expense, Offer, PayMode, Product, Purchase, ReturnEntry, Sale, Settings, Supplier, Trip, User, Variant,
} from './types'

export interface CartLine { variantId: string; qty: number }

export interface CheckoutInput {
  lines: CartLine[]
  customerId?: string
  offerCode?: string
  manualDiscount?: number
  pointsToRedeem?: number // points, converted with settings.pointValue
  payments: { mode: PayMode; amount: number }[]
  creditNoteNo?: string
  channel?: Channel
  interState?: boolean
}

interface Actions {
  setUser: (id: string) => void
  setTheme: (t: 'light' | 'dark') => void
  log: (action: string, detail: string) => void
  checkout: (input: CheckoutInput) => Sale
  addCustomer: (c: Omit<Customer, 'id' | 'createdAt' | 'loyaltyPoints'>) => Customer
  updateCustomer: (id: string, patch: Partial<Customer>) => void
  processReturn: (input: { saleId: string; items: { variantId: string; qty: number }[]; mode: ReturnEntry['mode']; reason: string }) => ReturnEntry
  addProduct: (p: Omit<Product, 'id' | 'createdAt' | 'hsn' | 'hue'> & { hsn?: string }, sizes: string[], colors: string[], stock: number) => Product
  updateVariant: (id: string, patch: Partial<Variant>) => void
  transferStock: (variantId: string, qty: number, from: Channel) => void
  addPurchase: (p: Omit<Purchase, 'id' | 'total'>) => Purchase
  addSupplier: (s: Omit<Supplier, 'id'>) => Supplier
  addTrip: (t: Omit<Trip, 'id'>) => Trip
  updateTrip: (id: string, patch: Partial<Trip>) => void
  addExpense: (e: Omit<Expense, 'id'>) => void
  paySalary: (userId: string, month: string) => void
  updateUser: (id: string, patch: Partial<User>) => void
  addUser: (u: Omit<User, 'id'>) => void
  updateSettings: (patch: Partial<Settings>) => void
  upsertOffer: (o: Offer) => void
  shopifySync: () => number // returns # new online orders pulled
  resetDemo: () => void
}

export type State = SeedData & { currentUserId: string; theme: 'light' | 'dark' } & Actions

const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
const nowIso = () => new Date().toISOString()

const initial = () => ({ ...buildSeed(), currentUserId: 'u1' })

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...initial(),
      theme: 'light',

      setUser: (id) => set({ currentUserId: id }),
      setTheme: (theme) => set({ theme }),
      log: (action, detail) =>
        set((s) => ({ audit: [{ id: uid('a'), date: nowIso(), userId: s.currentUserId, action, detail }, ...s.audit].slice(0, 300) })),

      checkout: (input) => {
        const s = get()
        const channel = input.channel ?? 'store'
        const items = input.lines.map(({ variantId, qty }) => {
          const v = s.variants.find((x) => x.id === variantId)!
          const p = s.products.find((x) => x.id === v.productId)!
          return { variantId, productId: p.id, name: p.name, size: v.size, color: v.color, qty, price: p.price, cost: p.cost, gstRate: gstRateFor(p.price) }
        })
        const offer = s.offers.find((o) => o.code === input.offerCode)
        const pointsValue = (input.pointsToRedeem ?? 0) * s.settings.pointValue
        const bill = computeBill(items, { offer, manualDiscount: input.manualDiscount, pointsRedeemed: pointsValue, interState: input.interState })
        const storeCount = s.sales.filter((x) => x.channel === 'store').length
        const onlineCount = s.sales.length - storeCount
        const sale: Sale = {
          id: uid('s'),
          invoiceNo: channel === 'store' ? `HS/26-27/${String(storeCount + 1).padStart(5, '0')}` : `#SHP${1001 + onlineCount}`,
          date: nowIso(), channel, customerId: input.customerId, items,
          subtotal: bill.subtotal, discount: bill.discount, offerCode: bill.offerDiscount ? offer?.code : undefined,
          pointsRedeemed: bill.pointsRedeemed, taxTotal: bill.taxTotal, total: bill.total,
          payments: input.payments, cashierId: s.currentUserId, interState: !!input.interState, status: 'paid',
        }
        const stockKey = channel === 'store' ? 'stockOffline' : 'stockOnline'
        set((st) => ({
          sales: [...st.sales, sale],
          variants: st.variants.map((v) => {
            const l = input.lines.find((x) => x.variantId === v.id)
            return l ? { ...v, [stockKey]: Math.max(0, v[stockKey] - l.qty) } : v
          }),
          customers: st.customers.map((c) =>
            c.id === input.customerId
              ? { ...c, loyaltyPoints: c.loyaltyPoints - (input.pointsToRedeem ?? 0) + pointsEarned(bill.total, st.settings.pointsPer100) }
              : c),
          creditNotes: input.creditNoteNo
            ? st.creditNotes.map((cn) => {
                const used = input.payments.find((p) => p.mode === 'credit-note')?.amount ?? 0
                return cn.no === input.creditNoteNo ? { ...cn, balance: Math.max(0, cn.balance - used) } : cn
              })
            : st.creditNotes,
        }))
        get().log('Bill created', `${sale.invoiceNo} · ₹${sale.total.toLocaleString('en-IN')}`)
        return sale
      },

      addCustomer: (c) => {
        const customer: Customer = { ...c, id: uid('c'), createdAt: nowIso(), loyaltyPoints: 0 }
        set((s) => ({ customers: [customer, ...s.customers] }))
        get().log('Customer added', customer.name)
        return customer
      },
      updateCustomer: (id, patch) => set((s) => ({ customers: s.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),

      processReturn: ({ saleId, items, mode, reason }) => {
        const s = get()
        const sale = s.sales.find((x) => x.id === saleId)!
        const ratio = sale.subtotal ? sale.total / sale.subtotal : 1 // refund what was actually paid after discounts
        const lines = items.map((i) => {
          const it = sale.items.find((x) => x.variantId === i.variantId)!
          return { ...i, amount: Math.round(it.price * i.qty * ratio) }
        })
        const amount = lines.reduce((t, l) => t + l.amount, 0)
        const creditNoteNo = mode === 'credit-note' ? `CN-${101 + s.creditNotes.length}` : undefined
        const entry: ReturnEntry = { id: uid('r'), saleId, date: nowIso(), items: lines, mode, amount, creditNoteNo, reason, userId: s.currentUserId }
        set((st) => ({
          returns: [entry, ...st.returns],
          creditNotes: creditNoteNo ? [{ no: creditNoteNo, customerId: sale.customerId, amount, balance: amount, date: entry.date }, ...st.creditNotes] : st.creditNotes,
          sales: st.sales.map((x) => {
            if (x.id !== saleId) return x
            const its = x.items.map((it) => {
              const r = items.find((i) => i.variantId === it.variantId)
              return r ? { ...it, returnedQty: (it.returnedQty ?? 0) + r.qty } : it
            })
            const all = its.every((it) => (it.returnedQty ?? 0) >= it.qty)
            return { ...x, items: its, status: all ? 'returned' : 'partial-return' }
          }),
          variants: st.variants.map((v) => {
            const r = items.find((i) => i.variantId === v.id)
            return r ? { ...v, [sale.channel === 'store' ? 'stockOffline' : 'stockOnline']: v[sale.channel === 'store' ? 'stockOffline' : 'stockOnline'] + r.qty } : v
          }),
        }))
        get().log(mode === 'exchange' ? 'Exchange' : mode === 'refund' ? 'Refund' : 'Credit note issued', `${sale.invoiceNo} · ₹${amount}`)
        return entry
      },

      addProduct: (p, sizes, colors, stock) => {
        const s = get()
        const n = s.products.length + 1
        const product: Product = { ...p, hsn: p.hsn ?? '6109', id: `p${String(n).padStart(3, '0')}`, createdAt: nowIso(), hue: Math.floor(Math.random() * 360) }
        let bc = s.variants.length
        const variants: Variant[] = colors.flatMap((color) => sizes.map((size) => ({
          id: `${p.category.slice(0, 2).toUpperCase()}-${String(n).padStart(3, '0')}-${color.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase()}-${size.replace(/\s/g, '')}`,
          productId: product.id, size, color,
          barcode: ean13(`8904821${String(++bc).padStart(5, '0')}`),
          stockOffline: stock, stockOnline: 0, reorderLevel: 3,
        })))
        set((st) => ({ products: [...st.products, product], variants: [...st.variants, ...variants] }))
        get().log('Product added', `${product.name} · ${variants.length} variants`)
        return product
      },
      updateVariant: (id, patch) => set((s) => ({ variants: s.variants.map((v) => (v.id === id ? { ...v, ...patch } : v)) })),

      transferStock: (variantId, qty, from) => {
        set((s) => ({
          variants: s.variants.map((v) => v.id !== variantId ? v : from === 'store'
            ? { ...v, stockOffline: v.stockOffline - qty, stockOnline: v.stockOnline + qty }
            : { ...v, stockOnline: v.stockOnline - qty, stockOffline: v.stockOffline + qty }),
          transfers: [{ id: uid('tr'), date: nowIso(), variantId, qty, from, userId: s.currentUserId }, ...s.transfers],
        }))
        get().log('Stock transfer', `${qty} pcs ${from === 'store' ? 'Store → Online' : 'Online → Store'} · ${variantId}`)
      },

      addPurchase: (p) => {
        const purchase: Purchase = { ...p, id: uid('pu'), total: p.items.reduce((t, i) => t + i.qty * i.cost, 0) }
        const key = p.channel === 'store' ? 'stockOffline' : 'stockOnline'
        set((s) => ({
          purchases: [...s.purchases, purchase],
          variants: s.variants.map((v) => {
            const q = p.items.filter((i) => i.variantId === v.id).reduce((t, i) => t + i.qty, 0)
            return q ? { ...v, [key]: v[key] + q } : v
          }),
        }))
        get().log('Purchase entry', `${purchase.billNo} · ₹${purchase.total.toLocaleString('en-IN')}`)
        return purchase
      },
      addSupplier: (sup) => {
        const supplier = { ...sup, id: uid('sup') }
        set((s) => ({ suppliers: [...s.suppliers, supplier] }))
        return supplier
      },

      addTrip: (t) => {
        const trip = { ...t, id: uid('t') }
        set((s) => ({ trips: [...s.trips, trip] }))
        get().log('Trip planned', `${trip.city}, ${trip.state}`)
        return trip
      },
      updateTrip: (id, patch) => {
        set((s) => ({ trips: s.trips.map((t) => (t.id === id ? { ...t, ...patch } : t)) }))
        if (patch.status === 'settled') get().log('Trip settled', id)
      },

      addExpense: (e) => {
        set((s) => ({ expenses: [...s.expenses, { ...e, id: uid('e') }] }))
        get().log('Expense added', `${e.category} · ₹${e.amount}`)
      },
      paySalary: (userId, month) => {
        const u = get().users.find((x) => x.id === userId)!
        set((s) => ({ salaryPayments: [...s.salaryPayments, { id: uid('sp'), userId, month, amount: u.salary, paidOn: nowIso() }] }))
        get().log('Salary paid', `${u.name} · ${month}`)
      },

      updateUser: (id, patch) => {
        set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, ...patch } : u)) }))
        if (patch.modules) get().log('Access changed', get().users.find((u) => u.id === id)!.name)
      },
      addUser: (u) => set((s) => ({ users: [...s.users, { ...u, id: uid('u') }] })),
      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      upsertOffer: (o) => set((s) => ({ offers: s.offers.some((x) => x.code === o.code) ? s.offers.map((x) => (x.code === o.code ? o : x)) : [...s.offers, o] })),

      shopifySync: () => {
        // ponytail: simulated — pulls 1-3 random online orders; real build calls Shopify Admin API + webhooks
        const s = get()
        const n = 1 + Math.floor(Math.random() * 3)
        const inStock = s.variants.filter((v) => v.stockOnline > 0)
        for (let i = 0; i < n && inStock.length; i++) {
          const v = inStock[Math.floor(Math.random() * inStock.length)]
          const p = s.products.find((x) => x.id === v.productId)!
          const c = s.customers[Math.floor(Math.random() * s.customers.length)]
          const total = p.price
          get().checkout({ lines: [{ variantId: v.id, qty: 1 }], customerId: c.id, payments: [{ mode: 'upi', amount: total }], channel: 'online', interState: Math.random() < 0.4 })
        }
        set((st) => ({ shopify: { ...st.shopify, lastSync: nowIso() } }))
        get().log('Shopify sync', `${n} new orders · ${s.variants.length} SKUs synced`)
        return n
      },

      resetDemo: () => set({ ...initial() }),
    }),
    { name: 'holysinner-erp', version: 2 },
  ),
)

// ---------- shared selectors / helpers (pure; use with useMemo on store slices)
export const variantMap = (vs: Variant[]) => new Map(vs.map((v) => [v.id, v]))
export const productMap = (ps: Product[]) => new Map(ps.map((p) => [p.id, p]))

export function useCurrentUser() {
  return useStore((s) => s.users.find((u) => u.id === s.currentUserId)!)
}

// Revenue/cost math used by dashboard, finance, investors, analytics — keep in one place.
export function saleNet(s: Sale) {
  const returnedRatio = s.items.reduce((t, i) => t + (i.returnedQty ?? 0) * i.price, 0) / (s.subtotal || 1)
  const revenue = (s.total + s.pointsRedeemed) * (1 - returnedRatio) // incl GST, after discounts
  const tax = s.taxTotal * (1 - returnedRatio)
  const cogs = s.items.reduce((t, i) => t + (i.qty - (i.returnedQty ?? 0)) * i.cost, 0)
  return { revenue, netRevenue: revenue - tax, tax, cogs, grossProfit: revenue - tax - cogs }
}

export function tripCost(t: Trip) {
  const days = Math.max(1, Math.round((new Date(t.endDate).getTime() - new Date(t.startDate).getTime()) / 86400000))
  const allowance = days * t.allowancePerDay
  const expenses = t.expenses.reduce((s, e) => s + e.amount, 0)
  return { days, allowance, expenses, payment: t.tripPayment, total: allowance + expenses + t.tripPayment, balance: allowance + expenses + t.tripPayment - t.advance }
}

// P&L for a date range [from, to)
export function profitAndLoss(s: Pick<State, 'sales' | 'expenses' | 'salaryPayments' | 'trips'>, from: Date, to: Date) {
  const inRange = (d: string) => { const t = new Date(d).getTime(); return t >= from.getTime() && t < to.getTime() }
  let revenue = 0, netRevenue = 0, tax = 0, cogs = 0
  for (const x of s.sales) if (inRange(x.date)) { const n = saleNet(x); revenue += n.revenue; netRevenue += n.netRevenue; tax += n.tax; cogs += n.cogs }
  const expenses = s.expenses.filter((e) => inRange(e.date)).reduce((t, e) => t + e.amount, 0)
  const salaries = s.salaryPayments.filter((p) => inRange(p.paidOn)).reduce((t, p) => t + p.amount, 0)
  const trips = s.trips.filter((t) => t.status !== 'planned' && inRange(t.startDate)).reduce((t, x) => t + tripCost(x).total, 0)
  const grossProfit = netRevenue - cogs
  return { revenue, netRevenue, tax, cogs, grossProfit, expenses, salaries, trips, netProfit: grossProfit - expenses - salaries - trips }
}

// last sale date per product (for dead stock & fast movers)
export function lastSoldByProduct(sales: Sale[]) {
  const m = new Map<string, string>()
  for (const s of sales) for (const i of s.items) if ((m.get(i.productId) ?? '') < s.date) m.set(i.productId, s.date)
  return m
}
