import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { Search } from 'lucide-react'
import { EmptyState, ProductThumb, spring } from '@/components/common'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { inr } from '@/lib/format'
import { useStore } from '@/lib/store'
import type { Product, Variant } from '@/lib/types'
import { cn } from '@/lib/utils'

const PAGE = 24

export function ProductFinder({ onAdd }: { onAdd: (variantId: string) => void }) {
  const products = useStore((s) => s.products)
  const variants = useStore((s) => s.variants)
  const [cat, setCat] = useState('All')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [picking, setPicking] = useState<Product | null>(null)

  const byProduct = useMemo(() => {
    const m = new Map<string, Variant[]>()
    for (const v of variants) m.set(v.productId, [...(m.get(v.productId) ?? []), v])
    return m
  }, [variants])
  const cats = useMemo(() => ['All', ...new Set(products.map((p) => p.category))], [products])
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return products.filter((p) => (cat === 'All' || p.category === cat) && (!s || `${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(s)))
  }, [products, cat, q])

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative sm:w-64">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE) }} placeholder="Search products" className="pl-8" />
        </div>
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none]">
          {cats.map((c) => (
            <button key={c} onClick={() => { setCat(c); setLimit(PAGE) }}
              className={cn('relative shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                cat === c ? 'border-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:text-foreground')}>
              {cat === c && <motion.span layoutId="pos-cat" transition={spring} className="absolute inset-0 rounded-full bg-primary" />}
              <span className="relative">{c}</span>
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? <EmptyState icon={Search} title="No products found" hint="Try another name or category." /> : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          {list.slice(0, limit).map((p, i) => {
            const vs = byProduct.get(p.id) ?? []
            const stock = vs.reduce((t, v) => t + v.stockOffline, 0)
            return (
              <motion.button key={p.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: Math.min(i, 12) * 0.02 }}
                whileTap={{ scale: 0.97 }} onClick={() => setPicking(p)}
                className="group flex flex-col gap-2 rounded-xl border bg-card p-2.5 text-left shadow-xs transition hover:border-primary/40 hover:shadow-md">
                <ProductThumb product={p} className="aspect-[4/3] h-auto w-full rounded-lg [&_svg]:size-8" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{p.name}</div>
                  <div className="truncate text-xs text-muted-foreground">{p.brand}</div>
                </div>
                <div className="mt-auto flex items-center justify-between text-xs">
                  <span className="tabular font-semibold">{inr(p.price)}</span>
                  <span className={cn(stock ? 'text-muted-foreground' : 'font-medium text-primary')}>{stock ? `${stock} pcs` : 'Sold out'}</span>
                </div>
              </motion.button>
            )
          })}
        </div>
      )}
      {list.length > limit && (
        <button onClick={() => setLimit((l) => l + PAGE)} className="w-full rounded-lg border border-dashed py-2 text-sm text-muted-foreground hover:text-foreground">
          Show more ({list.length - limit})
        </button>
      )}

      <VariantPicker product={picking} variants={picking ? byProduct.get(picking.id) ?? [] : []} onClose={() => setPicking(null)}
        onPick={(id) => { onAdd(id); setPicking(null) }} />
    </div>
  )
}

function VariantPicker({ product, variants, onClose, onPick }: { product: Product | null; variants: Variant[]; onClose: () => void; onPick: (id: string) => void }) {
  const sizes = [...new Set(variants.map((v) => v.size))]
  const colors = [...new Set(variants.map((v) => v.color))]
  const at = (c: string, s: string) => variants.find((v) => v.color === c && v.size === s)
  return (
    <Dialog open={!!product} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {product && (
          <>
            <DialogHeader>
              <div className="flex items-center gap-3">
                <ProductThumb product={product} className="size-12" />
                <div>
                  <DialogTitle>{product.name}</DialogTitle>
                  <DialogDescription>{product.brand} · {inr(product.price)} <span className="line-through opacity-60">{product.mrp > product.price ? inr(product.mrp) : ''}</span></DialogDescription>
                </div>
              </div>
            </DialogHeader>
            <p className="text-xs text-muted-foreground">Pick size × colour. Numbers show pieces in store.</p>
            <div className="overflow-x-auto">
              <table className="w-full border-separate border-spacing-1 text-sm">
                <thead>
                  <tr><th />{sizes.map((s) => <th key={s} className="px-1 text-xs font-medium text-muted-foreground">{s}</th>)}</tr>
                </thead>
                <tbody>
                  {colors.map((c) => (
                    <tr key={c}>
                      <td className="pr-2 text-xs font-medium whitespace-nowrap">{c}</td>
                      {sizes.map((s) => {
                        const v = at(c, s)
                        const ok = !!v && v.stockOffline > 0
                        return (
                          <td key={s}>
                            <button disabled={!ok} onClick={() => v && onPick(v.id)}
                              className={cn('tabular h-10 w-full min-w-11 rounded-lg border text-sm font-medium transition',
                                ok ? 'bg-card hover:border-primary hover:bg-primary hover:text-primary-foreground' : 'cursor-not-allowed border-dashed text-muted-foreground/50')}>
                              {v ? v.stockOffline : '–'}
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
