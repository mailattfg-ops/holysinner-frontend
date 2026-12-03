import { gstRateFor } from '@/lib/billing'

// margin on the GST-exclusive selling price
export function marginPct(price: number, cost: number) {
  const net = price / (1 + gstRateFor(price) / 100)
  return net ? ((net - cost) / net) * 100 : 0
}

// red low / amber near / normal
export function levelClass(qty: number, reorder: number) {
  if (qty <= reorder) return 'bg-primary/12 text-primary ring-primary/25'
  if (qty <= reorder * 2) return 'bg-amber-500/12 text-amber-700 ring-amber-500/25 dark:text-amber-400'
  return 'bg-muted/60 text-foreground ring-border'
}
