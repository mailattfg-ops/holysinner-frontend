import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ArrowRightLeft, CheckCircle2, Globe, IndianRupee, PackageX, Receipt, RefreshCw, ShoppingBag, ShoppingCart } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage, serverMode } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Switch } from '@/components/ui/switch'
import { EmptyState, PageHeader, ProductThumb, StatCard, spring } from '@/components/common'
import { CATEGORIES } from '@/lib/catalog'
import { fAgo, fDateTime, inr, inrShort, num } from '@/lib/format'
import { productMap, useStore } from '@/lib/store'
import { saleNet } from '@/lib/money'
import { useSaving } from '@/lib/useSaving'
import { cn } from '@/lib/utils'

const chartConfig = {
  store: { label: 'Store', color: 'var(--chart-2)' },
  online: { label: 'Online', color: 'var(--chart-1)' },
} satisfies ChartConfig

export default function OnlinePage() {
  const sales = useStore((s) => s.sales)
  const variants = useStore((s) => s.variants)
  const products = useStore((s) => s.products)
  const customers = useStore((s) => s.customers)
  const audit = useStore((s) => s.audit)
  const [limit, setLimit] = useState(10)
  const [pushLimit, setPushLimit] = useState(8)

  const pm = useMemo(() => productMap(products), [products])
  const cm = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers])
  const orders = useMemo(() => sales.filter((s) => s.channel === 'online').sort((a, b) => b.date.localeCompare(a.date)), [sales])

  const stats = useMemo(() => {
    const m = new Date(); m.setDate(1); m.setHours(0, 0, 0, 0)
    const month = orders.filter((o) => new Date(o.date) >= m)
    const revenue = month.reduce((t, o) => t + saleNet(o).revenue, 0)
    return {
      revenue, count: month.length, aov: month.length ? revenue / month.length : 0,
      listed: variants.reduce((t, v) => t + v.stockOnline, 0),
      oos: variants.filter((v) => v.stockOnline === 0).length,
    }
  }, [orders, variants])

  const split = useMemo(() => CATEGORIES.map((category) => {
    let store = 0, online = 0
    for (const v of variants) if (pm.get(v.productId)?.category === category) { store += v.stockOffline; online += v.stockOnline }
    return { category, store, online }
  }), [variants, pm])

  const pushable = useMemo(() => variants.filter((v) => v.stockOnline === 0 && v.stockOffline > 0).sort((a, b) => b.stockOffline - a.stockOffline), [variants])
  const log = useMemo(() => audit.filter((a) => /shopify|transfer/i.test(a.action)).slice(0, 8), [audit])

  const [pushing, guard] = useSaving() // a second tap would push the stock twice
  const push = (id: string, qty: number) => guard(() =>
    useStore.getState().transferStock(id, qty, 'store').then(
      () => toast.success(`Pushed ${qty} to online`, { description: id }),
      (e) => toast.error('Stock not moved', { description: errorMessage(e) }),
    ))

  return (
    <div>
      <PageHeader title="Online store" description="Online orders and the online stock pool, kept apart from the store's." />
      {!serverMode && <ShopifyDemoPanel />}

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard index={0} accent label="Online revenue" value={stats.revenue} format={inrShort} icon={IndianRupee} hint="this month" />
        <StatCard index={1} label="Orders" value={stats.count} icon={ShoppingCart} hint="this month" />
        <StatCard index={2} label="Avg order" value={stats.aov} format={(n) => inr(n)} icon={Receipt} hint="per order" />
        <StatCard index={3} label="Listed online" value={stats.listed} icon={Globe} hint="units in the online pool" />
        <StatCard index={4} label="Out of stock" value={stats.oos} icon={PackageX} hint="variants online" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* orders */}
        <Card className="py-4">
          <CardHeader className="px-4"><CardTitle>Online orders</CardTitle><CardDescription>{num(orders.length)} online orders, newest first</CardDescription></CardHeader>
          <CardContent className="px-4">
            {!orders.length ? <EmptyState icon={ShoppingCart} title="No online orders yet" hint="Hit Sync now to pull orders." /> : (
              <div className="grid divide-y">
                <AnimatePresence initial={false}>
                  {orders.slice(0, limit).map((o) => {
                    const c = o.customerId ? cm.get(o.customerId) : undefined
                    const items = o.items.reduce((t, i) => t + i.qty, 0)
                    return (
                      <motion.div key={o.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} transition={spring}
                        className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 py-3 sm:grid-cols-[6rem_minmax(0,1fr)_auto_auto] sm:items-center">
                        <div className="font-mono text-sm font-medium">{o.invoiceNo}</div>
                        <div className="tabular text-right font-semibold sm:order-last">{inr(o.total)}</div>
                        <div className="min-w-0 text-sm">
                          <div className="truncate">{c?.name ?? 'Guest'} <span className="text-muted-foreground">· {items} item{items > 1 ? 's' : ''}</span></div>
                          <div className="text-xs text-muted-foreground">{fDateTime(o.date)}</div>
                        </div>
                        <div className="flex items-center gap-1.5 justify-self-end">
                          {o.interState ? <Badge variant="outline">IGST</Badge> : <Badge variant="ghost" className="text-muted-foreground">Kerala</Badge>}
                          <Badge variant={o.status === 'paid' ? 'secondary' : 'destructive'}>{o.status === 'paid' ? 'Paid' : o.status === 'returned' ? 'Returned' : 'Part return'}</Badge>
                        </div>
                      </motion.div>
                    )
                  })}
                </AnimatePresence>
              </div>
            )}
            {orders.length > limit && <div className="mt-3 text-center"><Button variant="outline" onClick={() => setLimit((l) => l + 10)}>Load more</Button></div>}
          </CardContent>
        </Card>

        {/* sync log */}
        <Card className="py-4">
          <CardHeader className="px-4"><CardTitle>Channel log</CardTitle><CardDescription>Recent moves between store and online stock</CardDescription></CardHeader>
          <CardContent className="px-4">
            {!log.length ? <EmptyState icon={RefreshCw} title="No transfers yet" /> : (
              <ol className="relative grid gap-4 border-l pl-5">
                <AnimatePresence initial={false}>
                  {log.map((a, i) => (
                    <motion.li key={a.id} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ ...spring, delay: i * 0.04 }} className="relative">
                      <span className={cn('absolute top-1 -left-[1.6rem] grid size-3 place-items-center rounded-full ring-4 ring-card', /shopify/i.test(a.action) ? 'bg-[#95bf47]' : 'bg-primary')} />
                      <div className="text-sm font-medium">{a.action}</div>
                      <div className="truncate text-xs text-muted-foreground">{a.detail}</div>
                      <div className="text-[11px] text-muted-foreground">{fAgo(a.date)}</div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      {/* channel split */}
      <h2 className="mt-8 mb-1 text-lg font-semibold tracking-tight">Channel split</h2>
      <p className="mb-4 max-w-2xl text-sm text-muted-foreground">
        Store and online keep <b className="text-foreground">separate stock pools</b>, so a walk-in customer can never buy the last piece that was just sold online.
        Move units between pools when one side runs dry.
      </p>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="py-4">
          <CardHeader className="px-4"><CardTitle className="text-sm">Units by category</CardTitle></CardHeader>
          <CardContent className="px-2 sm:px-4">
            <ChartContainer config={chartConfig} className="aspect-auto h-80 w-full">
              <BarChart data={split} layout="vertical" margin={{ left: 0, right: 8 }}>
                <CartesianGrid horizontal={false} />
                <XAxis type="number" tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="category" tickLine={false} axisLine={false} width={84} tick={{ fontSize: 11 }} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar dataKey="store" stackId="a" fill="var(--color-store)" radius={[4, 0, 0, 4]} />
                <Bar dataKey="online" stackId="a" fill="var(--color-online)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card className="py-4">
          <CardHeader className="px-4">
            <CardTitle className="text-sm">Sold out online, available in store</CardTitle>
            <CardDescription>{pushable.length} variants you could be selling online</CardDescription>
          </CardHeader>
          <CardContent className="px-4">
            {!pushable.length ? <EmptyState icon={CheckCircle2} title="Online pool is healthy" /> : (
              <div className="grid divide-y">
                <AnimatePresence initial={false}>
                  {pushable.slice(0, pushLimit).map((v) => {
                    const p = pm.get(v.productId)
                    const qty = Math.min(2, v.stockOffline)
                    return (
                      <motion.div key={v.id} layout exit={{ opacity: 0, x: 40 }} transition={spring} className="flex items-center gap-3 py-2.5">
                        <ProductThumb product={p} className="size-9" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">{p?.name}</div>
                          <div className="truncate text-xs text-muted-foreground">{v.size} · {v.color} · store {v.stockOffline}</div>
                        </div>
                        <Button size="sm" variant="outline" disabled={pushing} onClick={() => push(v.id, qty)}><ArrowRightLeft />Push {qty} to online</Button>
                      </motion.div>
                    )
                  })}
                </AnimatePresence>
              </div>
            )}
            {pushable.length > pushLimit && <div className="mt-3 text-center"><Button variant="ghost" size="sm" onClick={() => setPushLimit((l) => l + 8)}>Show more</Button></div>}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// ponytail: demo only. It simulates a connected Shopify store; the real shop's won't be connected (step 16 dropped).
function ShopifyDemoPanel() {
  const shopify = useStore((s) => s.shopify)
  const [syncing, setSyncing] = useState(false)
  const sync = () => {
    setSyncing(true)
    setTimeout(() => {
      const n = useStore.getState().shopifySync()
      setSyncing(false)
      toast.success(`Pulled ${n} new order${n === 1 ? '' : 's'} · inventory pushed`, { description: `${num(useStore.getState().variants.length)} SKUs synced to ${shopify.storeUrl}` })
    }, 1200)
  }

  const setAuto = (autoSync: boolean) => {
    useStore.getState().setAutoSync(autoSync)
    toast(autoSync ? 'Auto-sync on — every 15 minutes' : 'Auto-sync paused')
  }

  return (
    <Card className="chrome-border mb-6 overflow-hidden py-0">
      <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="flex flex-1 items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[#95bf47] text-white shadow-md">
            <ShoppingBag className="size-7" strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">Shopify</span>
              <Badge variant="secondary" className="gap-1.5">
                <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60" /><span className="relative size-2 rounded-full bg-emerald-500" /></span>
                {shopify.connected ? 'Connected' : 'Disconnected'}
              </Badge>
            </div>
            <a href={`https://${shopify.storeUrl}`} target="_blank" rel="noreferrer" className="block truncate text-sm text-muted-foreground hover:text-foreground">{shopify.storeUrl}</a>
            <div className="text-xs text-muted-foreground">Last sync {fAgo(shopify.lastSync)}</div>
          </div>
        </div>
        <div className="flex items-center justify-between gap-4 sm:justify-end">
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={shopify.autoSync} onCheckedChange={setAuto} />
            Auto-sync
          </label>
          <Button size="lg" className="h-11 px-5" onClick={sync} disabled={syncing}>
            <motion.span animate={syncing ? { rotate: 360 } : { rotate: 0 }} transition={syncing ? { repeat: Infinity, duration: 0.8, ease: 'linear' } : { duration: 0 }} className="inline-flex">
              <RefreshCw />
            </motion.span>
            {syncing ? 'Syncing…' : 'Sync now'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
