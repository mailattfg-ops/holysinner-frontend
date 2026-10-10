import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { Gem, IndianRupee, Info, Repeat, Search, Sparkles, UserPlus, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { EmptyState, PageHeader, StatCard, spring } from '@/components/common'
import { AddCustomerDialog } from '@/components/customers/AddCustomerDialog'
import { CustomerSheet } from '@/components/customers/CustomerSheet'
import { type CustStat, SEGMENTS, SEG_CLASS, type Segment, segmentOf, statsByCustomer } from '@/components/customers/metrics'
import { monthStart, selectCls } from '@/components/trips/kit'
import { useStore } from '@/lib/store'
import { fAgo, inr, inrShort, initials, num } from '@/lib/format'
import { cn } from '@/lib/utils'

const FILTERS = ['All', 'VIP', 'Regular', 'New', 'Dormant'] as const
type Sort = 'spend' | 'recent' | 'points'
const EMPTY: CustStat = { bills: 0, spend: 0 }
const Initials = ({ name }: { name: string }) => (
  <span className="chrome grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold shadow-sm">{initials(name)}</span>
)

export default function CustomersPage() {
  const customers = useStore((s) => s.customers)
  const sales = useStore((s) => s.sales)
  const [params, setParams] = useSearchParams()
  const openId = params.get('id')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All')
  const [sort, setSort] = useState<Sort>('spend')
  const [adding, setAdding] = useState(false)

  const now = useMemo(() => Date.now(), [])
  const stats = useMemo(() => statsByCustomer(sales), [sales])

  const rows = useMemo(() => customers.map((c) => {
    const st = stats.get(c.id) ?? EMPTY
    return { c, st, seg: segmentOf(c, st, now) }
  }), [customers, stats, now])

  const kpis = useMemo(() => {
    const buyers = rows.filter((r) => r.st.bills >= 1)
    return {
      total: rows.length,
      newMonth: rows.filter((r) => new Date(r.c.createdAt).getTime() >= monthStart()).length,
      repeat: buyers.length ? (buyers.filter((r) => r.st.bills >= 2).length / buyers.length) * 100 : 0,
      ltv: buyers.length ? buyers.reduce((t, r) => t + r.st.spend, 0) / buyers.length : 0,
      points: rows.reduce((t, r) => t + r.c.loyaltyPoints, 0),
    }
  }, [rows])

  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f, f === 'All' ? rows.length : rows.filter((r) => SEGMENTS[f as Segment](r.c, r.st, now)).length])), [rows, now])

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    const digits = s.replace(/\D/g, '')
    return rows
      .filter((r) => filter === 'All' || SEGMENTS[filter](r.c, r.st, now))
      .filter((r) => !s || r.c.name.toLowerCase().includes(s) || (digits.length > 0 && r.c.phone.includes(digits)))
      .sort((a, b) => sort === 'spend' ? b.st.spend - a.st.spend
        : sort === 'points' ? b.c.loyaltyPoints - a.c.loyaltyPoints
        : (b.st.last ?? b.c.createdAt).localeCompare(a.st.last ?? a.c.createdAt))
  }, [rows, q, filter, sort, now])

  const open = (id: string) => setParams({ id })
  const segBadge = (seg: Segment | null) => seg
    ? <Badge variant="outline" className={cn('border', SEG_CLASS[seg])}>{seg}</Badge>
    : <span className="text-xs text-muted-foreground">—</span>
  // ponytail: renders up to 200 rows; add pagination/virtualisation if the list grows into thousands
  const shown = list.slice(0, 200)

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Every billed customer, their spend, visits and loyalty points."
        actions={<Button onClick={() => setAdding(true)}><UserPlus />Add customer</Button>}
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard index={0} accent label="Customers" value={kpis.total} icon={Users} hint={`${kpis.newMonth} new this month`} />
        <StatCard index={1} label="New this month" value={kpis.newMonth} icon={Sparkles} hint="captured at billing" />
        <StatCard index={2} label="Repeat rate" value={kpis.repeat} format={(n) => `${n.toFixed(1)}%`} icon={Repeat} hint="2+ bills" />
        <StatCard index={3} label="Avg lifetime value" value={kpis.ltv} format={inrShort} icon={IndianRupee} hint="per buying customer" />
        <StatCard index={4} label="Points outstanding" value={kpis.points} icon={Gem} hint="loyalty liability" />
      </div>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search name or phone…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select aria-label="Sort" className={cn(selectCls, 'sm:w-44')} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="spend">Sort: Lifetime spend</option>
          <option value="recent">Sort: Recent visit</option>
          <option value="points">Sort: Points</option>
        </select>
      </div>
      <div className="-mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            className={cn('relative shrink-0 rounded-full border px-3 py-1 text-sm transition-colors', filter === f ? 'border-transparent text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
            {filter === f && <motion.span layoutId="seg-pill" className="absolute inset-0 rounded-full bg-primary" transition={spring} />}
            <span className="relative">{f} <span className="tabular opacity-70">{counts[f]}</span></span>
          </button>
        ))}
      </div>

      {!shown.length ? (
        <Card><EmptyState icon={Users} title="No customers match" hint="Try another search or segment." /></Card>
      ) : (
        <>
          <Card className="hidden overflow-hidden py-0 md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Customer</th>
                    <th className="px-3 py-2.5 font-medium">City</th>
                    <th className="px-3 py-2.5 text-right font-medium">Bills</th>
                    <th className="px-3 py-2.5 text-right font-medium">Lifetime spend</th>
                    <th className="px-3 py-2.5 font-medium">Last visit</th>
                    <th className="px-3 py-2.5 text-right font-medium">Points</th>
                    <th className="px-3 py-2.5 font-medium">Segment</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map(({ c, st, seg }) => (
                    <tr key={c.id} onClick={() => open(c.id)} className="cursor-pointer border-b transition-colors last:border-0 hover:bg-muted/40">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-3">
                          <Initials name={c.name} />
                          <div className="min-w-0">
                            <div className="truncate font-medium">{c.name}</div>
                            <div className="tabular text-xs text-muted-foreground">{c.phone}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">{c.city}</td>
                      <td className="tabular px-3 py-2.5 text-right">{st.bills}</td>
                      <td className="tabular px-3 py-2.5 text-right font-medium">{inr(st.spend)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">{st.last ? fAgo(st.last) : 'Never'}</td>
                      <td className="tabular px-3 py-2.5 text-right">{num(c.loyaltyPoints)}</td>
                      <td className="px-3 py-2.5">{segBadge(seg)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid gap-2 md:hidden">
            {shown.map(({ c, st, seg }) => (
              <Card key={c.id} className="gap-0 px-4 py-3" onClick={() => open(c.id)}>
                <div className="flex items-center gap-3">
                  <Initials name={c.name} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{c.name}</div>
                    <div className="tabular truncate text-xs text-muted-foreground">{c.phone} · {c.city}</div>
                  </div>
                  {segBadge(seg)}
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs">
                  <div><div className="text-muted-foreground">Spend</div><div className="tabular font-semibold">{inr(st.spend)}</div></div>
                  <div><div className="text-muted-foreground">Bills · pts</div><div className="tabular font-semibold">{st.bills} · {num(c.loyaltyPoints)}</div></div>
                  <div className="text-right"><div className="text-muted-foreground">Last visit</div><div className="font-medium">{st.last ? fAgo(st.last) : 'Never'}</div></div>
                </div>
              </Card>
            ))}
          </div>
          {list.length > shown.length && <p className="mt-2 text-center text-xs text-muted-foreground">Showing {shown.length} of {list.length} — refine the search to narrow down.</p>}
        </>
      )}

      <Card className="mt-5 border-dashed bg-muted/30 py-3">
        <CardContent className="flex items-start gap-2.5 px-4 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" />
          Customer data is captured at billing (phone is the key). WhatsApp Business API campaigns are planned for phase 2.
        </CardContent>
      </Card>

      <CustomerSheet customerId={openId} onClose={() => setParams({}, { replace: true })} />
      <AddCustomerDialog open={adding} onOpenChange={setAdding} onCreated={open} />
    </div>
  )
}
