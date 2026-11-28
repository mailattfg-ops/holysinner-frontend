import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { allocateFifo, computeBill, ean13, gstRateFor, pointsEarned, returnAmounts, variantSkus } from './billing'
import { api, serverMode, type Bootstrap } from './api'
import { buildSeed, SETTINGS, type SeedData } from './seed'
import type {
  Channel, CreditNote, Customer, Expense, Offer, PayMode, Product, Purchase, ReturnEntry, SalaryPayment, Sale, Settings, Supplier, Transfer, Trip, User, Variant,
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
  // Server mode sends these to the API (which may refuse, e.g. "Only 2 left"); the demo resolves at once.
  checkout: (input: CheckoutInput) => Promise<Sale>
  addCustomer: (c: Omit<Customer, 'id' | 'createdAt' | 'loyaltyPoints'>) => Promise<Customer>
  updateCustomer: (id: string, patch: Partial<Customer>) => Promise<void>
  processReturn: (input: { saleId: string; items: { variantId: string; qty: number }[]; mode: ReturnEntry['mode']; reason: string }) => Promise<ReturnEntry>
  addProduct: (p: Omit<Product, 'id' | 'createdAt' | 'hsn' | 'hue'> & { hsn: string }, sizes: string[], colors: string[], stock: number) => Promise<Product>
  adjustStock: (variantId: string, channel: Channel, delta: number, reason: string) => Promise<Variant> // returns the new balances
  transferStock: (variantId: string, qty: number, from: Channel) => Promise<void>
  addPurchase: (p: Omit<Purchase, 'id' | 'total'>) => Promise<Purchase>
  addSupplier: (s: Omit<Supplier, 'id'>) => Promise<Supplier>
  paySupplier: (supplierId: string, amount: number) => Promise<number> // resolves to the amount actually allocated
  addTrip: (t: Omit<Trip, 'id'>) => Promise<Trip>
  startTrip: (id: string) => Promise<void>
  addTripExpense: (id: string, e: { label: string; amount: number }) => Promise<void>
  removeTripExpense: (id: string, index: number) => Promise<void>
  settleTrip: (id: string) => Promise<void>
  addExpense: (e: Omit<Expense, 'id'>) => Promise<void>
  paySalary: (userId: string, month: string) => Promise<void>
  setShares: (shares: { userId: string; sharePct: number }[]) => Promise<void> // the whole split; anyone not listed holds none
  updateUser: (id: string, patch: Partial<Omit<User, 'sharePct'>>) => Promise<void> // shares change only through setShares
  addUser: (u: Omit<User, 'id' | 'sharePct'>, pin: string) => Promise<User>
  resetPin: (id: string, pin: string) => Promise<void> // the PIN is the server-mode login; the demo ignores it
  updateSettings: (patch: Partial<Settings>) => Promise<void>
  upsertOffer: (o: Offer) => Promise<void>
  shopifySync: () => number // returns # new online orders pulled
  resetDemo: () => void
  hydrate: (b: Bootstrap) => void // server mode: fill the store from GET /bootstrap after login
}

// sessionUserId: who is logged in (server mode). currentUserId can differ while the owner previews "View as".
// supplierDues: the server's total for the dashboard tile; null in the demo, where it's summed from purchases.
export type State = SeedData & { currentUserId: string; sessionUserId: string; supplierDues: number | null; theme: 'light' | 'dark' } & Actions

const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
// Swaps in the server's fresh copies of the rows it changed.
const replaceRows = <T extends { id: string }>(rows: T[], fresh: T[]) => {
  const byId = new Map(fresh.map((r) => [r.id, r]))
  return rows.map((r) => byId.get(r.id) ?? r)
}
const patchTrip = (id: string, patch: Partial<Trip>): void => {
  useStore.setState((s: State) => ({ trips: s.trips.map((t) => (t.id === id ? { ...t, ...patch } : t)) }))
}
interface CheckoutResult { sale: Sale; variants: Variant[]; customer?: Customer; creditNote?: CreditNote }
interface ReturnResult { return: ReturnEntry; sale: Sale; variants: Variant[]; creditNote?: CreditNote }
const nowIso = () => new Date().toISOString()

// Server mode starts empty and is filled by hydrate(); the demo starts from the seed.
const EMPTY: SeedData = {
  settings: SETTINGS, users: [], products: [], variants: [], customers: [], sales: [], returns: [], creditNotes: [], suppliers: [],
  purchases: [], trips: [], expenses: [], salaryPayments: [], transfers: [], audit: [], offers: [],
  shopify: { connected: false, storeUrl: '', lastSync: '', autoSync: false },
}
const initial = () => (serverMode
  ? { ...EMPTY, currentUserId: '', sessionUserId: '', supplierDues: null }
  : { ...buildSeed(), currentUserId: 'u1', sessionUserId: '', supplierDues: null })

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...initial(),
      theme: 'light',

      setUser: (id) => set({ currentUserId: id }),
      setTheme: (theme) => set({ theme }),
      log: (action, detail) =>
        set((s) => ({ audit: [{ id: uid('a'), date: nowIso(), userId: s.currentUserId, action, detail }, ...s.audit].slice(0, 300) })),

      checkout: async (input) => {
        if (serverMode) {
          const r = await api<CheckoutResult>('/sales/checkout', { body: input })
          set((s) => ({
            sales: [...s.sales, r.sale],
            variants: replaceRows(s.variants, r.variants),
            customers: r.customer ? replaceRows(s.customers, [r.customer]) : s.customers,
            creditNotes: s.creditNotes.map((cn) => (cn.no === r.creditNote?.no ? r.creditNote : cn)),
          }))
          get().log('Bill created', `${r.sale.invoiceNo} · ₹${r.sale.total.toLocaleString('en-IN')}`) // the feed until the next reload
          return r.sale
        }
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

      addCustomer: async (c) => {
        const customer: Customer = serverMode
          ? await api<Customer>('/customers', { body: c })
          : { ...c, id: uid('c'), createdAt: nowIso(), loyaltyPoints: 0 }
        set((s) => ({ customers: [customer, ...s.customers] }))
        get().log('Customer added', customer.name)
        return customer
      },
      updateCustomer: async (id, patch) => {
        // A cleared field arrives as undefined, which JSON drops; the API clears a field on ''.
        const fresh = serverMode
          ? await api<Customer>(`/customers/${id}`, { method: 'PATCH', body: Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v ?? ''])) })
          : { ...get().customers.find((c) => c.id === id)!, ...patch }
        set((s) => ({ customers: replaceRows(s.customers, [fresh]) }))
        if (serverMode) get().log('Customer updated', fresh.name)
      },

      processReturn: async (input) => {
        if (serverMode) {
          const r = await api<ReturnResult>('/returns', { body: input })
          set((s) => ({
            returns: [r.return, ...s.returns],
            creditNotes: r.creditNote ? [r.creditNote, ...s.creditNotes] : s.creditNotes,
            sales: replaceRows(s.sales, [r.sale]),
            variants: replaceRows(s.variants, r.variants),
          }))
          get().log(input.mode === 'exchange' ? 'Exchange' : input.mode === 'refund' ? 'Refund' : 'Credit note issued', `${r.sale.invoiceNo} · ₹${r.return.amount}`)
          return r.return
        }
        const { saleId, items, mode, reason } = input
        const s = get()
        const sale = s.sales.find((x) => x.id === saleId)!
        const amounts = returnAmounts(items.map((i) => ({ price: sale.items.find((x) => x.variantId === i.variantId)!.price, qty: i.qty })), sale, refundedOn(s.returns, saleId))
        const lines = items.map((i, k) => ({ ...i, amount: amounts[k]! }))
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

      addProduct: async (p, sizes, colors, stock) => {
        if (serverMode) {
          const r = await api<{ product: Product; variants: Variant[] }>('/products', { body: { ...p, sizes, colors, stock } })
          set((st) => ({ products: [...st.products, r.product], variants: [...st.variants, ...r.variants] }))
          get().log('Product added', `${r.product.name} · ${r.variants.length} variants`)
          return r.product
        }
        const s = get()
        const n = s.products.length + 1
        const product: Product = { ...p, hsn: p.hsn ?? '6109', id: `p${String(n).padStart(3, '0')}`, createdAt: nowIso(), hue: Math.floor(Math.random() * 360) }
        let bc = s.variants.length
        const variants: Variant[] = variantSkus(p.category, n, colors, sizes).map(({ sku, color, size }) => ({
          id: sku,
          productId: product.id, size, color,
          barcode: ean13(`8904821${String(++bc).padStart(5, '0')}`),
          stockOffline: stock, stockOnline: 0, reorderLevel: 3,
        }))
        set((st) => ({ products: [...st.products, product], variants: [...st.variants, ...variants] }))
        get().log('Product added', `${product.name} · ${variants.length} variants`)
        return product
      },
      adjustStock: async (variantId, channel, delta, reason) => {
        const key = channel === 'store' ? 'stockOffline' : 'stockOnline'
        const v = get().variants.find((x) => x.id === variantId)!
        // The server refuses to go below zero; the demo clamps, as it always has.
        const fresh = serverMode
          ? await api<Variant>('/stock/adjust', { body: { variantId, channel, delta, reason } })
          : { ...v, [key]: Math.max(0, v[key] + delta) }
        set((s) => ({ variants: replaceRows(s.variants, [fresh]) }))
        get().log('Stock adjusted', `${variantId} · ${channel} ${delta > 0 ? '+' : ''}${delta} (${reason})`)
        return fresh
      },

      transferStock: async (variantId, qty, from) => {
        if (serverMode) {
          const r = await api<{ transfer: Transfer; variant: Variant }>('/stock/transfer', { body: { variantId, qty, from } })
          set((s) => ({ variants: replaceRows(s.variants, [r.variant]), transfers: [r.transfer, ...s.transfers] }))
        } else set((s) => ({
          variants: s.variants.map((v) => v.id !== variantId ? v : from === 'store'
            ? { ...v, stockOffline: v.stockOffline - qty, stockOnline: v.stockOnline + qty }
            : { ...v, stockOnline: v.stockOnline - qty, stockOffline: v.stockOffline + qty }),
          transfers: [{ id: uid('tr'), date: nowIso(), variantId, qty, from, userId: s.currentUserId }, ...s.transfers],
        }))
        get().log('Stock transfer', `${qty} pcs ${from === 'store' ? 'Store → Online' : 'Online → Store'} · ${variantId}`)
      },

      addPurchase: async (p) => {
        if (serverMode) {
          const r = await api<{ purchase: Purchase; variants: Variant[] }>('/purchases', { body: p })
          set((s) => ({
            purchases: [...s.purchases, r.purchase],
            variants: replaceRows(s.variants, r.variants),
            supplierDues: (s.supplierDues ?? 0) + r.purchase.total - r.purchase.paid,
          }))
          get().log('Purchase entry', `${r.purchase.billNo} · ₹${r.purchase.total.toLocaleString('en-IN')}`)
          return r.purchase
        }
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
      addSupplier: async (sup) => {
        const supplier = serverMode ? await api<Supplier>('/suppliers', { body: sup }) : { ...sup, id: uid('sup') }
        set((s) => ({ suppliers: [...s.suppliers, supplier] }))
        return supplier
      },
      paySupplier: async (supplierId, amount) => {
        if (serverMode) {
          const r = await api<{ purchases: Purchase[] }>('/purchases/payments', { body: { supplierId, amount } })
          set((s) => ({ purchases: replaceRows(s.purchases, r.purchases), supplierDues: (s.supplierDues ?? 0) - amount }))
          get().log('Supplier payment', `${get().suppliers.find((x) => x.id === supplierId)?.name} · ₹${amount.toLocaleString('en-IN')}`)
          return amount // the server allocates exactly this or refuses
        }
        const s = get()
        const paid = new Map(allocateFifo(s.purchases.filter((p) => p.supplierId === supplierId), amount).map((a) => [a.purchaseId, a.amount]))
        const total = [...paid.values()].reduce((t, a) => t + a, 0)
        set((st) => ({ purchases: st.purchases.map((p) => (paid.has(p.id) ? { ...p, paid: p.paid + paid.get(p.id)! } : p)) }))
        get().log('Supplier payment', `${s.suppliers.find((x) => x.id === supplierId)?.name} · ₹${total.toLocaleString('en-IN')}`)
        return total
      },

      addTrip: async (t) => {
        const trip = serverMode ? await api<Trip>('/trips', { body: t }) : { ...t, id: uid('t') }
        set((s) => ({ trips: [...s.trips, trip] }))
        get().log('Trip planned', `${trip.city}, ${trip.state}`)
        return trip
      },
      // Each trip change: the server returns the whole updated trip; the demo applies the same change locally.
      startTrip: async (id) => patchTrip(id, serverMode ? await api<Trip>(`/trips/${id}/start`, { method: 'POST' }) : { status: 'ongoing' }),
      addTripExpense: async (id, e) => patchTrip(id, serverMode
        ? await api<Trip>(`/trips/${id}/expenses`, { body: e })
        : { expenses: [...get().trips.find((t) => t.id === id)!.expenses, e] }),
      removeTripExpense: async (id, index) => patchTrip(id, serverMode
        ? await api<Trip>(`/trips/${id}/expenses/${index}`, { method: 'DELETE' })
        : { expenses: get().trips.find((t) => t.id === id)!.expenses.filter((_, k) => k !== index) }),
      settleTrip: async (id) => {
        patchTrip(id, serverMode ? await api<Trip>(`/trips/${id}/settle`, { method: 'POST' }) : { status: 'settled' })
        get().log('Trip settled', id)
      },

      addExpense: async (e) => {
        const expense: Expense = serverMode ? await api<Expense>('/expenses', { body: e }) : { ...e, id: uid('e') }
        set((s) => ({ expenses: [...s.expenses, expense] }))
        get().log('Expense added', `${e.category} · ₹${e.amount}`)
      },
      paySalary: async (userId, month) => {
        const u = get().users.find((x) => x.id === userId)!
        // The server pays the salary on record and refuses a second payment for the month.
        const payment: SalaryPayment = serverMode
          ? await api<SalaryPayment>('/salaries', { body: { userId, month } })
          : { id: uid('sp'), userId, month, amount: u.salary, paidOn: nowIso() }
        set((s) => ({ salaryPayments: [...s.salaryPayments, payment] }))
        get().log('Salary paid', `${u.name} · ${month}`)
      },
      setShares: async (shares) => {
        const held = new Map((serverMode
          ? await api<{ id: string; sharePct: number }[]>('/investors/shares', { method: 'PUT', body: { shares } })
          : shares.map((x) => ({ id: x.userId, sharePct: x.sharePct }))).map((h) => [h.id, h.sharePct]))
        set((s) => ({ users: s.users.map((u) => ({ ...u, sharePct: held.get(u.id) })) }))
        const names = shares.map((x) => `${get().users.find((u) => u.id === x.userId)?.name.split(' ')[0]} ${x.sharePct}%`)
        get().log('Profit shares updated', names.join(', '))
      },

      updateUser: async (id, patch) => {
        const fresh = serverMode
          ? await api<User>(`/users/${id}`, { method: 'PATCH', body: patch })
          : { ...get().users.find((u) => u.id === id)!, ...patch }
        set((s) => ({ users: replaceRows(s.users, [fresh]) }))
        if (patch.modules) get().log('Access changed', fresh.name)
        if (patch.active !== undefined) get().log(patch.active ? 'User reactivated' : 'User deactivated', fresh.name)
      },
      // Server only (the demo has no PINs). The server also unlocks the account and signs out the user's devices.
      resetPin: async (id, pin) => {
        await api(`/users/${id}/pin`, { method: 'PUT', body: { pin } })
        get().log('PIN reset', get().users.find((u) => u.id === id)!.name)
      },
      addUser: async (u, pin) => {
        const user = serverMode ? await api<User>('/users', { body: { ...u, pin } }) : { ...u, id: uid('u') }
        set((s) => ({ users: [...s.users, user] }))
        get().log('User added', `${user.name} · ${user.role}`)
        return user
      },
      updateSettings: async (patch) => {
        const settings = serverMode ? await api<Settings>('/settings', { method: 'PATCH', body: patch }) : { ...get().settings, ...patch }
        set({ settings })
      },
      upsertOffer: async ({ code, ...rest }) => {
        const o: Offer = serverMode ? await api<Offer>(`/offers/${encodeURIComponent(code)}`, { method: 'PUT', body: rest }) : { code, ...rest }
        set((s) => ({ offers: s.offers.some((x) => x.code === o.code) ? s.offers.map((x) => (x.code === o.code ? o : x)) : [...s.offers, o] }))
      },

      shopifySync: () => {
        // ponytail: simulated — pulls 1-3 random online orders; real build calls Shopify Admin API + webhooks
        if (serverMode) return 0 // the simulation must never post fake bills to the real API; Shopify arrives in step 16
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
      hydrate: ({ me, supplierDues, ...slices }) => set({ ...slices, currentUserId: me.id, sessionUserId: me.id, supplierDues }),
    }),
    // 5: unique SKUs. Older saved data had duplicate variant ids, so it is replaced with a fresh seed.
    // Server mode keeps only the theme locally (under its own key, so the demo's saved data is never touched).
    serverMode
      ? { name: 'holysinner-session', partialize: (s) => ({ theme: s.theme }) }
      : { name: 'holysinner-erp', version: 6, migrate: () => initial() as unknown as State },
  ),
)

// ---------- shared selectors / helpers (pure; use with useMemo on store slices)
// What a bill has refunded so far: the cap for its next return (returnAmounts).
export const refundedOn = (returns: ReturnEntry[], saleId: string) => returns.filter((r) => r.saleId === saleId).reduce((t, r) => t + r.amount, 0)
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
  const trips = s.trips.filter((t) => t.status !== 'planned' && inRange(t.startDate)).reduce((t, x) => t + (x.settled?.total ?? tripCost(x).total), 0)
  const grossProfit = netRevenue - cogs
  return { revenue, netRevenue, tax, cogs, grossProfit, expenses, salaries, trips, netProfit: grossProfit - expenses - salaries - trips }
}

// last sale date per product (for dead stock & fast movers)
export function lastSoldByProduct(sales: Sale[]) {
  const m = new Map<string, string>()
  for (const s of sales) for (const i of s.items) if ((m.get(i.productId) ?? '') < s.date) m.set(i.productId, s.date)
  return m
}
