import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Barcode, Plus, Search, Trash2, UserPlus, X } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ProductThumb, spring } from '@/components/common'
import { productMap, useStore } from '@/lib/store'
import { inr, num } from '@/lib/format'
import type { Channel } from '@/lib/types'
import { INDIAN_STATES, fromInput, selectCls, todayInput } from '@/components/trips/kit'
import { cn } from '@/lib/utils'

interface Line { key: number; variantId: string; qty: number; cost: number }
let lineKey = 0

export function PurchaseDialog({ open, onOpenChange, defaultTripId }: { open: boolean; onOpenChange: (o: boolean) => void; defaultTripId?: string }) {
  const navigate = useNavigate()
  const suppliers = useStore((s) => s.suppliers)
  const products = useStore((s) => s.products)
  const variants = useStore((s) => s.variants)
  const trips = useStore((s) => s.trips)
  const users = useStore((s) => s.users)
  const addPurchase = useStore((s) => s.addPurchase)
  const addSupplier = useStore((s) => s.addSupplier)
  const pMap = useMemo(() => productMap(products), [products])

  const [supplierId, setSupplierId] = useState('')
  const [billNo, setBillNo] = useState('')
  const [date, setDate] = useState(todayInput())
  const [channel, setChannel] = useState<Channel>('store')
  const [tripId, setTripId] = useState(defaultTripId ?? '')
  const [lines, setLines] = useState<Line[]>([])
  const [paid, setPaid] = useState('')
  const [q, setQ] = useState('')
  const [newSup, setNewSup] = useState<null | { name: string; city: string; state: string; phone: string; gstin: string }>(null)

  const activeTrips = trips.filter((t) => t.status !== 'planned')
  const results = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return []
    return variants.filter((v) => {
      const p = pMap.get(v.productId)
      return v.id.toLowerCase().includes(s) || v.barcode.includes(s) || p?.name.toLowerCase().includes(s) || p?.brand.toLowerCase().includes(s)
    }).slice(0, 6)
  }, [q, variants, pMap])

  const total = lines.reduce((t, l) => t + l.qty * l.cost, 0)
  const units = lines.reduce((t, l) => t + l.qty, 0)

  const reset = () => {
    setSupplierId(''); setBillNo(''); setDate(todayInput()); setChannel('store'); setTripId(defaultTripId ?? ''); setLines([]); setPaid(''); setQ(''); setNewSup(null)
  }

  const addLine = (variantId: string) => {
    const v = variants.find((x) => x.id === variantId)!
    setLines((ls) => ls.some((l) => l.variantId === variantId)
      ? ls.map((l) => (l.variantId === variantId ? { ...l, qty: l.qty + 1 } : l))
      : [...ls, { key: ++lineKey, variantId, qty: 6, cost: pMap.get(v.productId)?.cost ?? 0 }])
    setQ('')
  }
  const patch = (key: number, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)))

  const saveSupplier = async () => {
    if (!newSup?.name.trim() || !newSup.city.trim()) return toast.error('Supplier name and city are required')
    try {
      const s = await addSupplier({ ...newSup, name: newSup.name.trim(), city: newSup.city.trim(), gstin: newSup.gstin.toUpperCase() })
      setSupplierId(s.id); setNewSup(null)
      toast.success(`Supplier added: ${s.name}`)
    } catch (e) {
      toast.error('Supplier not added', { description: errorMessage(e) })
    }
  }

  const [saving, setSaving] = useState(false) // one bill per tap, even while the server answers
  const save = async () => {
    if (saving) return
    const items = lines.filter((l) => l.qty > 0).map(({ variantId, qty, cost }) => ({ variantId, qty, cost }))
    if (!supplierId) return toast.error('Pick a supplier')
    if (!billNo.trim()) return toast.error('Enter the supplier bill number')
    if (!items.length) return toast.error('Add at least one item')
    const paidNow = Math.min(Math.max(0, Number(paid) || 0), total)
    setSaving(true)
    try {
      const p = await addPurchase({ billNo: billNo.trim(), date: fromInput(date), supplierId, items, paid: paidNow, tripId: tripId || undefined, channel })
      toast.success(`Stock updated: +${num(units)} units`, {
        description: `${p.billNo} · ${inr(p.total)} into ${channel === 'store' ? 'Store' : 'Online'} stock`,
        action: { label: 'Print labels', onClick: () => navigate('/barcodes') },
      })
      reset(); onOpenChange(false)
    } catch (e) {
      toast.error('Purchase not saved', { description: errorMessage(e) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o) }}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New purchase entry</DialogTitle>
          <DialogDescription>Record a supplier bill — stock is added to the chosen channel instantly.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>Supplier</Label>
            <div className="flex gap-2">
              <select className={selectCls} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Select supplier…</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name} — {s.city}, {s.state}</option>)}
              </select>
              <Button type="button" variant="outline" onClick={() => setNewSup(newSup ? null : { name: '', city: '', state: 'Kerala', phone: '', gstin: '' })}>
                {newSup ? <X /> : <UserPlus />}<span className="hidden sm:inline">{newSup ? 'Cancel' : 'Add supplier'}</span>
              </Button>
            </div>
          </div>
          <AnimatePresence initial={false}>
            {newSup && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring}
                className="overflow-hidden sm:col-span-2">
                <div className="grid gap-2 rounded-xl border bg-muted/40 p-3 sm:grid-cols-2">
                  <Input placeholder="Supplier name" value={newSup.name} onChange={(e) => setNewSup({ ...newSup, name: e.target.value })} />
                  <Input placeholder="City" value={newSup.city} onChange={(e) => setNewSup({ ...newSup, city: e.target.value })} />
                  <select className={selectCls} value={newSup.state} onChange={(e) => setNewSup({ ...newSup, state: e.target.value })}>
                    {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                  <Input placeholder="Phone" inputMode="tel" value={newSup.phone} onChange={(e) => setNewSup({ ...newSup, phone: e.target.value })} />
                  <Input placeholder="GSTIN" className="uppercase" value={newSup.gstin} onChange={(e) => setNewSup({ ...newSup, gstin: e.target.value })} />
                  <Button type="button" onClick={saveSupplier}>Save supplier</Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <div className="grid gap-1.5">
            <Label>Supplier bill no.</Label>
            <Input placeholder="e.g. SUR/4821" value={billNo} onChange={(e) => setBillNo(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label>Bill date</Label>
            <Input type="date" value={date} max={todayInput()} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label>Receive into</Label>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-[3px]">
              {(['store', 'online'] as const).map((c) => (
                <button key={c} type="button" onClick={() => setChannel(c)}
                  className={cn('h-7 rounded-md text-sm font-medium transition', channel === c ? 'bg-background shadow-sm' : 'text-muted-foreground')}>
                  {c === 'store' ? 'Store' : 'Online'}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label>Buying trip (optional)</Label>
            <select className={selectCls} value={tripId} onChange={(e) => setTripId(e.target.value)}>
              <option value="">Not linked to a trip</option>
              {activeTrips.map((t) => <option key={t.id} value={t.id}>{t.city} · {users.find((u) => u.id === t.staffId)?.name.split(' ')[0]} · {t.status}</option>)}
            </select>
          </div>
        </div>

        <div className="grid gap-2">
          <Label>Items</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-8" placeholder="Search product, SKU or scan barcode…" value={q} onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) { e.preventDefault(); addLine(results[0].id) } }} />
            {results.length > 0 && (
              <div className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-xl border bg-popover shadow-lg">
                {results.map((v) => {
                  const p = pMap.get(v.productId)
                  return (
                    <button key={v.id} type="button" onClick={() => addLine(v.id)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted">
                      <ProductThumb product={p} className="size-8" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{p?.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{v.size} · {v.color} · {v.id}</span>
                      </span>
                      <span className="tabular text-xs text-muted-foreground">{inr(p?.cost ?? 0)}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="grid gap-2">
            <AnimatePresence initial={false}>
              {lines.map((l) => {
                const v = variants.find((x) => x.id === l.variantId)!
                const p = pMap.get(v.productId)
                return (
                  <motion.div key={l.key} layout initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 24 }} transition={spring}
                    className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2.5">
                    <ProductThumb product={p} className="size-9" />
                    <div className="min-w-0 flex-1 basis-40">
                      <div className="truncate text-sm font-medium">{p?.name}</div>
                      <div className="truncate text-xs text-muted-foreground">{v.size} · {v.color}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Input aria-label="Quantity" type="number" min={1} className="tabular h-8 w-16" value={l.qty} onChange={(e) => patch(l.key, { qty: Math.max(0, Number(e.target.value)) })} />
                      <span className="text-xs text-muted-foreground">×</span>
                      <Input aria-label="Unit cost" type="number" min={0} className="tabular h-8 w-20" value={l.cost} onChange={(e) => patch(l.key, { cost: Math.max(0, Number(e.target.value)) })} />
                      <span className="tabular w-20 text-right text-sm font-medium">{inr(l.qty * l.cost)}</span>
                      <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove line" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                        <Trash2 />
                      </Button>
                    </div>
                  </motion.div>
                )
              })}
            </AnimatePresence>
            {!lines.length && (
              <div className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
                <Plus className="mx-auto mb-1 size-4" />Search above to add items from the bill.
              </div>
            )}
          </div>
        </div>

        <div className="grid gap-3 rounded-xl bg-muted/50 p-3 sm:grid-cols-3 sm:items-end">
          <div>
            <div className="text-xs text-muted-foreground">Units</div>
            <div className="tabular text-lg font-semibold">{num(units)}</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Bill total</div>
            <div className="tabular text-lg font-semibold">{inr(total)}</div>
          </div>
          <div className="grid gap-1.5">
            <Label className="text-xs text-muted-foreground">Amount paid now</Label>
            <div className="flex gap-1.5">
              <Input type="number" min={0} className="tabular" placeholder="0" value={paid} onChange={(e) => setPaid(e.target.value)} />
              <Button type="button" variant="outline" onClick={() => setPaid(String(total))}>Full</Button>
            </div>
          </div>
        </div>

        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Barcode className="size-4 shrink-0" />After saving, print barcode labels for the new stock from the Barcodes page.
        </p>

        <DialogFooter>
          <Button variant="outline" onClick={() => navigate('/barcodes')}><Barcode />Barcode labels</Button>
          <Button onClick={save} disabled={saving}>Save & update stock</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
