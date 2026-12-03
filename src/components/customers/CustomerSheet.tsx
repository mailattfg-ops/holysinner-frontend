import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { Cake, Copy, Globe, MessageCircle, Pencil, Store } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { stagger } from '@/components/common'
import { useIsDesktop } from '@/components/trips/kit'
import { errorMessage } from '@/lib/api'
import { productMap, useStore } from '@/lib/store'
import { saleNet } from '@/lib/money'
import { fDate, fDateTime, inr, initials, num } from '@/lib/format'
import type { Customer } from '@/lib/types'
import { cn } from '@/lib/utils'
import { BDAY_RE, cleanPhone, PHONE_RE } from '@/lib/format'
import { DAY } from '@/lib/catalog'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const fBday = (b: string) => `${Number(b.slice(3))} ${MONTHS[Number(b.slice(0, 2)) - 1]}`
function bdaySoon(b?: string) {
  if (!b) return false
  const now = new Date()
  const d = new Date(now.getFullYear(), Number(b.slice(0, 2)) - 1, Number(b.slice(3)))
  if (d.getTime() < now.getTime() - DAY) d.setFullYear(d.getFullYear() + 1)
  return d.getTime() - now.getTime() < 30 * DAY
}

export function CustomerSheet({ customerId, onClose }: { customerId: string | null; onClose: () => void }) {
  const desktop = useIsDesktop()
  const customer = useStore((s) => s.customers.find((c) => c.id === customerId))
  return (
    <Sheet open={!!customer} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={desktop ? 'right' : 'bottom'} className={cn('gap-0 overflow-y-auto', desktop ? 'w-full sm:max-w-md' : 'max-h-[90dvh] rounded-t-2xl')}>
        {customer && <Profile key={customer.id} c={customer} />}
      </SheetContent>
    </Sheet>
  )
}

function Profile({ c }: { c: Customer }) {
  const allSales = useStore((s) => s.sales)
  const products = useStore((s) => s.products)
  const offers = useStore((s) => s.offers)
  const shopName = useStore((s) => s.settings.shopName)
  const updateCustomer = useStore((s) => s.updateCustomer)
  const [editing, setEditing] = useState(false)
  const [f, setF] = useState({ name: c.name, phone: c.phone, email: c.email ?? '', city: c.city, birthday: c.birthday ?? '', notes: c.notes ?? '' })

  const sales = useMemo(() => allSales.filter((s) => s.customerId === c.id).sort((a, b) => b.date.localeCompare(a.date)), [allSales, c.id])
  const spend = sales.reduce((t, s) => t + saleNet(s).revenue, 0)
  const favs = useMemo(() => {
    const pm = productMap(products)
    const m = new Map<string, number>()
    for (const s of sales) for (const i of s.items) {
      const cat = pm.get(i.productId)?.category ?? 'Other'
      m.set(cat, (m.get(cat) ?? 0) + i.price * (i.qty - (i.returnedQty ?? 0)))
    }
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 3)
  }, [sales, products])
  const favTotal = favs.reduce((t, [, v]) => t + v, 0) || 1

  const offer = offers.find((o) => o.active && o.code !== 'WELCOME10') ?? offers.find((o) => o.active)
  const birthday = bdaySoon(c.birthday)
  const first = c.name.split(' ')[0]
  const msg = birthday
    ? `Hi ${first}! 🎂 Happy birthday in advance from ${shopName}. Here's a little gift: use code ${offer?.code ?? 'HOLY15'} on your next visit. See you at the store!`
    : `Hi ${first}! New arrivals just landed at ${shopName} — fresh shirts, denims and sneakers. Use code ${offer?.code ?? 'HOLY15'} for a special discount. Drop in soon!`

  const save = async () => {
    const phone = cleanPhone(f.phone)
    if (!f.name.trim()) return toast.error('Name is required')
    if (!PHONE_RE.test(phone)) return toast.error('Enter a valid 10-digit mobile number')
    const dup = useStore.getState().customers.find((x) => x.phone === phone && x.id !== c.id)
    if (dup) return toast.error(`${phone} already belongs to ${dup.name}`)
    if (f.birthday && !BDAY_RE.test(f.birthday)) return toast.error('Birthday should be MM-DD, e.g. 08-21')
    try {
      await updateCustomer(c.id, { name: f.name.trim(), phone, email: f.email.trim() || undefined, city: f.city.trim(), birthday: f.birthday || undefined, notes: f.notes.trim() || undefined })
      toast.success('Customer updated')
      setEditing(false)
    } catch (e) {
      toast.error('Changes not saved', { description: errorMessage(e) })
    }
  }

  const copyCode = async () => {
    if (!offer) return toast.error('No active offers')
    try { await navigator.clipboard.writeText(offer.code) } catch { /* clipboard blocked; still show code */ }
    toast.success(`Copied ${offer.code}`, { description: offer.description })
  }

  return (
    <>
      <SheetHeader className="border-b">
        <div className="flex items-center gap-3 pr-8">
          <span className="chrome grid size-12 shrink-0 place-items-center rounded-full text-base font-bold shadow-sm">{initials(c.name)}</span>
          <div className="min-w-0">
            <SheetTitle className="truncate">{c.name}</SheetTitle>
            <SheetDescription className="truncate">+91 {c.phone} · {c.city} · since {fDate(c.createdAt)}</SheetDescription>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" className="bg-[#25D366] text-white hover:bg-[#1fb457]" asChild>
            <a href={`https://wa.me/91${c.phone}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer"><MessageCircle />Send WhatsApp</a>
          </Button>
          <Button size="sm" variant="outline" onClick={copyCode}><Copy />Copy offer code</Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing((e) => !e)}><Pencil />{editing ? 'Cancel' : 'Edit'}</Button>
        </div>
        {birthday && <p className="flex items-center gap-1.5 text-xs text-primary"><Cake className="size-3.5" />Birthday coming up on {fBday(c.birthday!)} — WhatsApp sends a birthday offer.</p>}
      </SheetHeader>

      <motion.div variants={stagger.container} initial="hidden" animate="show" className="grid gap-5 p-4">
        <motion.div variants={stagger.item} className="grid grid-cols-2 gap-2">
          {[
            ['Lifetime spend', inr(spend)],
            ['Bills', num(sales.length)],
            ['Avg bill', inr(sales.length ? spend / sales.length : 0)],
            ['Loyalty points', num(c.loyaltyPoints)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-muted/50 p-3">
              <div className="text-xs text-muted-foreground">{k}</div>
              <div className="tabular text-lg font-semibold">{v}</div>
            </div>
          ))}
        </motion.div>

        <motion.div variants={stagger.item} className="grid gap-2">
          <div className="text-sm font-medium">Contact</div>
          {editing ? (
            <div className="grid gap-2 rounded-xl border p-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="grid gap-1"><Label className="text-xs">Name</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
                <div className="grid gap-1"><Label className="text-xs">Mobile</Label><Input inputMode="numeric" className="tabular" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
                <div className="grid gap-1"><Label className="text-xs">City</Label><Input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></div>
                <div className="grid gap-1"><Label className="text-xs">Birthday (MM-DD)</Label><Input maxLength={5} value={f.birthday} onChange={(e) => setF({ ...f, birthday: e.target.value })} /></div>
              </div>
              <div className="grid gap-1"><Label className="text-xs">Email</Label><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
              <div className="grid gap-1"><Label className="text-xs">Notes</Label><Textarea rows={2} placeholder="Prefers slim fit, size 40…" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
              <Button onClick={save}>Save changes</Button>
            </div>
          ) : (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-xl border p-3 text-sm">
              <dt className="text-muted-foreground">Mobile</dt><dd><a className="tabular hover:underline" href={`tel:${c.phone}`}>+91 {c.phone}</a></dd>
              <dt className="text-muted-foreground">Email</dt><dd className="truncate">{c.email ?? '—'}</dd>
              <dt className="text-muted-foreground">City</dt><dd>{c.city}</dd>
              <dt className="text-muted-foreground">Birthday</dt><dd>{c.birthday ? fBday(c.birthday) : '—'}</dd>
              <dt className="text-muted-foreground">Notes</dt><dd className="text-muted-foreground">{c.notes ?? 'No notes yet'}</dd>
            </dl>
          )}
        </motion.div>

        {favs.length > 0 && (
          <motion.div variants={stagger.item} className="grid gap-2">
            <div className="text-sm font-medium">Favourite categories</div>
            {favs.map(([cat, v], i) => (
              <div key={cat} className="grid gap-1">
                <div className="flex justify-between text-xs"><span>{cat}</span><span className="tabular text-muted-foreground">{inr(v)}</span></div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <motion.div className="h-full rounded-full" style={{ background: `var(--chart-${i + 1})` }}
                    initial={{ width: 0 }} animate={{ width: `${(v / favTotal) * 100}%` }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.2 + i * 0.08 }} />
                </div>
              </div>
            ))}
          </motion.div>
        )}

        <motion.div variants={stagger.item} className="grid gap-2">
          <div className="text-sm font-medium">Purchase history</div>
          {!sales.length && <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">No bills yet.</p>}
          {sales.map((s) => {
            const returned = s.items.reduce((t, i) => t + (i.returnedQty ?? 0), 0)
            return (
              <div key={s.id} className="flex items-center gap-3 rounded-xl border p-2.5 text-sm">
                <span className="chrome grid size-8 shrink-0 place-items-center rounded-lg">
                  {s.channel === 'store' ? <Store className="size-3.5" /> : <Globe className="size-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-mono text-xs font-medium">{s.invoiceNo}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {fDateTime(s.date)} · {s.items.reduce((t, i) => t + i.qty, 0)} items · {s.channel === 'store' ? 'Store' : 'Online'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="tabular font-medium">{inr(s.total)}</div>
                  {returned > 0 && <Badge variant="destructive" className="h-4 px-1.5 text-[10px]">{s.status === 'returned' ? 'Returned' : `${returned} returned`}</Badge>}
                </div>
              </div>
            )
          })}
        </motion.div>
      </motion.div>
    </>
  )
}
