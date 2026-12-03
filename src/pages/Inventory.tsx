import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, Boxes, Globe, IndianRupee, Plus, Skull, Store } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHeader, StatCard } from '@/components/common'
import { AddProductDialog } from '@/components/inventory/AddProductDialog'
import { ProductList } from '@/components/inventory/ProductList'
import { DeadStock, LowStock, Transfers } from '@/components/inventory/Panels'
import { StockDialog } from '@/components/inventory/StockDialog'
import { deadStock, isLow } from '@/lib/catalog'
import { inrShort, num } from '@/lib/format'
import { useStore } from '@/lib/store'

const TAB_OF: Record<string, string> = { low: 'low', dead: 'dead', transfers: 'transfers' }

export default function InventoryPage() {
  const products = useStore((s) => s.products)
  const variants = useStore((s) => s.variants)
  const sales = useStore((s) => s.sales)
  const deadDays = useStore((s) => s.settings.deadStockDays)
  const [params, setParams] = useSearchParams()
  const tab = TAB_OF[params.get('filter') ?? ''] ?? 'all'
  // The search lives in the URL (?q=), so the ⌘K menu's product links land on a filled search box.
  const q = params.get('q') ?? ''
  const setQ = (value: string) => setParams((p) => { if (value) p.set('q', value); else p.delete('q'); return p }, { replace: true })

  // `n` remounts the dialog on each open, so it starts from the variant and mode it was opened with.
  const [stock, setStock] = useState<{ open: boolean; id?: string; mode?: 'adjust' | 'transfer'; n: number }>({ open: false, n: 0 })
  const openStock = (mode: 'adjust' | 'transfer', id?: string) => setStock((s) => ({ open: true, id, mode, n: s.n + 1 }))
  const [adding, setAdding] = useState(false)

  const dead = useMemo(() => deadStock(products, variants, sales, deadDays), [products, variants, sales, deadDays])
  const stats = useMemo(() => {
    const cost = new Map(products.map((p) => [p.id, p.cost]))
    let store = 0, online = 0, value = 0, low = 0
    for (const v of variants) {
      store += v.stockOffline; online += v.stockOnline
      value += (v.stockOffline + v.stockOnline) * (cost.get(v.productId) ?? 0)
      if (isLow(v)) low++
    }
    return { store, online, value, low, dead: dead.reduce((t, r) => t + r.value, 0) }
  }, [products, variants, dead])

  const setTab = (t: string) => setParams((p) => {
    if (t === 'all') p.delete('filter'); else p.set('filter', t)
    return p
  }, { replace: true })

  return (
    <div>
      <PageHeader
        title="Inventory"
        description="One master stock for the MG Road store and the online store, kept as two separate pools."
        actions={<>
          <Button variant="outline" onClick={() => openStock('transfer')}>Transfer</Button>
          <Button onClick={() => setAdding(true)}><Plus />Add product</Button>
        </>}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard index={0} label="SKUs" value={products.length} icon={Boxes} hint={`${num(variants.length)} variants`} />
        <StatCard index={1} label="In store" value={stats.store} icon={Store} hint="units on shelf" />
        <StatCard index={2} label="Online" value={stats.online} icon={Globe} hint="units in the online pool" />
        <StatCard index={3} label="Stock value" value={stats.value} format={inrShort} icon={IndianRupee} hint="at cost" />
        <StatCard index={4} label="Low stock" value={stats.low} icon={AlertTriangle} hint="variants to reorder" />
        <StatCard index={5} accent label="Dead stock" value={stats.dead} format={inrShort} icon={Skull} hint={`${dead.length} products idle ${deadDays}d+`} />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList>
            <TabsTrigger value="all">All products</TabsTrigger>
            <TabsTrigger value="low">Low stock <span className="tabular text-primary">{stats.low}</span></TabsTrigger>
            <TabsTrigger value="dead">Dead stock <span className="tabular text-primary">{dead.length}</span></TabsTrigger>
            <TabsTrigger value="transfers">Transfers</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="all" className="pt-2">
          <ProductList products={products} variants={variants} q={q} setQ={setQ} onVariant={(id) => openStock('adjust', id)} />
        </TabsContent>
        <TabsContent value="low" className="pt-2"><LowStock variants={variants} products={products} /></TabsContent>
        <TabsContent value="dead" className="pt-2"><DeadStock rows={dead} days={deadDays} /></TabsContent>
        <TabsContent value="transfers" className="pt-2"><Transfers onNew={() => openStock('transfer')} /></TabsContent>
      </Tabs>

      <StockDialog key={stock.n} open={stock.open} variantId={stock.id} mode={stock.mode} onOpenChange={(open) => setStock((s) => ({ ...s, open }))} />
      <AddProductDialog open={adding} onOpenChange={setAdding} />
    </div>
  )
}
