import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeftRight, ArrowRight, CheckCircle2, Info, PackagePlus, Plus, Tag } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState, ProductThumb, spring } from '@/components/common'
import { Avatar } from '@/components/AppShell'
import { fDate, fDateTime, inr, inrShort } from '@/lib/format'
import { productMap, useStore, variantMap } from '@/lib/store'
import type { Product, Variant } from '@/lib/types'
import { useSaving } from '@/lib/useSaving'
import { cn } from '@/lib/utils'
import { type DeadAction, type DeadRow, totalQty } from '@/lib/catalog'

// ---------- Low stock
export function LowStock({ variants, products }: { variants: Variant[]; products: Product[] }) {
  const navigate = useNavigate()
  const pm = useMemo(() => productMap(products), [products])
  const low = useMemo(() => variants.filter((v) => totalQty(v) <= v.reorderLevel).sort((a, b) => totalQty(a) - totalQty(b)), [variants])
  const [moving, guard] = useSaving() // a second tap would move the stock twice

  if (!low.length) return <EmptyState icon={CheckCircle2} title="All stocked up" hint="No variant is at or below its reorder level." />

  const move = (v: Variant, from: 'store' | 'online', n: number) => guard(() =>
    useStore.getState().transferStock(v.id, n, from).then(
      () => toast.success(`Moved ${n} pcs ${from === 'store' ? 'Store → Online' : 'Online → Store'}`, { description: v.id }),
      (e) => toast.error('Stock not moved', { description: errorMessage(e) }),
    ))

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{low.length} variants at or below reorder level (store + online).</p>
        <Button size="sm" onClick={() => navigate('/purchases')}><PackagePlus />Raise purchase</Button>
      </div>
      <motion.div layout className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        <AnimatePresence initial={false}>
          {low.map((v) => {
            const p = pm.get(v.productId)
            const reorder = Math.max(6, v.reorderLevel * 3 - totalQty(v))
            // balance channels: move half the difference toward the emptier side
            const from = v.stockOnline > v.stockOffline ? 'online' : 'store'
            const n = Math.max(1, Math.floor(Math.abs(v.stockOnline - v.stockOffline) / 2))
            const canMove = (from === 'online' ? v.stockOnline : v.stockOffline) > 0 && v.stockOnline !== v.stockOffline
            return (
              <motion.div key={v.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={spring}>
                <Card className="h-full py-3">
                  <CardContent className="grid gap-2.5 px-3">
                    <div className="flex items-center gap-3">
                      <ProductThumb product={p} className="size-9" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{p?.name}</div>
                        <div className="truncate text-xs text-muted-foreground">{v.size} · {v.color} · <span className="font-mono">{v.id}</span></div>
                      </div>
                      <Badge variant="destructive" className="tabular">{totalQty(v)} left</Badge>
                    </div>
                    <div className="tabular flex items-center justify-between rounded-lg bg-muted/50 px-2.5 py-1.5 text-xs">
                      <span>Store <b>{v.stockOffline}</b></span>
                      <span>Online <b>{v.stockOnline}</b></span>
                      <span>Reorder at <b>{v.reorderLevel}</b></span>
                      <span className="text-primary">Order <b>{reorder}</b></span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {canMove && (
                        <Button size="xs" variant="outline" disabled={moving} onClick={() => move(v, from, n)}>
                          <ArrowLeftRight />Move {n} from {from}
                        </Button>
                      )}
                      <Button size="xs" variant="secondary" onClick={() => { toast.info(`Add ${reorder} × ${v.id} to the purchase entry`); navigate('/purchases') }}>
                        <Plus />Add to purchase
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </motion.div>
    </div>
  )
}

// ---------- Dead stock
const ACTION_STYLE: Record<DeadAction, string> = {
  'Clearance 30%': 'bg-primary text-primary-foreground',
  'Bundle offer': 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  'Return to supplier': 'bg-foreground text-background',
  'Move online': 'chrome text-foreground',
}

export function DeadStock({ rows, days }: { rows: DeadRow[]; days: number }) {
  const offers = useStore((s) => s.offers)
  const live = offers.some((o) => o.code === 'CLEAR30' && o.active)
  const total = rows.reduce((t, r) => t + r.value, 0)
  const max = Math.max(1, ...rows.map((r) => r.value))

  const clearance = async () => {
    try {
      await useStore.getState().upsertOffer({ code: 'CLEAR30', type: 'percent', value: 30, minBill: 0, active: true, description: 'Clearance on dead stock' })
      toast.success('Clearance offer CLEAR30 is live', { description: '30% off, no minimum bill — apply it at POS.' })
    } catch (e) {
      toast.error('Offer not saved', { description: errorMessage(e) })
    }
  }

  return (
    <div className="grid gap-4">
      <Card className="py-4">
        <CardContent className="flex flex-col gap-3 px-4 sm:flex-row sm:items-center">
          <span className="chrome grid size-10 shrink-0 place-items-center rounded-xl shadow-sm"><Info className="size-4" /></span>
          <div className="flex-1 text-sm">
            <p className="font-medium">How dead stock is flagged</p>
            <p className="text-muted-foreground">
              A product is dead when it has been on the shelf for more than <b>{days} days</b> and hasn't sold a single piece in the last {days} days.
              That stock is capital you've already paid for — <b className="text-foreground">{inr(total)}</b> at cost right now.
            </p>
          </div>
          <Button onClick={clearance} disabled={!rows.length} variant={live ? 'outline' : 'default'}>
            <Tag />{live ? 'CLEAR30 is live' : 'Create clearance offer'}
          </Button>
        </CardContent>
      </Card>

      {!rows.length ? <EmptyState icon={CheckCircle2} title="No dead stock" hint={`Everything has sold within the last ${days} days.`} /> : (
        <>
          <Card className="py-4">
            <CardContent className="grid gap-2.5 px-4">
              <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">Capital tied up per product</p>
              {rows.map((r, i) => (
                <div key={r.product.id} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-xs sm:grid-cols-[minmax(0,14rem)_1fr_auto]">
                  <span className="truncate">{r.product.name}</span>
                  <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                    <motion.div className="h-full rounded-full bg-primary" initial={{ width: 0 }} animate={{ width: `${(r.value / max) * 100}%` }} transition={{ ...spring, delay: i * 0.05 }} />
                  </div>
                  <span className="tabular font-medium">{inrShort(r.value)}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="grid gap-2">
            {rows.map((r) => (
              <Card key={r.product.id} className="py-3">
                <CardContent className="grid grid-cols-[auto_1fr] items-center gap-3 px-3 sm:grid-cols-[auto_minmax(0,1fr)_repeat(4,minmax(0,6rem))_auto]">
                  <ProductThumb product={r.product} />
                  <div className="min-w-0">
                    <div className="truncate font-medium">{r.product.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{r.product.brand} · {r.product.category}</div>
                  </div>
                  <Stat label="Last sold" value={r.lastSold ? fDate(r.lastSold) : 'never'} />
                  <Stat label="Idle" value={`${r.idleDays} days`} />
                  <Stat label="Units" value={String(r.units)} />
                  <Stat label="At cost" value={inr(r.value)} />
                  <span className={cn('col-span-2 w-fit rounded-full px-2.5 py-1 text-xs font-medium sm:col-span-1', ACTION_STYLE[r.action])}>{r.action}</span>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="tabular text-xs max-sm:inline-flex max-sm:gap-1">
      <div className="text-muted-foreground">{label}<span className="sm:hidden">:</span></div>
      <div className="font-medium">{value}</div>
    </div>
  )
}

// ---------- Transfers
export function Transfers({ onNew }: { onNew: () => void }) {
  const transfers = useStore((s) => s.transfers)
  const variants = useStore((s) => s.variants)
  const products = useStore((s) => s.products)
  const users = useStore((s) => s.users)
  const [limit, setLimit] = useState(25)
  const vm = useMemo(() => variantMap(variants), [variants])
  const pm = useMemo(() => productMap(products), [products])

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Every move between the shop floor and the online pool.</p>
        <Button size="sm" onClick={onNew}><ArrowLeftRight />New transfer</Button>
      </div>
      {!transfers.length ? <EmptyState icon={ArrowLeftRight} title="No transfers yet" hint="Move stock between store and online to see it here." /> : (
        <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
          <AnimatePresence initial={false}>
            {transfers.slice(0, limit).map((t) => {
              const v = vm.get(t.variantId)
              const p = v && pm.get(v.productId)
              const u = users.find((x) => x.id === t.userId)
              return (
                <motion.div key={t.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} transition={spring}
                  className="flex items-center gap-3 border-b px-4 py-3 last:border-b-0">
                  <ProductThumb product={p} className="size-9" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{p?.name ?? t.variantId}</div>
                    <div className="truncate text-xs text-muted-foreground">{v ? `${v.size} · ${v.color} · ` : ''}{fDateTime(t.date)}</div>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-medium">
                    <span className={cn('rounded-md px-1.5 py-0.5', t.from === 'store' ? 'bg-foreground text-background' : 'bg-muted')}>{t.from === 'store' ? 'Store' : 'Online'}</span>
                    <ArrowRight className="size-3.5 text-primary" />
                    <span className={cn('rounded-md px-1.5 py-0.5', t.from === 'online' ? 'bg-foreground text-background' : 'bg-muted')}>{t.from === 'store' ? 'Online' : 'Store'}</span>
                  </div>
                  <span className="tabular w-12 text-right text-sm font-semibold">{t.qty} pc</span>
                  {u && <span className="hidden sm:block"><Avatar user={u} /></span>}
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      )}
      {transfers.length > limit && <Button variant="outline" className="mx-auto" onClick={() => setLimit((l) => l + 25)}>Load more</Button>}
    </div>
  )
}
