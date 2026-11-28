import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Minus, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ProductThumb } from '@/components/common'
import { useStore } from '@/lib/store'
import { useSaving } from '@/lib/useSaving'
import type { Channel } from '@/lib/types'

const REASONS = ['Damaged', 'Recount', 'Gift', 'New stock'] as const

export function StockDialog({ open, onOpenChange, variantId, mode = 'adjust' }: {
  open: boolean; onOpenChange: (o: boolean) => void; variantId?: string; mode?: 'adjust' | 'transfer'
}) {
  const variants = useStore((s) => s.variants)
  const products = useStore((s) => s.products)
  const [sku, setSku] = useState('')
  const [tab, setTab] = useState(mode)
  const [channel, setChannel] = useState<Channel>('store')
  const [sign, setSign] = useState<'+' | '-'>('-')
  const [qty, setQty] = useState('1')
  const [saving, guard] = useSaving()
  const [reason, setReason] = useState<string>('Damaged')
  const [from, setFrom] = useState<Channel>('store')

  useEffect(() => {
    if (!open) return
    setSku(variantId ?? ''); setTab(mode); setQty('1'); setSign('-'); setReason('Damaged')
  }, [open, variantId, mode])

  // Case-insensitive: accessory SKUs end in mixed-case "Free", so uppercasing the input never matched them.
  const v = useMemo(() => variants.find((x) => x.id.toUpperCase() === sku.trim().toUpperCase() || x.barcode === sku.trim()), [variants, sku])
  const p = v && products.find((x) => x.id === v.productId)
  const n = Math.max(0, Math.floor(Number(qty) || 0))

  const adjust = async () => {
    if (!v || !n) return
    try {
      const fresh = await useStore.getState().adjustStock(v.id, channel, sign === '+' ? n : -n, reason)
      const now = channel === 'store' ? fresh.stockOffline : fresh.stockOnline
      toast.success(`${channel === 'store' ? 'Store' : 'Online'} stock ${sign === '+' ? 'increased' : 'reduced'} by ${n}`, { description: `${p?.name} · ${v.size} / ${v.color} · now ${now}` })
      onOpenChange(false)
    } catch (e) {
      toast.error('Stock not changed', { description: errorMessage(e) })
    }
  }

  const avail = v ? (from === 'store' ? v.stockOffline : v.stockOnline) : 0
  const transfer = async () => {
    if (!v || !n || n > avail) return
    try {
      await useStore.getState().transferStock(v.id, n, from)
      toast.success(`Moved ${n} pcs ${from === 'store' ? 'Store → Online' : 'Online → Store'}`, { description: `${p?.name} · ${v.size} / ${v.color}` })
      onOpenChange(false)
    } catch (e) {
      toast.error('Stock not moved', { description: errorMessage(e) })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Stock control</DialogTitle>
          <DialogDescription>Adjust a channel's count or move units between store and Shopify.</DialogDescription>
        </DialogHeader>

        {!variantId && (
          <div className="grid gap-1.5">
            <Label htmlFor="sku">SKU or barcode</Label>
            <Input id="sku" list="sku-list" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="e.g. TS-007-BLA-M" />
            <datalist id="sku-list">{variants.slice(0, 400).map((x) => <option key={x.id} value={x.id} />)}</datalist>
          </div>
        )}

        {v && p ? (
          <div className="flex items-center gap-3 rounded-xl border bg-muted/40 p-3">
            <ProductThumb product={p} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{p.name}</div>
              <div className="text-xs text-muted-foreground">{v.size} · {v.color} · <span className="font-mono">{v.id}</span></div>
            </div>
            <div className="tabular text-right text-xs">
              <div>Store <b>{v.stockOffline}</b></div>
              <div>Online <b>{v.stockOnline}</b></div>
            </div>
          </div>
        ) : sku && <p className="text-xs text-muted-foreground">No variant matches “{sku}”.</p>}

        <Tabs value={tab} onValueChange={(t) => setTab(t as typeof tab)}>
          <TabsList className="w-full">
            <TabsTrigger value="adjust">Adjust</TabsTrigger>
            <TabsTrigger value="transfer">Transfer between channels</TabsTrigger>
          </TabsList>

          <TabsContent value="adjust" className="grid gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <ToggleGroup type="single" variant="outline" size="sm" value={channel} onValueChange={(x) => x && setChannel(x as Channel)}>
                <ToggleGroupItem value="store">Store</ToggleGroupItem>
                <ToggleGroupItem value="online">Online</ToggleGroupItem>
              </ToggleGroup>
              <ToggleGroup type="single" variant="outline" size="sm" value={sign} onValueChange={(x) => x && setSign(x as '+' | '-')}>
                <ToggleGroupItem value="+" aria-label="Add"><Plus /></ToggleGroupItem>
                <ToggleGroupItem value="-" aria-label="Remove"><Minus /></ToggleGroupItem>
              </ToggleGroup>
              <Input type="number" min={1} inputMode="numeric" className="w-20" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Quantity" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {REASONS.map((r) => (
                <button key={r} type="button" onClick={() => setReason(r)}
                  className={`rounded-full border px-3 py-1 text-xs transition-colors ${reason === r ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted'}`}>
                  {r}
                </button>
              ))}
            </div>
            <DialogFooter><Button onClick={() => guard(adjust)} disabled={!v || !n || saving}>Save adjustment</Button></DialogFooter>
          </TabsContent>

          <TabsContent value="transfer" className="grid gap-3 pt-2">
            <ToggleGroup type="single" variant="outline" size="sm" value={from} onValueChange={(x) => x && setFrom(x as Channel)}>
              <ToggleGroupItem value="store">Store <ArrowRight /> Online</ToggleGroupItem>
              <ToggleGroupItem value="online">Online <ArrowRight /> Store</ToggleGroupItem>
            </ToggleGroup>
            <div className="flex items-center gap-2">
              <Input type="number" min={1} max={avail} inputMode="numeric" className="w-24" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Quantity" />
              <span className="text-xs text-muted-foreground">of {avail} available in {from}</span>
            </div>
            {n > avail && <p className="text-xs text-primary">Not enough stock in {from}.</p>}
            <DialogFooter><Button onClick={() => guard(transfer)} disabled={!v || !n || n > avail || saving}>Move stock</Button></DialogFooter>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
