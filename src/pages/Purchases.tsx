import { Fragment, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, FileText, IndianRupee, PackagePlus, Plane, Trophy, Wallet } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState, PageHeader, StatCard, spring } from '@/components/common'
import { PurchaseDialog } from '@/components/purchases/PurchaseDialog'
import { SuppliersTab } from '@/components/purchases/SuppliersTab'
import { monthStart } from '@/components/trips/kit'
import { productMap, useStore, variantMap } from '@/lib/store'
import { fDate, inr, inrShort, num } from '@/lib/format'
import type { Purchase, Supplier } from '@/lib/types'
import { cn } from '@/lib/utils'

export default function PurchasesPage() {
  const purchases = useStore((s) => s.purchases)
  const suppliers = useStore((s) => s.suppliers)
  const products = useStore((s) => s.products)
  const variants = useStore((s) => s.variants)
  const trips = useStore((s) => s.trips)
  const [params, setParams] = useSearchParams()
  const tripParam = params.get('trip') ?? undefined // from Trips → "Add purchase for this trip"
  const [open, setOpen] = useState(!!tripParam)
  const [expanded, setExpanded] = useState<string | null>(null)

  const sMap = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers])
  const vMap = useMemo(() => variantMap(variants), [variants])
  const pMap = useMemo(() => productMap(products), [products])
  const tMap = useMemo(() => new Map(trips.map((t) => [t.id, t])), [trips])
  const list = useMemo(() => [...purchases].sort((a, b) => b.date.localeCompare(a.date)), [purchases])

  const stats = useMemo(() => {
    const ms = monthStart()
    const month = purchases.filter((p) => new Date(p.date).getTime() >= ms)
    const bySup = new Map<string, number>()
    for (const p of month.length ? month : purchases) bySup.set(p.supplierId, (bySup.get(p.supplierId) ?? 0) + p.total)
    const top = [...bySup].sort((a, b) => b[1] - a[1])[0]
    return {
      monthTotal: month.reduce((t, p) => t + p.total, 0),
      due: purchases.reduce((t, p) => t + p.total - p.paid, 0),
      dueCount: purchases.filter((p) => p.paid < p.total).length,
      bills: month.length,
      top: top ? { name: sMap.get(top[0])?.name ?? '—', amount: top[1] } : null,
    }
  }, [purchases, sMap])

  const units = (p: Purchase) => p.items.reduce((t, i) => t + i.qty, 0)
  const toggle = (id: string) => setExpanded((e) => (e === id ? null : id))

  const balance = (p: Purchase) => p.total - p.paid > 0
    ? <Badge variant="destructive" className="tabular">Due {inr(p.total - p.paid)}</Badge>
    : <Badge variant="secondary">Paid</Badge>
  const tripBadge = (p: Purchase) => {
    const t = p.tripId && tMap.get(p.tripId)
    return t ? (
      <Badge asChild variant="outline" className="gap-1">
        <Link to="/trips" onClick={(e) => e.stopPropagation()}><Plane className="size-3" />{t.city} trip</Link>
      </Badge>
    ) : null
  }
  const supplierCell = (s?: Supplier) => (
    <div className="min-w-0">
      <div className="truncate font-medium">{s?.name ?? 'Unknown'}</div>
      <div className="truncate text-xs text-muted-foreground">{s ? `${s.city}, ${s.state}` : ''}</div>
    </div>
  )
  const itemLines = (p: Purchase) => (
    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring} className="overflow-hidden">
      <div className="grid gap-1.5 py-2">
        {p.items.map((i, k) => {
          const v = vMap.get(i.variantId)
          const pr = v && pMap.get(v.productId)
          return (
            <div key={k} className="flex items-center gap-3 rounded-lg bg-muted/50 px-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{pr?.name ?? i.variantId}</div>
                <div className="text-xs text-muted-foreground">{v ? `${v.size} · ${v.color}` : ''}</div>
              </div>
              <span className="tabular text-xs text-muted-foreground">{i.qty} × {inr(i.cost)}</span>
              <span className="tabular w-20 text-right font-medium">{inr(i.qty * i.cost)}</span>
            </div>
          )
        })}
        <div className="px-3 text-xs text-muted-foreground">Received into {p.channel === 'store' ? 'Store' : 'Online'} stock</div>
      </div>
    </motion.div>
  )

  return (
    <div>
      <PageHeader
        title="Purchases"
        description="Supplier bills, stock receipts and payables."
        actions={<Button onClick={() => setOpen(true)}><PackagePlus />New purchase entry</Button>}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard index={0} accent label="Purchases this month" value={stats.monthTotal} format={inrShort} icon={IndianRupee} hint={`${stats.bills} bills`} />
        <StatCard index={1} label="Payable to suppliers" value={stats.due} format={inrShort} icon={Wallet} hint={`${stats.dueCount} bills open`} />
        <StatCard index={2} label="Bills this month" value={stats.bills} icon={FileText} hint="supplier invoices" />
        <StatCard index={3} label="Top supplier" value={stats.top?.amount ?? 0} format={inrShort} icon={Trophy} hint={<span className="line-clamp-1">{stats.top?.name ?? '—'}</span>} />
      </div>

      <Tabs defaultValue="entries">
        <TabsList className="mb-3">
          <TabsTrigger value="entries">Purchase entries</TabsTrigger>
          <TabsTrigger value="suppliers">Suppliers</TabsTrigger>
        </TabsList>

        <TabsContent value="entries">
          {!list.length ? (
            <Card><EmptyState icon={PackagePlus} title="No purchases yet" hint="Record your first supplier bill to add stock." /></Card>
          ) : (
            <>
              {/* desktop */}
              <Card className="hidden overflow-hidden py-0 md:block">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="w-8 px-3 py-2.5" />
                        <th className="px-3 py-2.5 font-medium">Date</th>
                        <th className="px-3 py-2.5 font-medium">Bill no</th>
                        <th className="px-3 py-2.5 font-medium">Supplier</th>
                        <th className="px-3 py-2.5 text-right font-medium">Items</th>
                        <th className="px-3 py-2.5 text-right font-medium">Units</th>
                        <th className="px-3 py-2.5 text-right font-medium">Total</th>
                        <th className="px-3 py-2.5 text-right font-medium">Paid</th>
                        <th className="px-3 py-2.5 font-medium">Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((p) => (
                        <Fragment key={p.id}>
                          <tr onClick={() => toggle(p.id)} className="cursor-pointer border-b transition-colors last:border-0 hover:bg-muted/40">
                            <td className="px-3 py-2.5"><ChevronDown className={cn('size-4 text-muted-foreground transition-transform', expanded === p.id && 'rotate-180')} /></td>
                            <td className="whitespace-nowrap px-3 py-2.5">{fDate(p.date)}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs">{p.billNo}</td>
                            <td className="max-w-56 px-3 py-2.5">{supplierCell(sMap.get(p.supplierId))}</td>
                            <td className="tabular px-3 py-2.5 text-right">{p.items.length}</td>
                            <td className="tabular px-3 py-2.5 text-right">{num(units(p))}</td>
                            <td className="tabular px-3 py-2.5 text-right font-medium">{inr(p.total)}</td>
                            <td className="tabular px-3 py-2.5 text-right text-muted-foreground">{inr(p.paid)}</td>
                            <td className="px-3 py-2.5"><div className="flex flex-wrap gap-1">{balance(p)}{tripBadge(p)}</div></td>
                          </tr>
                          <AnimatePresence initial={false}>
                            {expanded === p.id && (
                              <tr className="border-b bg-muted/20">
                                <td colSpan={9} className="px-6">{itemLines(p)}</td>
                              </tr>
                            )}
                          </AnimatePresence>
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* mobile */}
              <div className="grid gap-2 md:hidden">
                {list.map((p) => (
                  <Card key={p.id} className="gap-0 px-4 py-3" onClick={() => toggle(p.id)}>
                    <div className="flex items-start justify-between gap-3">
                      {supplierCell(sMap.get(p.supplierId))}
                      <div className="text-right">
                        <div className="tabular font-semibold">{inr(p.total)}</div>
                        <div className="text-xs text-muted-foreground">{fDate(p.date)}</div>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="font-mono">{p.billNo}</span>·<span>{p.items.length} items · {num(units(p))} units</span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {balance(p)}{tripBadge(p)}
                      <ChevronDown className={cn('ml-auto size-4 text-muted-foreground transition-transform', expanded === p.id && 'rotate-180')} />
                    </div>
                    <AnimatePresence initial={false}>{expanded === p.id && itemLines(p)}</AnimatePresence>
                  </Card>
                ))}
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="suppliers"><SuppliersTab /></TabsContent>
      </Tabs>

      <PurchaseDialog key={tripParam} defaultTripId={tripParam} open={open} onOpenChange={(o) => { setOpen(o); if (!o && tripParam) setParams({}, { replace: true }) }} />
    </div>
  )
}
