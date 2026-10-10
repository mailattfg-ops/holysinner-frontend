import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Eye, History, Info, Phone, ShieldCheck, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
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
import { NAV } from '@/lib/nav'
import { useStore } from '@/lib/store'
import { fAgo, inr } from '@/lib/format'
import type { Role, User } from '@/lib/types'

const ROLES: Role[] = ['Manager', 'Cashier', 'Purchase', 'Investor', 'Owner']
const roleTone: Record<Role, string> = {
  Owner: 'bg-primary text-primary-foreground',
  Manager: 'bg-foreground text-background',
  Cashier: '', Purchase: '', Investor: '',
}

function AddUserDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const addUser = useStore((s) => s.addUser)
  const log = useStore((s) => s.log)
  const blank = { name: '', phone: '', role: 'Cashier' as Role, salary: '', sharePct: '', preset: 'Cashier' }
  const [f, setF] = useState(blank)
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }))
  const valid = f.name.trim().length > 1 && /^\d{10}$/.test(f.phone)

  const submit = () => {
    if (!valid) return
    const investor = f.role === 'Investor'
    addUser({
      name: f.name.trim(), phone: f.phone, role: f.role,
      salary: investor ? 0 : Number(f.salary) || 0,
      sharePct: investor ? Number(f.sharePct) || 0 : undefined,
      modules: f.role === 'Owner' ? NAV.map((n) => n.key) : PRESETS[f.preset] ?? PRESETS.Cashier,
      hue: Math.floor(Math.random() * 360),
    })
    log('User added', `${f.name.trim()} · ${f.role}`)
    toast.success(`${f.name.trim()} added`, { description: `${f.role} · access ready` })
    setF(blank); onOpenChange(false)
  }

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
          {f.role === 'Investor'
            ? <div className="space-y-1.5"><Label htmlFor="nu-share">Profit share %</Label><Input id="nu-share" type="number" min={0} max={100} value={f.sharePct} onChange={(e) => set({ sharePct: e.target.value })} placeholder="10" /></div>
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
          <Button onClick={submit} disabled={!valid}>Add user</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function UserCard({ u, onPreview }: { u: User; onPreview: () => void }) {
  return (
    <Card className="chrome-border h-full py-4">
      <CardContent className="flex h-full flex-col gap-3 px-4">
        <div className="flex items-center gap-3">
          <Avatar user={u} className="size-10 text-sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{u.name}</p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground"><Phone className="size-3" />{u.phone.replace(/(\d{5})(\d{5})/, '$1 $2')}</p>
          </div>
          <Badge variant="outline" className={roleTone[u.role]}>{u.role}</Badge>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {u.salary > 0 && <span>Salary <span className="font-medium text-foreground tabular">{inr(u.salary)}</span>/mo</span>}
          {u.sharePct ? <span>Share <span className="font-medium text-foreground tabular">{u.sharePct}%</span></span> : null}
          <span><span className="font-medium text-foreground tabular">{u.modules.length}</span>/{NAV.length} modules</span>
        </div>
        <Button variant="outline" size="sm" className="mt-auto" onClick={onPreview}><Eye className="size-3.5" />Preview as {u.name.split(' ')[0]}</Button>
      </CardContent>
    </Card>
  )
}

export default function UsersPage() {
  const users = useStore((s) => s.users)
  const audit = useStore((s) => s.audit)
  const setUser = useStore((s) => s.setUser)
  const navigate = useNavigate()
  const [adding, setAdding] = useState(false)
  const [who, setWho] = useState('all')
  const umap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users])
  const log = useMemo(() => audit.filter((a) => who === 'all' || a.userId === who).slice(0, 25), [audit, who])

  const preview = (u: User) => {
    const first = NAV.find((n) => u.modules.includes(n.key))
    setUser(u.id)
    navigate(first?.path ?? '/')
    toast(`Viewing as ${u.name}`, { description: `${u.role} sees ${u.modules.length} modules. Switch back from the user menu.` })
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Users & Access" description="Decide who sees what — cashiers bill, buyers stock up, investors watch the numbers."
        actions={<Button onClick={() => setAdding(true)}><UserPlus className="size-4" />Add user</Button>} />

      <motion.div variants={stagger.container} initial="hidden" animate="show" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AnimatePresence>
          {users.map((u) => (
            <motion.div key={u.id} variants={stagger.item} layout exit={{ opacity: 0, scale: 0.96 }}>
              <UserCard u={u} onPreview={() => preview(u)} />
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
          <p className="mt-4 flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            Demo uses a user switcher; the full build adds secure login (OTP/password) and per-branch roles.
          </p>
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
