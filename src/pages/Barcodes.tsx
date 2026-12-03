import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { Printer, ScanBarcode, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { BarcodeSvg, PageHeader, ProductThumb, spring } from '@/components/common'
import { CATEGORIES } from '@/lib/catalog'
import { inr } from '@/lib/format'
import { productMap, useStore } from '@/lib/store'
import type { Product, Variant } from '@/lib/types'
import { cn } from '@/lib/utils'

const PRESETS = {
  roll38: { label: '38×25 mm · 2-up roll', w: 38, h: 25, cols: 2, gap: 2, sheet: undefined as number | undefined },
  roll50: { label: '50×25 mm · single roll', w: 50, h: 25, cols: 1, gap: 2, sheet: undefined },
  a4: { label: 'A4 sheet · 65-up', w: 38.1, h: 21.2, cols: 5, gap: 0, sheet: 210 },
}
type PresetKey = keyof typeof PRESETS
const PREVIEW_CAP = 130

export default function BarcodesPage() {
  const products = useStore((s) => s.products)
  const variants = useStore((s) => s.variants)
  const shopName = useStore((s) => s.settings.shopName)
  const [params] = useSearchParams()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [preset, setPreset] = useState<PresetKey>('roll38')
  const [copies, setCopies] = useState<Record<string, number>>(() => {
    const pid = params.get('product')
    return Object.fromEntries(variants.filter((v) => v.productId === pid).map((v) => [v.id, 1]))
  })

  const pm = useMemo(() => productMap(products), [products])
  const byProduct = useMemo(() => {
    const m = new Map<string, Variant[]>()
    for (const v of variants) m.set(v.productId, [...(m.get(v.productId) ?? []), v])
    return m
  }, [variants])
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return products.filter((p) => (cat === 'all' || p.category === cat) && (!t || `${p.name} ${p.brand}`.toLowerCase().includes(t)
      || (byProduct.get(p.id) ?? []).some((v) => v.id.toLowerCase().includes(t) || v.barcode.includes(t))))
  }, [products, byProduct, q, cat])

  const selected = useMemo(() => variants.filter((v) => copies[v.id]), [variants, copies])
  const labels = useMemo(() => selected.flatMap((v) => Array.from({ length: copies[v.id] }, (_, i) => ({ key: `${v.id}-${i}`, v, p: pm.get(v.productId)! }))), [selected, copies, pm])

  const toggle = (ids: string[], on: boolean) => setCopies((c) => {
    const next = { ...c }
    for (const id of ids) if (on) next[id] = next[id] || 1; else delete next[id]
    return next
  })

  const print = () => {
    if (!labels.length) return toast.error('Select at least one variant')
    window.print()
  }

  return (
    <div>
      <PageHeader title="Barcode labels" description="Print EAN-13 price tags for every size and colour."
        actions={<Button onClick={print} disabled={!labels.length}><Printer />Print {labels.length || ''} labels</Button>} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_18rem]">
        {/* picker */}
        <Card className="py-4">
          <CardContent className="grid gap-3 px-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search product or SKU" className="pl-8" />
              </div>
              <Select value={cat} onValueChange={setCat}>
                <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="-mx-1 grid max-h-[28rem] gap-1 overflow-y-auto px-1">
              {list.map((p) => {
                const vs = byProduct.get(p.id) ?? []
                const n = vs.filter((v) => copies[v.id]).length
                return (
                  <div key={p.id} className={cn('rounded-lg border p-2 transition-colors', n && 'border-primary/40 bg-primary/5')}>
                    <label className="flex cursor-pointer items-center gap-2.5">
                      <Checkbox checked={n === vs.length ? true : n ? 'indeterminate' : false} onCheckedChange={(c) => toggle(vs.map((v) => v.id), c === true)} />
                      <ProductThumb product={p} className="size-8" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{p.name}</span>
                        <span className="block text-xs text-muted-foreground">{n}/{vs.length} variants · {inr(p.price)}</span>
                      </span>
                    </label>
                    {n > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1 pl-7">
                        {vs.map((v) => (
                          <button key={v.id} type="button" onClick={() => toggle([v.id], !copies[v.id])}
                            className={cn('rounded-md border px-1.5 py-0.5 text-[11px]', copies[v.id] ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}>
                            {v.size} · {v.color}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>

        {/* settings + preview */}
        <div className="grid min-w-0 content-start gap-4">
          <Card className="py-4">
            <CardContent className="grid gap-3 px-4">
              <ToggleGroup type="single" variant="outline" size="sm" value={preset} onValueChange={(v) => v && setPreset(v as PresetKey)} className="flex-wrap">
                {(Object.keys(PRESETS) as PresetKey[]).map((k) => <ToggleGroupItem key={k} value={k}>{PRESETS[k].label}</ToggleGroupItem>)}
              </ToggleGroup>
              {selected.length > 0 && (
                <div className="grid max-h-48 gap-1 overflow-y-auto">
                  {selected.map((v) => (
                    <div key={v.id} className="flex items-center gap-2 text-xs">
                      <span className="min-w-0 flex-1 truncate">{pm.get(v.productId)?.name} · {v.size} · {v.color}</span>
                      <Input type="number" min={1} max={99} aria-label="Copies" className="h-7 w-16" value={copies[v.id]}
                        onChange={(e) => setCopies((c) => ({ ...c, [v.id]: Math.min(99, Math.max(1, Math.floor(Number(e.target.value) || 1))) }))} />
                      <Button size="icon-xs" variant="ghost" aria-label="Remove" onClick={() => toggle([v.id], false)}><Trash2 /></Button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="tabular">{selected.length} variants · {labels.length} labels</span>
                {selected.length > 0 && <>
                  <Button size="xs" variant="outline" onClick={() => setCopies((c) => Object.fromEntries(Object.keys(c).map((k) => [k, Math.max(1, variants.find((v) => v.id === k)!.stockOffline)])))}>Copies = store stock</Button>
                  <Button size="xs" variant="ghost" onClick={() => setCopies({})}>Clear</Button>
                </>}
              </div>
            </CardContent>
          </Card>

          <Card className="py-4">
            <CardHeader className="px-4"><CardTitle className="text-sm">Preview</CardTitle></CardHeader>
            <CardContent className="px-4">
              {!labels.length ? (
                <div className="grid place-items-center rounded-xl border border-dashed py-14 text-center text-sm text-muted-foreground">
                  <ScanBarcode className="mb-2 size-6" />Pick products on the left to see labels.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl bg-muted/60 p-3">
                  <motion.div key={preset} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={spring} className="mx-auto w-fit shadow-sm">
                    <Sheet labels={labels.slice(0, PREVIEW_CAP)} preset={preset} shopName={shopName} />
                  </motion.div>
                  {labels.length > PREVIEW_CAP && <p className="mt-2 text-center text-xs text-muted-foreground">+{labels.length - PREVIEW_CAP} more labels on print</p>}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <SidePanel variants={variants} pm={pm} />
      </div>

      {createPortal(
        <div id="print-root" className="hidden print:block">
          <Sheet labels={labels} preset={preset} shopName={shopName} />
        </div>,
        document.body,
      )}
    </div>
  )
}

function Sheet({ labels, preset, shopName }: { labels: { key: string; v: Variant; p: Product }[]; preset: PresetKey; shopName: string }) {
  const s = PRESETS[preset]
  return (
    <div className="grid bg-white text-black" style={{
      gridTemplateColumns: `repeat(${s.cols}, ${s.w}mm)`, gap: `${s.gap}mm`,
      width: s.sheet ? `${s.sheet}mm` : undefined, padding: s.sheet ? '10.7mm 9.75mm' : '1mm', justifyContent: 'center',
    }}>
      {labels.map(({ key, v, p }) => <Label key={key} v={v} p={p} w={s.w} h={s.h} shopName={shopName} />)}
    </div>
  )
}

function Label({ v, p, w, h, shopName }: { v: Variant; p: Product; w: number; h: number; shopName: string }) {
  const small = h < 23
  return (
    <div className="flex flex-col overflow-hidden rounded-[1mm] border border-black/15 bg-white leading-tight" style={{ width: `${w}mm`, height: `${h}mm`, padding: '1mm 1.5mm', fontSize: small ? '5.5pt' : '6pt' }}>
      <div className="flex items-baseline justify-between gap-1">
        <span className="font-black tracking-[0.15em] uppercase">{shopName}</span>
        <span className="truncate opacity-70">{v.size} · {v.color}</span>
      </div>
      <div className="truncate font-semibold">{p.name}</div>
      <BarcodeSvg value={v.barcode} height={30} width={1} fontSize={11} className="min-h-0 w-full flex-1" />
      <div className="flex items-baseline justify-between gap-1">
        <span className="font-bold whitespace-nowrap">MRP {inr(p.mrp)}</span>
        {p.price < p.mrp && <span className="font-semibold whitespace-nowrap">Our price {inr(p.price)}</span>}
      </div>
      <div className="flex justify-between gap-1 opacity-70" style={{ fontSize: '4.5pt' }}>
        <span>incl. of all taxes</span><span className="font-mono">{v.id}</span>
      </div>
    </div>
  )
}

function SidePanel({ variants, pm }: { variants: Variant[]; pm: Map<string, Product> }) {
  const [code, setCode] = useState('')
  // SKUs match whatever case is typed: accessory SKUs end in "Free", so upper-casing the input never found them.
  const typed = code.trim()
  const hit = typed ? variants.find((v) => v.barcode === typed || v.id.toLowerCase() === typed.toLowerCase()) : undefined
  const p = hit && pm.get(hit.productId)
  return (
    <div className="grid content-start gap-4">
      <Card className="py-4">
        <CardContent className="grid gap-2 px-4 text-sm">
          <p className="font-medium">How barcodes work here</p>
          <p className="text-muted-foreground">Every size × colour variant gets its own <b className="text-foreground">EAN-13</b> code. The <b className="text-foreground">890</b> prefix is India's GS1 country code; the last digit is a check digit so mis-scans are rejected.</p>
          <p className="text-muted-foreground">At the POS, one beep adds the exact variant to the bill and reduces store stock — no picking sizes by hand.</p>
        </CardContent>
      </Card>
      <Card className="py-4">
        <CardContent className="grid gap-3 px-4">
          <p className="text-sm font-medium">Lookup barcode</p>
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Scan or type EAN-13 / SKU" className="font-mono" />
          {code.trim() && (hit && p ? (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={spring} className="grid gap-2 rounded-xl border bg-muted/40 p-3">
              <div className="flex items-center gap-2.5">
                <ProductThumb product={p} className="size-9" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{p.name}</div>
                  <div className="text-xs text-muted-foreground">{hit.size} · {hit.color}</div>
                </div>
              </div>
              <div className="rounded-lg bg-white p-2"><BarcodeSvg value={hit.barcode} height={36} className="mx-auto h-auto max-w-full" /></div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                <Badge variant="secondary" className="tabular">Store {hit.stockOffline}</Badge>
                <Badge variant="secondary" className="tabular">Online {hit.stockOnline}</Badge>
                <Badge variant="outline" className="font-mono">{hit.id}</Badge>
              </div>
            </motion.div>
          ) : <p className="text-xs text-muted-foreground">No variant uses this code.</p>)}
          {!code && <button type="button" className="w-fit text-xs text-primary hover:underline" onClick={() => setCode(variants[0]?.barcode ?? '')}>Try a sample code</button>}
        </CardContent>
      </Card>
    </div>
  )
}
