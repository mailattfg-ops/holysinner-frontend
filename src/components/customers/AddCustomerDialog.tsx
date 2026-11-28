import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cleanPhone, PHONE_RE } from '@/lib/format'
import { errorMessage } from '@/lib/api'
import { useStore } from '@/lib/store'

export const BDAY_RE = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

export function AddCustomerDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated?: (id: string) => void }) {
  const addCustomer = useStore((s) => s.addCustomer)
  const blank = { name: '', phone: '', email: '', city: 'Kochi', birthday: '' }
  const [f, setF] = useState(blank)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  const save = async () => {
    const phone = cleanPhone(f.phone)
    if (!f.name.trim()) return toast.error('Enter the customer name')
    if (!PHONE_RE.test(phone)) return toast.error('Enter a valid 10-digit mobile number')
    const dup = useStore.getState().customers.find((c) => c.phone === phone)
    if (dup) return toast.error(`${phone} already belongs to ${dup.name}`)
    if (f.birthday && !BDAY_RE.test(f.birthday)) return toast.error('Birthday should be MM-DD, e.g. 08-21')
    try {
      const c = await addCustomer({ name: f.name.trim(), phone, email: f.email.trim() || undefined, city: f.city.trim() || 'Kochi', birthday: f.birthday || undefined })
      toast.success(`${c.name} added`, { description: 'They will earn loyalty points from the next bill.' })
      setF(blank); onOpenChange(false); onCreated?.(c.id)
    } catch (e) {
      toast.error('Customer not added', { description: errorMessage(e) })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add customer</DialogTitle>
          <DialogDescription>Phone number is the customer's key — it's what cashiers search at billing.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2"><Label>Name</Label><Input placeholder="e.g. Anjali Menon" value={f.name} onChange={set('name')} /></div>
          <div className="grid gap-1.5"><Label>Mobile</Label><Input inputMode="numeric" maxLength={14} placeholder="98470 12345" className="tabular" value={f.phone} onChange={set('phone')} /></div>
          <div className="grid gap-1.5"><Label>City</Label><Input value={f.city} onChange={set('city')} /></div>
          <div className="grid gap-1.5"><Label>Email (optional)</Label><Input type="email" value={f.email} onChange={set('email')} /></div>
          <div className="grid gap-1.5"><Label>Birthday (MM-DD)</Label><Input placeholder="08-21" maxLength={5} value={f.birthday} onChange={set('birthday')} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save}>Add customer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
