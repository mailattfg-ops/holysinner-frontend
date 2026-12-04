import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Eye, History, Info, Phone, ShieldCheck, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage, serverMode } from '@/lib/api'
import { PageHeader, stagger } from '@/components/common'
import { Avatar } from '@/components/AppShell'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AccessCards, AccessMatrix, PRESETS, PresetSelect } from '@/components/users/access'
import { AccountActions } from '@/components/users/AccountActions'
import { NAV } from '@/lib/nav'
import { useStore } from '@/lib/store'
import { fAgo, inr, PHONE_RE, PIN_RE } from '@/lib/format'
import type { Role, User } from '@/lib/types'
import { useSaving } from '@/lib/useSaving'

const ROLES: Role[] = ['Manager', 'Cashier', 'Purchase', 'Investor', 'Owner']
const roleTone: Record<Role, string> = {
  Owner: 'bg-primary text-primary-foreground',
  Manager: 'bg-foreground text-background',
  Cashier: '', Purchase: '', Investor: '',
}

function AddUserDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const addUser = useStore((s) => s.addUser)
  const blank = { name: '', phone: '', pin: '', role: 'Cashier' as Role, salary: '', preset: 'Cashier' }
  const [f, setF] = useState(blank)
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }))
  const [saving, guard] = useSaving()

  // Profit shares are set in Investors → Edit, which keeps the split at exactly 100%.
  const submit = () => guard(async () => {
    if (f.name.trim().length < 2) return toast.error('Enter the name')
    if (!PHONE_RE.test(f.phone)) return toast.error('Enter a valid 10-digit mobile number')
    if (serverMode && !PIN_RE.test(f.pin)) return toast.error('PIN must be 4–6 digits')
    try {
      await addUser({
        name: f.name.trim(), phone: f.phone, role: f.role,
        salary: f.role === 'Investor' ? 0 : Number(f.salary) || 0,
        modules: f.role === 'Owner' ? NAV.map((n) => n.key) : PRESETS[f.preset] ?? PRESETS.Cashier,
        hue: Math.floor(Math.random() * 360),
      }, f.pin)
      toast.success(`${f.name.trim()} added`, { description: `${f.role} · access ready` })
      setF(blank); onOpenChange(false)
    } catch (e) {
      toast.error('User not added', { description: errorMessage(e) })
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add user</DialogTitle>
          <DialogDescription>Staff log in with their phone number. Pick a preset — you can fine-tune modules later.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="nu-name">Name</Label><Input id="nu-name" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="Anjali Varghese" /></div>
          <div className="space-y-1.5"><Label htmlFor="nu-phone">Phone</Label><Input id="nu-phone" inputMode="numeric" maxLength={10} value={f.phone} onChange={(e) => set({ phone: e.target.value.replace(/\D/g, '') })} placeholder="98470 12345" /></div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Select value={f.role} onValueChange={(v) => set({ role: v as Role, preset: PRESETS[v] ? v : 'Manager' })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {serverMode && (
            <div className="space-y-1.5"><Label htmlFor="nu-pin">Login PIN (4–6 digits)</Label><Input id="nu-pin" inputMode="numeric" maxLength={6} value={f.pin} onChange={(e) => set({ pin: e.target.value.replace(/\D/g, '') })} placeholder="••••" /></div>
          )}
          {f.role === 'Investor'
            ? <p className="self-end text-xs text-muted-foreground">Set their profit share in Investors → Edit.</p>
            : <div className="space-y-1.5"><Label htmlFor="nu-sal">Monthly salary (₹)</Label><Input id="nu-sal" type="number" min={0} value={f.salary} onChange={(e) => set({ salary: e.target.value })} placeholder="18000" /></div>}
          {f.role !== 'Owner' && (
            <div className="space-y-1.5">
              <Label>Module preset</Label>
              <PresetSelect value={f.preset} onChange={(v) => set({ preset: v })} className="h-8 w-full" />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={saving}>Add user</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function UserCard({ u, onPreview, manage }: { u: User; onPreview: () => void; manage: boolean }) {
  const inactive = u.active === false
  const shown = NAV.filter((n) => u.modules.includes(n.key)).length // hidden modules (Online Store) don't count
  return (
    <Card className={`chrome-border h-full py-4 ${inactive ? 'opacity-60' : ''}`}>
      <CardContent className="flex h-full flex-col gap-3 px-4">
        <div className="flex items-center gap-3">
          <Avatar user={u} className="size-10 text-sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{u.name}</p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground"><Phone className="size-3" />{u.phone.replace(/(\d{5})(\d{5})/, '$1 $2')}</p>
          </div>
          {inactive ? <Badge variant="outline">Inactive</Badge> : <Badge variant="outline" className={roleTone[u.role]}>{u.role}</Badge>}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {u.salary > 0 && <span>Salary <span className="font-medium text-foreground tabular">{inr(u.salary)}</span>/mo</span>}
          {u.sharePct ? <span>Share <span className="font-medium text-foreground tabular">{u.sharePct}%</span></span> : null}
          {shown > 0
            ? <span><span className="font-medium text-foreground tabular">{shown}</span>/{NAV.length} modules</span>
            : !inactive && <span className="font-medium text-amber-600 dark:text-amber-400">No modules: can't open anything</span>}
        </div>
        <div className="mt-auto grid gap-1">
          <Button variant="outline" size="sm" disabled={inactive} onClick={onPreview}><Eye className="size-3.5" />Preview as {u.name.split(' ')[0]}</Button>
          {manage && <AccountActions u={u} />}
        </div>
      </CardContent>
    </Card>
  )
}

export default function UsersPage() {
  const users = useStore((s) => s.users)
  const audit = useStore((s) => s.audit)
  const setUser = useStore((s) => s.setUser)
  const sessionUserId = useStore((s) => s.sessionUserId)
  const navigate = useNavigate()
  // Only the logged-in owner manages accounts (the API allows only owners), and never their own.
  const isOwner = users.find((u) => u.id === sessionUserId)?.role === 'Owner'
  const canManage = (u: User) => serverMode && isOwner && u.id !== sessionUserId
  const [adding, setAdding] = useState(false)
  const [who, setWho] = useState('all')
  const umap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users])
  const log = useMemo(() => audit.filter((a) => who === 'all' || a.userId === who).slice(0, 25), [audit, who])

  const preview = (u: User) => {
    const first = NAV.find((n) => u.modules.includes(n.key))
    setUser(u.id)
    navigate(first?.path ?? '/')
    toast(`Viewing as ${u.name}`, { description: `${u.role} sees ${NAV.filter((n) => u.modules.includes(n.key)).length} modules. Switch back from the user menu.` })
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Users & Access" description="Decide who sees what — cashiers bill, buyers stock up, investors watch the numbers."
        actions={<Button onClick={() => setAdding(true)}><UserPlus className="size-4" />Add user</Button>} />

      <motion.div variants={stagger.container} initial="hidden" animate="show" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AnimatePresence>
          {users.map((u) => (
            <motion.div key={u.id} variants={stagger.item} layout exit={{ opacity: 0, scale: 0.96 }}>
              <UserCard u={u} onPreview={() => preview(u)} manage={canManage(u)} />
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>

      <Card className="chrome-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4" />Module access</CardTitle>
          <CardDescription>Tick a module to give access. Owner always has everything.</CardDescription>
        </CardHeader>
        <CardContent>
          <AccessMatrix users={users} />
          <AccessCards users={users} />
          {!serverMode && (
            <p className="mt-4 flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              The demo uses a user switcher instead of logins. The real app signs staff in with their phone number and PIN.
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="chrome-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><History className="size-4" />Audit log</CardTitle>
          <CardDescription>Every bill, refund, stock move and access change — who did it and when.</CardDescription>
          <CardAction>
            <Select value={who} onValueChange={setWho}>
              <SelectTrigger size="sm" className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All users</SelectItem>
                {users.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </CardAction>
        </CardHeader>
        <CardContent>
          {log.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No activity yet.</p> : (
            <ul className="divide-y">
              <AnimatePresence initial={false}>
                {log.map((a) => {
                  const u = umap.get(a.userId)
                  return (
                    <motion.li key={a.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-3 py-2.5">
                      {u ? <Avatar user={u} className="size-7" /> : <span className="size-7 rounded-full bg-muted" />}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm"><span className="font-medium">{u?.name ?? 'Unknown'}</span> · {a.action}</p>
                        <p className="truncate text-xs text-muted-foreground">{a.detail}</p>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">{fAgo(a.date)}</span>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
          )}
        </CardContent>
      </Card>

      <AddUserDialog open={adding} onOpenChange={setAdding} />
    </div>
  )
}
