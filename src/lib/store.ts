import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { RETURN_ACTION } from './billing'
import { api, serverMode, type Bootstrap } from './api'
import {
  demoAddProduct, demoCheckout, demoPaySupplier, demoPurchase, demoReturn, demoTransfer, nowIso, STOCK_KEY, uid,
  type CheckoutResult, type ReturnResult,
} from './demo'
import { rupees } from './format'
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
export interface ReturnInput { saleId: string; items: { variantId: string; qty: number }[]; mode: ReturnEntry['mode']; reason: string }

interface Actions {
  setUser: (id: string) => void
  setTheme: (t: 'light' | 'dark') => void
  log: (action: string, detail: string) => void
  // Server mode sends these to the API (which may refuse, e.g. "Only 2 left"); the demo works out the same answer
  // locally (lib/demo.ts) and resolves at once. Either answer is applied the same way.
  checkout: (input: CheckoutInput) => Promise<Sale>
  // Server mode: fetch what another till added since login (a customer, a credit note), so this till finds it too.
  findCustomers: (q: string) => Promise<void>
  refreshCreditNotes: () => Promise<void>
  addCustomer: (c: Omit<Customer, 'id' | 'createdAt' | 'loyaltyPoints'>) => Promise<Customer>
  updateCustomer: (id: string, patch: Partial<Customer>) => Promise<void>
  processReturn: (input: ReturnInput) => Promise<ReturnEntry>
  addProduct: (p: Omit<Product, 'id' | 'createdAt' | 'hue'>, sizes: string[], colors: string[], stock: number) => Promise<Product>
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
  shopifySync: () => number // demo only: returns # new online orders pulled
  setAutoSync: (autoSync: boolean) => void // demo only
  resetDemo: () => void
  hydrate: (b: Bootstrap) => void // server mode: fill the store from GET /bootstrap after login
}

// sessionUserId: who is logged in (server mode). currentUserId can differ while the owner previews "View as".
// supplierDues: the server's total for the dashboard tile; null in the demo, where it's summed from purchases.
export type State = SeedData & { currentUserId: string; sessionUserId: string; supplierDues: number | null; theme: 'light' | 'dark' } & Actions

// Swaps in fresh copies of the rows an action changed (from the server, or from lib/demo.ts).
const replaceRows = <T extends { id: string }>(rows: T[], fresh: T[]) => {
  const byId = new Map(fresh.map((r) => [r.id, r]))
  return rows.map((r) => byId.get(r.id) ?? r)
}
// The same, and rows this store hasn't seen yet go first (newest).
const upsertRows = <T extends { id: string }>(rows: T[], fresh: T[]) => {
  const known = new Set(rows.map((r) => r.id))
  return [...fresh.filter((r) => !known.has(r.id)), ...replaceRows(rows, fresh)]
}
const patchTrip = (id: string, patch: Partial<Trip>): void => {
  useStore.setState((s: State) => ({ trips: s.trips.map((t) => (t.id === id ? { ...t, ...patch } : t)) }))
}
// The dashboard's dues tile: the server's total moves with each bill and payment; the demo sums its bills instead.
const moveDues = (dues: number | null, by: number) => (dues === null ? null : dues + by)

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
      // The activity feed. In server mode the server audits the same line; this shows it until the next reload.
      log: (action, detail) =>
        set((s) => ({ audit: [{ id: uid('a'), date: nowIso(), userId: s.currentUserId, action, detail }, ...s.audit].slice(0, 300) })),

      checkout: async (input) => {
        const r = serverMode ? await api<CheckoutResult>('/sales/checkout', { body: input }) : demoCheckout(get(), input)
        set((s) => ({
          sales: [...s.sales, r.sale],
          variants: replaceRows(s.variants, r.variants),
          customers: r.customer ? replaceRows(s.customers, [r.customer]) : s.customers,
          creditNotes: s.creditNotes.map((cn) => (cn.no === r.creditNote?.no ? r.creditNote : cn)),
        }))
        get().log('Bill created', `${r.sale.invoiceNo} · ${rupees(r.sale.total)}`)
        return r.sale
      },

      findCustomers: async (q) => {
        if (!serverMode) return
        const found = await api<Customer[]>(`/customers?q=${encodeURIComponent(q)}`)
        set((s) => ({ customers: upsertRows(s.customers, found) }))
      },
      refreshCreditNotes: async () => {
        if (serverMode) set({ creditNotes: await api<CreditNote[]>('/credit-notes') })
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
        const r = serverMode ? await api<ReturnResult>('/returns', { body: input }) : demoReturn(get(), input)
        set((s) => ({
          returns: [r.return, ...s.returns],
          creditNotes: r.creditNote ? [r.creditNote, ...s.creditNotes] : s.creditNotes,
          sales: replaceRows(s.sales, [r.sale]),
          variants: replaceRows(s.variants, r.variants),
          customers: r.customer ? replaceRows(s.customers, [r.customer]) : s.customers, // points taken back
        }))
        get().log(RETURN_ACTION[input.mode], `${r.sale.invoiceNo} · ₹${r.return.amount}${r.creditNote ? ` · ${r.creditNote.no}` : ''}`)
        return r.return
      },

      addProduct: async (p, sizes, colors, stock) => {
        const r = serverMode
          ? await api<{ product: Product; variants: Variant[] }>('/products', { body: { ...p, sizes, colors, stock } })
          : demoAddProduct(get(), p, sizes, colors, stock)
        set((s) => ({ products: [...s.products, r.product], variants: [...s.variants, ...r.variants] }))
        get().log('Product added', `${r.product.name} · ${r.variants.length} variants`)
        return r.product
      },
      adjustStock: async (variantId, channel, delta, reason) => {
        const key = STOCK_KEY[channel]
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
        const r = serverMode
          ? await api<{ transfer: Transfer; variant: Variant }>('/stock/transfer', { body: { variantId, qty, from } })
          : demoTransfer(get(), variantId, qty, from)
        set((s) => ({ variants: replaceRows(s.variants, [r.variant]), transfers: [r.transfer, ...s.transfers] }))
        get().log('Stock transfer', `${qty} pcs ${from === 'store' ? 'Store → Online' : 'Online → Store'} · ${variantId}`)
      },

      addPurchase: async (p) => {
        const r = serverMode ? await api<{ purchase: Purchase; variants: Variant[] }>('/purchases', { body: p }) : demoPurchase(get(), p)
        set((s) => ({
          purchases: [...s.purchases, r.purchase],
          variants: replaceRows(s.variants, r.variants),
          supplierDues: moveDues(s.supplierDues, r.purchase.total - r.purchase.paid),
        }))
        get().log('Purchase entry', `${r.purchase.billNo} · ${rupees(r.purchase.total)}`)
        return r.purchase
      },
      addSupplier: async (sup) => {
        const supplier = serverMode ? await api<Supplier>('/suppliers', { body: sup }) : { ...sup, id: uid('sup') }
        set((s) => ({ suppliers: [...s.suppliers, supplier] }))
        return supplier
      },
      paySupplier: async (supplierId, amount) => {
        // The server allocates exactly the amount or refuses it; the demo pays what fits.
        const r = serverMode
          ? { ...(await api<{ purchases: Purchase[] }>('/purchases/payments', { body: { supplierId, amount } })), paid: amount }
          : demoPaySupplier(get(), supplierId, amount)
        set((s) => ({ purchases: replaceRows(s.purchases, r.purchases), supplierDues: moveDues(s.supplierDues, -r.paid) }))
        get().log('Supplier payment', `${get().suppliers.find((x) => x.id === supplierId)?.name} · ${rupees(r.paid)}`)
        return r.paid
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
        const known = get().offers.some((x) => x.code === code)
        const o: Offer = serverMode ? await api<Offer>(`/offers/${encodeURIComponent(code)}`, { method: 'PUT', body: rest }) : { code, ...rest }
        set((s) => ({ offers: known ? s.offers.map((x) => (x.code === o.code ? o : x)) : [...s.offers, o] }))
        get().log(known ? 'Offer updated' : 'Offer created', `${o.code} · ${o.type === 'percent' ? `${o.value}%` : `₹${o.value}`}${o.active ? '' : ' (inactive)'}`)
      },

      // ponytail: simulated: pulls 1-3 random online orders. The Shopify store won't be connected (step 16 dropped),
      // and the Online page hides Sync in server mode, so this never posts fake bills to the real API.
      shopifySync: () => {
        if (serverMode) return 0
        const s = get()
        const n = 1 + Math.floor(Math.random() * 3)
        const inStock = s.variants.filter((v) => v.stockOnline > 0)
        for (let i = 0; i < n && inStock.length; i++) {
          const v = inStock[Math.floor(Math.random() * inStock.length)]
          const p = s.products.find((x) => x.id === v.productId)!
          const c = s.customers[Math.floor(Math.random() * s.customers.length)]
          get().checkout({ lines: [{ variantId: v.id, qty: 1 }], customerId: c.id, payments: [{ mode: 'upi', amount: p.price }], channel: 'online', interState: Math.random() < 0.4 })
        }
        set((st) => ({ shopify: { ...st.shopify, lastSync: nowIso() } }))
        get().log('Shopify sync', `${n} new orders · ${s.variants.length} SKUs synced`)
        return n
      },
      setAutoSync: (autoSync) => set((s) => ({ shopify: { ...s.shopify, autoSync } })),

      resetDemo: () => set({ ...initial() }),
      hydrate: ({ me, supplierDues, ...slices }) => set({ ...slices, currentUserId: me.id, sessionUserId: me.id, supplierDues }),
    }),
    // Older saved demo data is replaced with a fresh seed (5: unique SKUs, 7: settings.maxDiscountPct, 8: sale.pointsEarned).
    // Server mode keeps only the theme locally (under its own key, so the demo's saved data is never touched).
    serverMode
      ? { name: 'holysinner-session', partialize: (s) => ({ theme: s.theme }) }
      : { name: 'holysinner-erp', version: 8, migrate: () => initial() as unknown as State },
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

