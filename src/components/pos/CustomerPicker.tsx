import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Gift, Search, UserPlus, X } from 'lucide-react'
import { toast } from 'sonner'
import { spring } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/lib/api'
import { BDAY_RE } from '@/lib/format'
import { useStore } from '@/lib/store'
import type { Customer } from '@/lib/types'

export function CustomerPicker({ customer, onChange }: { customer?: Customer; onChange: (id?: string) => void }) {
  const customers = useStore((s) => s.customers)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [adding, setAdding] = useState(false)

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return []
    const digits = s.replace(/\D/g, '')
    return customers.filter((c) => c.name.toLowerCase().includes(s) || (digits.length >= 3 && c.phone.replace(/\D/g, '').includes(digits))).slice(0, 6)
  }, [customers, q])

  // Nothing here: ask the server, in case another till added this customer since login.
  const findCustomers = useStore((s) => s.findCustomers)
  const query = q.trim()
  const lookUp = query.length >= 3 && !matches.length
  useEffect(() => {
    if (!lookUp) return
    const t = setTimeout(() => findCustomers(query).catch(() => {}), 300) // a failed lookup just leaves "No match"
    return () => clearTimeout(t)
  }, [lookUp, query, findCustomers])

  if (customer) {
    return (
      <motion.div layout initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={spring}
        className="flex items-center gap-3 rounded-xl border bg-muted/40 px-3 py-2">
        <span className="chrome grid size-9 place-items-center rounded-full text-sm font-semibold">{customer.name[0]}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{customer.name}</div>
          <div className="tabular truncate text-xs text-muted-foreground">{customer.phone} · {customer.city}</div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
          <Gift className="size-3" /><span className="tabular">{customer.loyaltyPoints}</span> pts
        </span>
        <Button size="icon-xs" variant="ghost" aria-label="Remove customer" onClick={() => onChange(undefined)}><X /></Button>
      </motion.div>
    )
  }

  return (
    <div className="relative flex gap-2">
      <div className="relative flex-1">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Customer phone or name" className="pl-8" inputMode="search" />
      </div>
      <Button variant="outline" onClick={() => setAdding(true)}><UserPlus />New</Button>
      <AnimatePresence>
        {open && q.trim() && (
          <motion.ul initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring}
            className="absolute inset-x-0 top-full z-30 mt-1 rounded-xl border bg-popover p-1 shadow-lg">
            {matches.map((c) => (
              <li key={c.id}>
                <button onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(c.id); setQ('') }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted">
                  <span className="min-w-0"><span className="block truncate font-medium">{c.name}</span><span className="tabular text-xs text-muted-foreground">{c.phone}</span></span>
                  <span className="tabular text-xs text-muted-foreground">{c.loyaltyPoints} pts</span>
                </button>
              </li>
            ))}
            {!matches.length && (
              <li>
                <button onMouseDown={(e) => e.preventDefault()} onClick={() => setAdding(true)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-primary hover:bg-muted">
                  <UserPlus className="size-4" />No match — add “{q.trim()}” as new customer
                </button>
              </li>
            )}
          </motion.ul>
        )}
      </AnimatePresence>
      {adding && <AddCustomerDialog onClose={() => setAdding(false)} seed={q.trim()} onAdded={(c) => { onChange(c.id); setQ('') }} />}
    </div>
  )
}

// Mounted only while open, so the form seeds fresh from whatever was typed in the search box.
function AddCustomerDialog({ onClose, seed, onAdded }: { onClose: () => void; seed: string; onAdded: (c: Customer) => void }) {
  const addCustomer = useStore((s) => s.addCustomer)
  const customers = useStore((s) => s.customers)
  const blank = { name: '', phone: '', city: 'Kochi', email: '', birthday: '' }
  const [f, setF] = useState(() => ({ ...blank, ...(/^[\d ]+$/.test(seed) ? { phone: seed } : { name: seed }) }))
  const [tried, setTried] = useState(false)
  const phone = f.phone.replace(/\D/g, '')
  const email = f.email.trim() // phone keyboards add a trailing space
  const errors = {
    name: !f.name.trim() ? 'Name is required' : '',
    phone: phone.length !== 10 ? 'Enter a 10-digit mobile number' : customers.some((c) => c.phone.replace(/\D/g, '').endsWith(phone)) ? 'Customer with this phone already exists' : '',
    email: email && !/^\S+@\S+\.\S+$/.test(email) ? 'Invalid email' : '',
    birthday: f.birthday && !BDAY_RE.test(f.birthday) ? 'Birthday should be MM-DD, e.g. 08-21' : '',
  }
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }))

  const save = async () => {
    setTried(true)
    if (errors.name || errors.phone || errors.email || errors.birthday) return
    try {
      const c = await addCustomer({ name: f.name.trim(), phone, city: f.city.trim() || 'Kochi', email: email || undefined, birthday: f.birthday || undefined })
      toast.success(`${c.name} added`, { description: 'Earns 1 point per ₹100 from this bill.' })
      onAdded(c)
      onClose()
    } catch (e) {
      toast.error('Customer not added', { description: errorMessage(e) })
    }
  }
  const err = (k: keyof typeof errors) => tried && errors[k] ? <p className="text-xs text-destructive">{errors[k]}</p> : null

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New customer</DialogTitle>
          <DialogDescription>Quick-add at the counter. Phone is the loyalty ID.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); save() }}>
          <div className="grid gap-1.5"><Label htmlFor="nc-name">Name *</Label><Input id="nc-name" value={f.name} onChange={set('name')} autoFocus />{err('name')}</div>
          <div className="grid gap-1.5">
            <Label htmlFor="nc-phone">Mobile *</Label>
            <div className="flex items-center gap-2"><span className="text-sm text-muted-foreground">+91</span>
              <Input id="nc-phone" value={f.phone} onChange={set('phone')} inputMode="numeric" maxLength={11} placeholder="98470 12345" className="tabular" /></div>
            {err('phone')}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label htmlFor="nc-city">City</Label><Input id="nc-city" value={f.city} onChange={set('city')} /></div>
            <div className="grid gap-1.5"><Label htmlFor="nc-bday">Birthday (MM-DD)</Label><Input id="nc-bday" placeholder="08-21" maxLength={5} inputMode="numeric" value={f.birthday} onChange={set('birthday')} />{err('birthday')}</div>
          </div>
          <div className="grid gap-1.5"><Label htmlFor="nc-email">Email</Label><Input id="nc-email" type="email" value={f.email} onChange={set('email')} placeholder="optional" />{err('email')}</div>
          <DialogFooter><Button type="submit">Add customer</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
