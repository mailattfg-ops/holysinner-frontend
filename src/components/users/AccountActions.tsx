import { useState } from 'react'
import { KeyRound, UserCheck, UserX } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useStore } from '@/lib/store'
import type { User } from '@/lib/types'

const PIN_RE = /^\d{4,6}$/

// Owner-only, server mode: reset a forgotten PIN, or deactivate / reactivate someone. Never shown on the owner's own card.
export function AccountActions({ u }: { u: User }) {
  const [dialog, setDialog] = useState<'pin' | 'deactivate' | null>(null)
  const active = u.active !== false
  const reactivate = () => useStore.getState().updateUser(u.id, { active: true }).then(
    () => toast.success(`${u.name} can log in again`),
    (e) => toast.error('User not reactivated', { description: errorMessage(e) }),
  )
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button variant="ghost" size="sm" disabled={!active} onClick={() => setDialog('pin')}><KeyRound className="size-3.5" />Reset PIN</Button>
      {active
        ? <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setDialog('deactivate')}><UserX className="size-3.5" />Deactivate</Button>
        : <Button variant="ghost" size="sm" onClick={reactivate}><UserCheck className="size-3.5" />Reactivate</Button>}
      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="sm:max-w-sm">
          {dialog === 'pin' && <PinForm u={u} onDone={() => setDialog(null)} />}
          {dialog === 'deactivate' && <DeactivateForm u={u} onDone={() => setDialog(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function PinForm({ u, onDone }: { u: User; onDone: () => void }) {
  const [pin, setPin] = useState('')
  const [saving, setSaving] = useState(false)
  const save = async () => {
    if (!PIN_RE.test(pin)) return toast.error('PIN must be 4–6 digits')
    setSaving(true)
    try {
      await useStore.getState().resetPin(u.id, pin)
      toast.success(`New PIN set for ${u.name}`, { description: 'Their other devices are signed out. Share the PIN in person.' })
      onDone()
    } catch (e) {
      toast.error('PIN not changed', { description: errorMessage(e) })
    } finally {
      setSaving(false)
    }
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>Reset PIN · {u.name}</DialogTitle>
        <DialogDescription>Sets a new login PIN, unlocks the account and signs them out everywhere.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="rp-pin">New PIN (4–6 digits)</Label>
        <Input id="rp-pin" inputMode="numeric" maxLength={6} autoFocus value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="••••" />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        <Button disabled={!PIN_RE.test(pin) || saving} onClick={save}>Set PIN</Button>
      </DialogFooter>
    </>
  )
}

function DeactivateForm({ u, onDone }: { u: User; onDone: () => void }) {
  const [saving, setSaving] = useState(false)
  const save = async () => {
    setSaving(true)
    try {
      await useStore.getState().updateUser(u.id, { active: false })
      toast.success(`${u.name} deactivated`, { description: 'Signed out everywhere. Their bills and history stay.' })
      onDone()
    } catch (e) {
      toast.error('User not deactivated', { description: errorMessage(e) })
    } finally {
      setSaving(false)
    }
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>Deactivate {u.name}?</DialogTitle>
        <DialogDescription>They can't log in any more and are signed out of every device. Nothing is deleted, and you can reactivate them later.</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        <Button variant="destructive" disabled={saving} onClick={save}>Deactivate</Button>
      </DialogFooter>
    </>
  )
}
