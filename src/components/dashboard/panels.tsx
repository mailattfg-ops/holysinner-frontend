import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { subDays } from 'date-fns'
import { AlertTriangle, ArrowUpRight, Globe, PackageX, Plane, Receipt, Store, Truck } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ProductThumb, spring, stagger } from '@/components/common'
import { Avatar } from '@/components/AppShell'
import { deadStock, isLow } from '@/lib/catalog'
import { productMap, useCurrentUser, useStore } from '@/lib/store'
import { saleNet } from '@/lib/money'
import { fAgo, inr, inrShort, num } from '@/lib/format'

export function TopProducts() {
  const sales = useStore((s) => s.sales)
  const products = useStore((s) => s.products)
  const rows = useMemo(() => {
    const pm = productMap(products)
    const since = subDays(new Date(), 7).getTime()
    const by = new Map<string, { units: number; revenue: number }>()
    for (const s of sales) {
      if (new Date(s.date).getTime() < since) continue
      const f = s.subtotal ? (s.total + s.pointsRedeemed) / s.subtotal : 0
      for (const i of s.items) {
        const q = i.qty - (i.returnedQty ?? 0)
        if (q <= 0) continue
        const r = by.get(i.productId) ?? { units: 0, revenue: 0 }
        r.units += q; r.revenue += i.price * q * f
        by.set(i.productId, r)
      }
    }
    return [...by].map(([id, r]) => ({ product: pm.get(id)!, ...r })).filter((r) => r.product)
      .sort((a, b) => b.revenue - a.revenue).slice(0, 5)
  }, [sales, products])
  const max = rows[0]?.revenue || 1
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Top sellers</CardTitle>
        <CardDescription>Best products · last 7 days</CardDescription>
      </CardHeader>
      <CardContent>
        <motion.ul variants={stagger.container} initial="hidden" animate="show" className="space-y-3.5">
          {rows.map((r, i) => (
            <motion.li key={r.product.id} variants={stagger.item} className="flex items-center gap-3">
              <span className="w-3 text-xs font-semibold text-muted-foreground tabular">{i + 1}</span>
              <ProductThumb product={r.product} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-sm font-medium">{r.product.name}</p>
                  <span className="tabular shrink-0 text-sm font-semibold">{inrShort(r.revenue)}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <motion.div className="h-full rounded-full bg-primary" initial={{ width: 0 }} animate={{ width: `${(r.revenue / max) * 100}%` }} transition={{ ...spring, delay: 0.1 + i * 0.05 }} />
                  </div>
                  <span className="tabular w-14 text-right text-xs text-muted-foreground">{num(r.units)} pcs</span>
                </div>
              </div>
            </motion.li>
          ))}
        </motion.ul>
      </CardContent>
    </Card>
  )
}

// A tile links to its module only for users who can open it; for others it is the same tile, without the link.
function AlertTile({ to, children }: { to?: string; children: ReactNode }) {
  const cls = 'group flex h-full flex-col rounded-xl border bg-muted/40 p-3 transition-colors'
  return to ? <Link to={to} className={`${cls} hover:border-primary/40 hover:bg-muted`}>{children}</Link> : <div className={cls}>{children}</div>
}

export function AlertsCard() {
  const variants = useStore((s) => s.variants)
  const products = useStore((s) => s.products)
  const sales = useStore((s) => s.sales)
  const purchases = useStore((s) => s.purchases)
  const trips = useStore((s) => s.trips)
  const deadDays = useStore((s) => s.settings.deadStockDays)
  const serverDues = useStore((s) => s.supplierDues) // server mode: the total, without the bills
  const modules = useCurrentUser().modules
  const a = useMemo(() => {
    const dead = deadStock(products, variants, sales, deadDays) // the Inventory page's rule
    const costKnown = products.every((p) => p.cost !== undefined) // the server hides unit cost from counter staff
    const dues = serverDues ?? purchases.reduce((t, p) => t + Math.max(0, p.total - p.paid), 0)
    const ongoing = trips.filter((t) => t.status === 'ongoing')
    return { low: variants.filter(isLow).length, deadCount: dead.length, deadValue: dead.reduce((t, r) => t + r.value, 0), costKnown, dues, ongoing }
  }, [variants, products, sales, purchases, trips, deadDays, serverDues])

  const items = [
    { to: '/inventory', module: 'inventory', icon: AlertTriangle, label: 'Low stock', value: `${a.low} SKUs`, hint: 'At or below reorder level', hot: a.low > 0 },
    { to: '/inventory', module: 'inventory', icon: PackageX, label: 'Dead stock', value: a.costKnown ? inrShort(a.deadValue) : `${a.deadCount} products`, hint: `${a.deadCount} products unsold ${deadDays}+ days`, hot: a.deadCount > 0 },
    { to: '/purchases', module: 'purchases', icon: Truck, label: 'Supplier dues', value: inrShort(a.dues), hint: 'Outstanding payable', hot: a.dues > 0 },
    { to: '/trips', module: 'trips', icon: Plane, label: 'Buying trips', value: `${a.ongoing.length} ongoing`, hint: a.ongoing.map((t) => t.city).join(', ') || 'None on the road', hot: false },
  ] as const
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Needs attention</CardTitle>
        <CardDescription>Tap to open the module</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-2.5">
        {items.map((it, i) => (
          <motion.div key={it.label} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...spring, delay: i * 0.04 }}>
            <AlertTile to={modules.includes(it.module) ? it.to : undefined}>
              <div className="flex items-center justify-between">
                <span className={it.hot ? 'grid size-7 place-items-center rounded-lg bg-primary/10 text-primary' : 'chrome grid size-7 place-items-center rounded-lg'}>
                  <it.icon className="size-3.5" />
                </span>
                {modules.includes(it.module) && <ArrowUpRight className="size-3.5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />}
              </div>
              <span className="mt-2 text-[11px] uppercase tracking-wider text-muted-foreground">{it.label}</span>
              <span className="tabular text-lg font-semibold leading-tight">{it.value}</span>
              <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{it.hint}</span>
            </AlertTile>
          </motion.div>
        ))}
      </CardContent>
    </Card>
  )
}

export function RecentBills() {
  const sales = useStore((s) => s.sales)
  const customers = useStore((s) => s.customers)
  const canOpenReturns = useCurrentUser().modules.includes('returns')
  const rows = useMemo(() => {
    const cm = new Map(customers.map((c) => [c.id, c.name]))
    return [...sales].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6).map((s) => ({ s, customer: s.customerId ? cm.get(s.customerId) : undefined }))
  }, [sales, customers])
  return (
    <Card className="h-full">
      <CardHeader className="flex flex-row items-center justify-between">
        <div><CardTitle>Recent bills</CardTitle><CardDescription>Store & online orders</CardDescription></div>
        {canOpenReturns && <Link to="/returns" className="text-xs font-medium text-primary hover:underline">All bills</Link>}
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          <AnimatePresence initial={false}>
            {rows.map(({ s, customer }) => (
              <motion.li key={s.id} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring}
                className="flex items-center gap-3 py-2.5">
                <span className={s.channel === 'store' ? 'chrome grid size-9 shrink-0 place-items-center rounded-lg' : 'grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary'}>
                  {s.channel === 'store' ? <Store className="size-4" /> : <Globe className="size-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{customer ?? 'Walk-in customer'}</p>
                  <p className="truncate text-xs text-muted-foreground">{s.invoiceNo} · {s.items.reduce((t, i) => t + i.qty, 0)} items · {fAgo(s.date)}</p>
                </div>
                <div className="text-right">
                  <p className="tabular text-sm font-semibold">{inr(saleNet(s).revenue)}</p>
                  {s.status !== 'paid' && <Badge variant="outline" className="text-[10px]">{s.status === 'returned' ? 'Returned' : 'Part return'}</Badge>}
                  {s.status === 'paid' && <p className="text-[11px] uppercase text-muted-foreground">{s.payments.map((p) => p.mode).join(' + ')}</p>}
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </CardContent>
    </Card>
  )
}

export function RecentActivity() {
  const audit = useStore((s) => s.audit)
  const users = useStore((s) => s.users)
  const rows = useMemo(() => {
    const um = new Map(users.map((u) => [u.id, u]))
    return [...audit].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6).map((e) => ({ e, user: um.get(e.userId) }))
  }, [audit, users])
  return (
    <Card className="h-full">
      <CardHeader><CardTitle>Activity</CardTitle><CardDescription>Who did what, live</CardDescription></CardHeader>
      <CardContent>
        <ul className="space-y-3">
          <AnimatePresence initial={false}>
            {rows.map(({ e, user }) => (
              <motion.li key={e.id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={spring} className="flex items-start gap-3">
                {user ? <Avatar user={user} /> : <span className="chrome grid size-8 place-items-center rounded-full"><Receipt className="size-3.5" /></span>}
                <div className="min-w-0 flex-1">
                  <p className="text-sm leading-snug"><span className="font-medium">{user?.name.split(' ')[0] ?? 'System'}</span> <span className="text-muted-foreground">·</span> {e.action}</p>
                  <p className="truncate text-xs text-muted-foreground">{e.detail}</p>
                </div>
                <span className="shrink-0 text-[11px] text-muted-foreground">{fAgo(e.date)}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </CardContent>
    </Card>
  )
}
