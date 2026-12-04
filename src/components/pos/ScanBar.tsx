import { useMemo, useRef, useState, type RefObject } from 'react'
import { AnimatePresence, motion, useAnimate } from 'motion/react'
import { Camera, Keyboard, ScanLine, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { ProductThumb, spring } from '@/components/common'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { serverMode } from '@/lib/api'
import { inr } from '@/lib/format'
import { productMap, useStore } from '@/lib/store'
import { cn } from '@/lib/utils'
import { primeBeep } from './beep'
import { CameraScan } from './CameraScan'

export function ScanBar({ onAdd, inputRef }: { onAdd: (variantId: string) => void; inputRef: RefObject<HTMLInputElement | null> }) {
  const products = useStore((s) => s.products)
  const variants = useStore((s) => s.variants)
  const pmap = useMemo(() => productMap(products), [products])
  const [mode, setMode] = useState<'scan' | 'type'>('scan')
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [focused, setFocused] = useState(false)
  const [camera, setCamera] = useState(false)
  const [scope, animate] = useAnimate()
  const timer = useRef<number>(0)

  const matches = useMemo(() => {
    const q = value.trim().toLowerCase()
    if (mode !== 'type' || q.length < 2) return []
    return variants
      .filter((v) => v.barcode.startsWith(q) || v.id.toLowerCase().includes(q) || pmap.get(v.productId)!.name.toLowerCase().includes(q))
      .sort((a, b) => b.stockOffline - a.stockOffline)
      .slice(0, 8)
  }, [value, mode, variants, pmap])

  const fail = (msg: string) => {
    toast.error(msg)
    animate(scope.current, { x: [0, -10, 10, -7, 7, -3, 0] }, { duration: 0.42 })
    inputRef.current?.select()
  }

  // A camera read is always a barcode, whichever mode the text box is in. True when an item was added.
  const submit = (code = value, how = mode): boolean => {
    const c = code.trim()
    if (!c) return false
    const v = variants.find((x) => x.barcode === c) ?? (how === 'type' ? matches[0] : undefined)
    if (!v) { fail(how === 'scan' ? `No item with barcode ${c}` : `Nothing matches “${c}”`); return false }
    onAdd(v.id)
    setValue('')
    return true
  }

  // Demo helper: "types" a real barcode like a USB scanner would (fast keystrokes + Enter)
  const simulate = () => {
    const pool = variants.filter((v) => v.stockOffline > 0)
    const v = pool[Math.floor(Math.random() * pool.length)]
    if (!v) return
    setMode('scan'); setBusy(true); setValue('')
    inputRef.current?.focus()
    let i = 0
    window.clearInterval(timer.current)
    timer.current = window.setInterval(() => {
      i++
      setValue(v.barcode.slice(0, i))
      if (i >= v.barcode.length) {
        window.clearInterval(timer.current)
        setTimeout(() => { setBusy(false); setValue(''); onAdd(v.id) }, 120)
      }
    }, 28)
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup type="single" variant="outline" size="sm" spacing={0} value={mode}
          onValueChange={(m) => { if (m) { setMode(m as 'scan' | 'type'); setValue(''); inputRef.current?.focus() } }}>
          <ToggleGroupItem value="scan" className="gap-1.5 px-3"><ScanLine className="size-3.5" />Scan</ToggleGroupItem>
          <ToggleGroupItem value="type" className="gap-1.5 px-3"><Keyboard className="size-3.5" />Type</ToggleGroupItem>
        </ToggleGroup>
        <div className="ml-auto flex gap-1.5">
          {/* Demo only: it drops a random in-stock item into the cart, which a real till must never do by accident. */}
          {!serverMode && <Button size="sm" variant="outline" onClick={simulate} disabled={busy}><Sparkles className="text-primary" />Simulate scan</Button>}
          <Button size="icon-sm" variant="outline" aria-label="Scan with camera" onClick={() => { primeBeep(); setCamera(true) }}><Camera /></Button>
        </div>
      </div>
      <CameraScan open={camera} onOpenChange={setCamera} onCode={(code) => submit(code, 'scan')} />

      <div className="relative">
        <div ref={scope}
          className={cn('chrome-border flex h-14 items-center gap-3 rounded-xl border bg-card px-4 shadow-sm transition-shadow',
            focused && 'ring-3 ring-primary/25 border-primary/50')}>
          <span className="relative grid size-8 place-items-center">
            <ScanLine className={cn('size-6', mode === 'scan' ? 'text-primary' : 'text-muted-foreground')} />
            {mode === 'scan' && focused && (
              <motion.span className="absolute inset-x-0 h-0.5 rounded bg-primary/70" animate={{ top: ['15%', '85%', '15%'] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }} />
            )}
          </span>
          <input
            ref={inputRef}
            autoFocus={window.matchMedia("(pointer: fine)").matches} // ponytail: no auto-keyboard pop on phones
            value={value}
            readOnly={busy}
            inputMode={mode === 'scan' ? 'numeric' : 'text'}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 150)}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit() } if (e.key === 'Escape') setValue('') }}
            placeholder={mode === 'scan' ? 'Scan barcode… (scanner types + Enter)' : 'Barcode, SKU or product name'}
            className="tabular min-w-0 flex-1 bg-transparent text-lg font-medium tracking-wide outline-none placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-muted-foreground"
          />
          <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground sm:block">F2</kbd>
        </div>

        <AnimatePresence>
          {focused && matches.length > 0 && (
            <motion.ul initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={spring}
              className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-80 overflow-y-auto rounded-xl border bg-popover p-1 shadow-lg">
              {matches.map((v, i) => {
                const p = pmap.get(v.productId)!
                return (
                  <li key={v.id}>
                    <button
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { onAdd(v.id); setValue('') }}
                      disabled={v.stockOffline <= 0}
                      className={cn('flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted disabled:opacity-45', i === 0 && 'bg-muted/60')}>
                      <ProductThumb product={p} className="size-8" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{p.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{v.size} · {v.color} · {v.id}</span>
                      </span>
                      <span className="text-right text-xs">
                        <span className="tabular block font-medium">{inr(p.price)}</span>
                        <span className={cn('block', v.stockOffline ? 'text-muted-foreground' : 'text-primary')}>{v.stockOffline ? `${v.stockOffline} in store` : 'Out of stock'}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
