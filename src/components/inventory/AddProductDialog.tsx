import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { gstRateFor } from '@/lib/billing'
import { inr } from '@/lib/format'
import { useStore } from '@/lib/store'
import type { Category, Product } from '@/lib/types'
import { useSaving } from '@/lib/useSaving'
import { marginPct } from './lib'
import { CATEGORIES, HSN, SIZE_PRESET } from '@/lib/catalog'

const blank = () => ({
  name: '', brand: 'Holysinner', category: 'T-Shirts' as Category, gender: 'Unisex' as Product['gender'],
  cost: '', price: '', mrp: '', supplierId: 'sup1', stock: '5',
  sizes: SIZE_PRESET['T-Shirts'], colors: [] as string[], colorDraft: '',
})

export function AddProductDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const suppliers = useStore((s) => s.suppliers)
  const navigate = useNavigate()
  const [f, setF] = useState(blank)
  const set = (patch: Partial<ReturnType<typeof blank>>) => setF((x) => ({ ...x, ...patch }))

  const cost = Number(f.cost) || 0, price = Number(f.price) || 0, mrp = Number(f.mrp) || price
  const colors = f.colorDraft.trim() ? [...f.colors, f.colorDraft.trim()] : f.colors
  const valid = f.name.trim() && f.brand.trim() && cost > 0 && price > 0 && f.sizes.length && colors.length

  const addColor = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === ',') && f.colorDraft.trim()) {
      e.preventDefault()
      if (!f.colors.includes(f.colorDraft.trim())) set({ colors: [...f.colors, f.colorDraft.trim()] })
      set({ colorDraft: '' })
    } else if (e.key === 'Backspace' && !f.colorDraft) set({ colors: f.colors.slice(0, -1) })
  }

  const [saving, guard] = useSaving() // one product per tap, even while the server answers
  const save = () => guard(async () => {
    if (!valid) return
    const stock = Math.max(0, Math.floor(Number(f.stock) || 0))
    try {
      const p = await useStore.getState().addProduct(
        { name: f.name.trim(), brand: f.brand.trim(), category: f.category, gender: f.gender, cost, price, mrp: Math.max(mrp, price), supplierId: f.supplierId, hsn: HSN[f.category] },
        f.sizes, [...new Set(colors)], stock,
      )
      toast.success(`${p.name} added`, {
        description: `${f.sizes.length * new Set(colors).size} variants · ${stock} pcs each in store`,
        action: { label: 'Print barcodes', onClick: () => navigate(`/barcodes?product=${p.id}`) },
      })
      setF(blank())
      onOpenChange(false)
    } catch (e) {
      toast.error('Product not added', { description: errorMessage(e) })
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Add product</DialogTitle>
          <DialogDescription>Creates one SKU + EAN-13 barcode per size × colour.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Product name" className="sm:col-span-2">
            <Input value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Kasavu Border Kurta" />
          </Field>
          <Field label="Brand"><Input value={f.brand} onChange={(e) => set({ brand: e.target.value })} /></Field>
          <Field label="Category">
            <Select value={f.category} onValueChange={(c) => set({ category: c as Category, sizes: SIZE_PRESET[c as Category] })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Gender">
            <Select value={f.gender} onValueChange={(g) => set({ gender: g as Product['gender'] })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{['Men', 'Women', 'Unisex'].map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Supplier">
            <Select value={f.supplierId} onValueChange={(s) => set({ supplierId: s })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{suppliers.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Cost price (₹)"><Input type="number" inputMode="decimal" value={f.cost} onChange={(e) => set({ cost: e.target.value })} /></Field>
          <Field label="Selling price (₹, incl. GST)"><Input type="number" inputMode="decimal" value={f.price} onChange={(e) => set({ price: e.target.value })} /></Field>
          <Field label="MRP (₹)"><Input type="number" inputMode="decimal" value={f.mrp} placeholder={f.price} onChange={(e) => set({ mrp: e.target.value })} /></Field>
          <div className="flex flex-wrap items-end gap-2 pb-1 text-xs">
            {price > 0 && <Badge variant={gstRateFor(price) === 5 ? 'secondary' : 'default'}>GST {gstRateFor(price)}% {gstRateFor(price) === 5 ? '(≤ ₹2,500)' : '(> ₹2,500)'}</Badge>}
            {price > 0 && cost > 0 && <Badge variant="outline" className="tabular">Margin {marginPct(price, cost).toFixed(1)}% · {inr(price / (1 + gstRateFor(price) / 100) - cost)}/pc</Badge>}
          </div>
        </div>

        <Field label="Sizes">
          <div className="flex flex-wrap gap-1.5">
            {SIZE_PRESET[f.category].map((s) => {
              const on = f.sizes.includes(s)
              return (
                <button key={s} type="button" onClick={() => set({ sizes: on ? f.sizes.filter((x) => x !== s) : SIZE_PRESET[f.category].filter((x) => x === s || f.sizes.includes(x)) })}
                  className={`min-w-11 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${on ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>
                  {s}
                </button>
              )
            })}
          </div>
        </Field>

        <Field label="Colours (press Enter to add)">
          <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border px-2 py-1.5 focus-within:ring-3 focus-within:ring-ring/50">
            {f.colors.map((c) => (
              <Badge key={c} variant="secondary" className="gap-1">
                {c}
                <button type="button" aria-label={`Remove ${c}`} onClick={() => set({ colors: f.colors.filter((x) => x !== c) })}><X className="size-3" /></button>
              </Badge>
            ))}
            <input className="min-w-24 flex-1 bg-transparent text-sm outline-none" value={f.colorDraft} placeholder={f.colors.length ? '' : 'Black, Navy, Off-White…'}
              onChange={(e) => set({ colorDraft: e.target.value })} onKeyDown={addColor} />
          </div>
        </Field>

        <div className="flex items-end gap-3">
          <Field label="Opening stock per variant (store)">
            <Input type="number" min={0} inputMode="numeric" className="w-28" value={f.stock} onChange={(e) => set({ stock: e.target.value })} />
          </Field>
          <p className="pb-2 text-xs text-muted-foreground tabular">
            = {f.sizes.length * colors.length} variants × {Number(f.stock) || 0} = {f.sizes.length * colors.length * (Number(f.stock) || 0)} pcs
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={!valid || saving}>Add product</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={`grid gap-1.5 ${className ?? ''}`}>
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  )
}
