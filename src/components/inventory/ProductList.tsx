import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, PackageSearch, Search, SlidersHorizontal } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { EmptyState, ProductThumb, spring } from '@/components/common'
import { inr } from '@/lib/format'
import type { Product, Variant } from '@/lib/types'
import { cn } from '@/lib/utils'
import { levelClass, marginPct } from './lib'
import { CATEGORIES, isLow, totalQty } from '@/lib/catalog'

export type View = 'combined' | 'store' | 'online'
const PAGE = 30

export function ProductList({ products, variants, q, setQ, onVariant }: {
  products: Product[]; variants: Variant[]; q: string; setQ: (q: string) => void; onVariant: (id: string) => void
}) {
  const [cat, setCat] = useState('all')
  const [view, setView] = useState<View>('combined')
  const [open, setOpen] = useState<string | null>(null)
  const [limit, setLimit] = useState(PAGE)

  const byProduct = useMemo(() => {
    const m = new Map<string, Variant[]>()
    for (const v of variants) m.set(v.productId, [...(m.get(v.productId) ?? []), v])
    return m
  }, [variants])

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    return products.filter((p) => {
      if (cat !== 'all' && p.category !== cat) return false
      if (!t) return true
      if (`${p.name} ${p.brand} ${p.id}`.toLowerCase().includes(t)) return true
      return (byProduct.get(p.id) ?? []).some((v) => v.id.toLowerCase().includes(t) || v.barcode.includes(t))
    })
  }, [products, byProduct, q, cat])

  const qtyOf = (v: Variant) => (view === 'store' ? v.stockOffline : view === 'online' ? v.stockOnline : totalQty(v))

  return (
    <div className="grid gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, brand, SKU or barcode" className="pl-8" />
        </div>
        <div className="flex gap-2">
          <Select value={cat} onValueChange={setCat}>
            <SelectTrigger className="flex-1 sm:w-40"><SlidersHorizontal /><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
          <ToggleGroup type="single" variant="outline" size="sm" value={view} onValueChange={(v) => v && setView(v as View)} spacing={0}>
            <ToggleGroupItem value="combined">Combined</ToggleGroupItem>
            <ToggleGroupItem value="store">Store</ToggleGroupItem>
            <ToggleGroupItem value="online">Online</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="hidden grid-cols-[minmax(0,2.4fr)_1fr_0.8fr_0.8fr_0.7fr_0.6fr_0.6fr_0.6fr_0.9fr_24px] gap-3 border-b bg-muted/40 px-4 py-2.5 text-xs font-medium text-muted-foreground lg:grid">
          <span>Product</span><span>Category</span><span className="text-right">Price</span><span className="text-right">Cost</span>
          <span className="text-right">Margin</span><span className="text-right">Store</span><span className="text-right">Online</span>
          <span className="text-right">Total</span><span>Status</span><span />
        </div>

        {rows.length === 0 && <EmptyState icon={PackageSearch} title="No products found" hint="Try a different search or category." />}

        {rows.slice(0, limit).map((p) => {
          const vs = byProduct.get(p.id) ?? []
          const store = vs.reduce((t, v) => t + v.stockOffline, 0)
          const online = vs.reduce((t, v) => t + v.stockOnline, 0)
          const low = vs.filter(isLow).length
          const expanded = open === p.id
          const status = store + online === 0 ? <Badge variant="destructive">Out of stock</Badge>
            : low ? <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400">{low} low</Badge>
            : <Badge variant="secondary">In stock</Badge>
          return (
            <div key={p.id} className="border-b last:border-b-0">
              <button type="button" onClick={() => setOpen(expanded ? null : p.id)} aria-expanded={expanded}
                className="grid w-full grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 lg:grid-cols-[minmax(0,2.4fr)_1fr_0.8fr_0.8fr_0.7fr_0.6fr_0.6fr_0.6fr_0.9fr_24px]">
                <div className="flex min-w-0 items-center gap-3">
                  <ProductThumb product={p} />
                  <div className="min-w-0">
                    <div className="truncate font-medium">{p.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{p.brand} · {vs.length} variants<span className="lg:hidden"> · {p.category}</span></div>
                  </div>
                </div>
                {/* mobile summary */}
                <div className="flex items-center gap-2 lg:hidden">
                  <div className="tabular text-right text-xs">
                    <div className="font-semibold text-foreground">{inr(p.price)}</div>
                    <div className="text-muted-foreground">S {store} · O {online}</div>
                  </div>
                  <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', expanded && 'rotate-180')} />
                </div>
                <div className="col-span-2 flex flex-wrap items-center gap-2 lg:hidden">
                  {status}
                  <span className="text-xs text-muted-foreground tabular">Margin {marginPct(p.price, p.cost).toFixed(0)}%</span>
                </div>
                {/* desktop columns */}
                <span className="hidden text-sm text-muted-foreground lg:block">{p.category}</span>
                <span className="tabular hidden text-right text-sm lg:block">{inr(p.price)}</span>
                <span className="tabular hidden text-right text-sm text-muted-foreground lg:block">{inr(p.cost)}</span>
                <span className="tabular hidden text-right text-sm lg:block">{marginPct(p.price, p.cost).toFixed(0)}%</span>
                <span className={cn('tabular hidden text-right text-sm lg:block', view === 'online' && 'opacity-40')}>{store}</span>
                <span className={cn('tabular hidden text-right text-sm lg:block', view === 'store' && 'opacity-40')}>{online}</span>
                <span className="tabular hidden text-right text-sm font-semibold lg:block">{store + online}</span>
                <span className="hidden lg:block">{status}</span>
                <ChevronDown className={cn('hidden size-4 text-muted-foreground transition-transform lg:block', expanded && 'rotate-180')} />
              </button>

              <AnimatePresence initial={false}>
                {expanded && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring} className="overflow-hidden">
                    <Matrix variants={vs} view={view} qtyOf={qtyOf} onVariant={onVariant} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
      {rows.length > limit && (
        <Button variant="outline" className="mx-auto" onClick={() => setLimit((l) => l + PAGE)}>Load more ({rows.length - limit} left)</Button>
      )}
    </div>
  )
}

function Matrix({ variants, view, qtyOf, onVariant }: { variants: Variant[]; view: View; qtyOf: (v: Variant) => number; onVariant: (id: string) => void }) {
  const sizes = [...new Set(variants.map((v) => v.size))]
  const colors = [...new Set(variants.map((v) => v.color))]
  return (
    <div className="bg-muted/25 px-4 pt-1 pb-4">
      <div className="overflow-x-auto">
        <table className="w-full min-w-max border-separate border-spacing-1.5 text-xs">
          <thead>
            <tr>
              <th className="text-left font-medium text-muted-foreground">Colour \ Size</th>
              {sizes.map((s) => <th key={s} className="font-medium text-muted-foreground">{s}</th>)}
            </tr>
          </thead>
          <tbody>
            {colors.map((c) => (
              <tr key={c}>
                <td className="pr-2 font-medium whitespace-nowrap">{c}</td>
                {sizes.map((s) => {
                  const v = variants.find((x) => x.color === c && x.size === s)
                  if (!v) return <td key={s} />
                  return (
                    <td key={s}>
                      <button type="button" onClick={() => onVariant(v.id)} title={`${v.id} · adjust stock`}
                        className={cn('tabular w-full min-w-16 rounded-lg px-2 py-1.5 ring-1 transition-transform hover:scale-[1.04] active:scale-95', levelClass(qtyOf(v), view === 'combined' ? v.reorderLevel : Math.ceil(v.reorderLevel / 2)))}>
                        {view === 'combined'
                          ? <><span className="block text-sm font-semibold">{totalQty(v)}</span><span className="block text-[10px] opacity-75">S {v.stockOffline} · O {v.stockOnline}</span></>
                          : <span className="block text-sm font-semibold">{qtyOf(v)}</span>}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-primary/60" />At / below reorder level</span>
        <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-amber-500/60" />Running low</span>
        <span>Tap a cell to adjust or transfer</span>
      </div>
    </div>
  )
}
