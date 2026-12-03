import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { CalendarDays, HandCoins, MapPinned, Package, Plane, Plus, Route } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar } from '@/components/AppShell'
import { EmptyState, PageHeader, StatCard, spring, stagger } from '@/components/common'
import { monthStart } from '@/components/trips/kit'
import { PlanTripDialog } from '@/components/trips/PlanTripDialog'
import { BalanceLine, StatusBadge, TripSheet } from '@/components/trips/TripSheet'
import { useStore } from '@/lib/store'
import { tripCost } from '@/lib/money'
import { fDate, inr, inrShort } from '@/lib/format'

const ORDER = { ongoing: 0, planned: 1, settled: 2 } as const

export default function TripsPage() {
  const trips = useStore((s) => s.trips)
  const users = useStore((s) => s.users)
  const purchases = useStore((s) => s.purchases)
  const [openId, setOpenId] = useState<string | null>(null)
  const [planning, setPlanning] = useState(false)

  const uMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users])
  const bought = useMemo(() => {
    const m = new Map<string, { count: number; value: number }>()
    for (const p of purchases) if (p.tripId) {
      const x = m.get(p.tripId) ?? { count: 0, value: 0 }
      m.set(p.tripId, { count: x.count + 1, value: x.value + p.total })
    }
    return m
  }, [purchases])

  const list = useMemo(() => [...trips].sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.startDate.localeCompare(a.startDate)), [trips])

  const stats = useMemo(() => {
    const ms = monthStart()
    return {
      active: trips.filter((t) => t.status === 'ongoing').length,
      planned: trips.filter((t) => t.status === 'planned').length,
      spend: trips.filter((t) => t.status !== 'planned' && new Date(t.startDate).getTime() >= ms).reduce((s, t) => s + tripCost(t).total, 0),
      advances: trips.filter((t) => t.status !== 'settled').reduce((s, t) => s + t.advance, 0),
      stock: [...bought.values()].reduce((s, b) => s + b.value, 0),
      stockBills: [...bought.values()].reduce((s, b) => s + b.count, 0),
    }
  }, [trips, bought])

  const destinations = useMemo(() => {
    const m = new Map<string, { city: string; state: string; trips: number; spend: number }>()
    for (const t of trips) {
      const x = m.get(t.city) ?? { city: t.city, state: t.state, trips: 0, spend: 0 }
      x.trips++
      if (t.status !== 'planned') x.spend += tripCost(t).total
      m.set(t.city, x)
    }
    return [...m.values()].sort((a, b) => b.spend - a.spend || b.trips - a.trips)
  }, [trips])
  const maxSpend = Math.max(1, ...destinations.map((d) => d.spend))

  return (
    <div>
      <PageHeader
        title="Buying trips"
        description="Staff travel to Surat, Tiruppur, Agra, Delhi & more to source stock — each trip tracks daily allowance, trip payment, advance, expenses and the stock bought."
        actions={<Button onClick={() => setPlanning(true)}><Plus />Plan new trip</Button>}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard index={0} accent label="Active trips" value={stats.active} icon={Plane} hint={`${stats.planned} planned`} />
        <StatCard index={1} label="Trip spend · month" value={stats.spend} format={inrShort} icon={Route} hint="allowance + pay + expenses" />
        <StatCard index={2} label="Advances out" value={stats.advances} format={inrShort} icon={HandCoins} hint="not yet settled" />
        <StatCard index={3} label="Stock via trips" value={stats.stock} format={inrShort} icon={Package} hint={`${stats.stockBills} bills`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        {!list.length ? (
          <Card><EmptyState icon={Plane} title="No trips yet" hint="Plan a buying trip to start tracking advances and expenses." /></Card>
        ) : (
          <motion.div variants={stagger.container} initial="hidden" animate="show" className="grid grid-cols-1 content-start gap-3 sm:grid-cols-2">
            {list.map((t) => {
              const c = tripCost(t)
              const u = uMap.get(t.staffId)
              const b = bought.get(t.id)
              return (
                <motion.div key={t.id} layout variants={stagger.item} whileHover={{ y: -2 }} transition={spring}>
                  <Card className="h-full cursor-pointer gap-3 py-4 transition-shadow hover:shadow-md" onClick={() => setOpenId(t.id)}>
                    <CardContent className="grid gap-3 px-4">
                      <div className="flex items-start gap-3">
                        {u && <Avatar user={u} className="size-9" />}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">{u?.name ?? 'Staff'}</div>
                          <div className="truncate font-semibold">Kochi → {t.city}, <span className="font-normal text-muted-foreground">{t.state}</span></div>
                        </div>
                        <StatusBadge status={t.status} />
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <CalendarDays className="size-3.5" />{fDate(t.startDate)} – {fDate(t.endDate)} · {c.days} days
                      </div>
                      <p className="line-clamp-1 text-sm">{t.purpose}</p>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg bg-muted/50 p-2.5 text-xs">
                        <span className="text-muted-foreground">Allowance</span><span className="tabular text-right">{inr(t.allowancePerDay)} × {c.days} = {inr(c.allowance)}</span>
                        <span className="text-muted-foreground">Trip payment</span><span className="tabular text-right">{inr(c.payment)}</span>
                        <span className="text-muted-foreground">Expenses</span><span className="tabular text-right">{inr(c.expenses)}</span>
                        <span className="text-muted-foreground">Advance</span><span className="tabular text-right">− {inr(t.advance)}</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <BalanceLine balance={c.balance} className="text-sm" />
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <Package className="size-3.5" />{b ? `${b.count} bills · ${inrShort(b.value)}` : 'No purchases'}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              )
            })}
          </motion.div>
        )}

        <Card className="h-fit gap-3 py-4">
          <CardHeader className="px-4">
            <CardTitle className="flex items-center gap-2 text-base"><MapPinned className="size-4 text-primary" />Where we buy</CardTitle>
            <p className="text-xs text-muted-foreground">Trip spend by destination</p>
          </CardHeader>
          <CardContent className="grid gap-3 px-4">
            {destinations.map((d, i) => (
              <div key={d.city} className="grid gap-1">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{d.city} <span className="text-xs font-normal text-muted-foreground">{d.state}</span></span>
                  <span className="tabular shrink-0 text-xs text-muted-foreground">{d.trips} trip{d.trips > 1 ? 's' : ''} · {inrShort(d.spend)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <motion.div className="h-full rounded-full" style={{ background: i === 0 ? 'var(--chart-1)' : 'var(--chart-2)' }}
                    initial={{ width: 0 }} animate={{ width: `${Math.max(3, (d.spend / maxSpend) * 100)}%` }} transition={{ ...spring, delay: 0.15 + i * 0.05 }} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <TripSheet tripId={openId} onClose={() => setOpenId(null)} />
      <PlanTripDialog open={planning} onOpenChange={setPlanning} />
    </div>
  )
}
