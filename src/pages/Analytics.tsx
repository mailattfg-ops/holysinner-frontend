import { useMemo, useState } from 'react'
import { format, subDays } from 'date-fns'
import { BarChart3, IndianRupee, Package, ReceiptText, ShoppingBasket, TrendingUp } from 'lucide-react'
import { PageHeader, StatCard } from '@/components/common'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Input } from '@/components/ui/input'
import { useStore } from '@/lib/store'
import { inr, inrShort, pctDelta } from '@/lib/format'
import {
  getRange, inWindow, kpis, lines, type ChannelFilter, type RangeMode,
} from '@/components/analytics/lib'
import {
  BrandPerformance, CategoryInsights, FastMovers, Heatmap, SizeCurve, SlowMovers, TrendChart,
} from '@/components/analytics/Insights'
import Reports from '@/components/analytics/Reports'

const iso = (d: Date) => format(d, 'yyyy-MM-dd')

export default function AnalyticsPage() {
  const sales = useStore((s) => s.sales)
  const returns = useStore((s) => s.returns)
  const products = useStore((s) => s.products)
  const variants = useStore((s) => s.variants)
  const customers = useStore((s) => s.customers)

  const [mode, setMode] = useState<RangeMode>('weekly')
  const [channel, setChannel] = useState<ChannelFilter>('all')
  const [custom, setCustom] = useState({ from: iso(subDays(new Date(), 29)), to: iso(new Date()) })

  const range = useMemo(() => getRange(mode, custom), [mode, custom])
  const pmap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])
  const cur = useMemo(() => sales.filter((s) => inWindow(s, range.from, range.to, channel)), [sales, range, channel])
  const prev = useMemo(() => sales.filter((s) => inWindow(s, range.prevFrom, range.prevTo, channel)), [sales, range, channel])
  const ls = useMemo(() => lines(cur, pmap), [cur, pmap])
  const prevLs = useMemo(() => lines(prev, pmap), [prev, pmap])
  const k = useMemo(() => kpis(cur), [cur])
  const pk = useMemo(() => kpis(prev), [prev])

  const stats = [
    { label: 'Revenue', value: k.revenue, d: pctDelta(k.revenue, pk.revenue), format: inrShort, icon: IndianRupee, accent: true },
    { label: 'Gross profit', value: k.profit, d: pctDelta(k.profit, pk.profit), format: inrShort, icon: TrendingUp },
    { label: 'Bills', value: k.bills, d: pctDelta(k.bills, pk.bills), icon: ReceiptText },
    { label: 'Units sold', value: k.units, d: pctDelta(k.units, pk.units), icon: Package },
    { label: 'Avg bill value', value: k.avgBill, d: pctDelta(k.avgBill, pk.avgBill), format: (n: number) => inr(n), icon: ShoppingBasket },
    { label: 'Items per bill', value: k.ipb, d: pctDelta(k.ipb, pk.ipb), format: (n: number) => n.toFixed(2), icon: BarChart3 },
  ]

  return (
    <div>
      <PageHeader title="Analytics & Reports" description="What's selling, when, and where the margin is — store and online together." />

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Tabs value={mode} onValueChange={(v) => setMode(v as RangeMode)}>
          <TabsList className="w-full sm:w-auto">
            <TabsTrigger value="daily">Daily</TabsTrigger>
            <TabsTrigger value="weekly">Weekly</TabsTrigger>
            <TabsTrigger value="monthly">Monthly</TabsTrigger>
            <TabsTrigger value="custom">Custom</TabsTrigger>
          </TabsList>
        </Tabs>
        <Tabs value={channel} onValueChange={(v) => setChannel(v as ChannelFilter)}>
          <TabsList className="w-full sm:w-auto">
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="store">Store</TabsTrigger>
            <TabsTrigger value="online">Online</TabsTrigger>
          </TabsList>
        </Tabs>
        {mode === 'custom' && (
          <div className="flex items-center gap-2">
            <Input type="date" aria-label="From" value={custom.from} max={custom.to} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} className="w-auto flex-1" />
            <span className="text-sm text-muted-foreground">to</span>
            <Input type="date" aria-label="To" value={custom.to} min={custom.from} max={iso(new Date())} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} className="w-auto flex-1" />
          </div>
        )}
      </div>

      <Tabs defaultValue="insights">
        <TabsList className="mb-4">
          <TabsTrigger value="insights">Insights</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="insights" className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            {stats.map((s, i) => (
              <StatCard key={s.label} index={i} label={s.label} value={s.value} format={s.format} delta={s.d} icon={s.icon} accent={s.accent} hint={range.label} />
            ))}
          </div>
          <TrendChart cur={cur} prev={prev} range={range} />
          <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
            <FastMovers ls={ls} products={products} variants={variants} channel={channel} days={range.days} />
            <div className="space-y-4">
              <SlowMovers ls={ls} products={products} variants={variants} channel={channel} days={range.days} allSales={sales} />
              <BrandPerformance ls={ls} />
            </div>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <CategoryInsights ls={ls} prevLs={prevLs} />
            <SizeCurve ls={ls} />
          </div>
          <Heatmap allSales={sales} channel={channel} />
        </TabsContent>

        <TabsContent value="reports">
          <Reports ctx={{ sales, returns, products, customers, range, channel }} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
