import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@/lib/api'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Avatar } from '@/components/AppShell'
import { spring } from '@/components/common'
import { NAV } from '@/lib/nav'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/utils'
import type { ModuleKey, User } from '@/lib/types'

const ALL = NAV.map((n) => n.key)

export const PRESETS: Record<string, ModuleKey[]> = {
  Cashier: ['dashboard', 'pos', 'returns', 'customers', 'barcodes'],
  Purchase: ['dashboard', 'inventory', 'barcodes', 'purchases', 'trips'],
  Manager: ALL.filter((k) => k !== 'users' && k !== 'investors'),
  Investor: ['dashboard', 'analytics', 'investors'],
}

export const presetOf = (mods: ModuleKey[]) =>
  Object.entries(PRESETS).find(([, p]) => p.length === mods.length && p.every((k) => mods.includes(k)))?.[0] ?? 'Custom'

const ordered = (set: Set<ModuleKey>) => ALL.filter((k) => set.has(k))

// Each change sends the user's whole module list, built from the screen. A second tick before the first save
// answers would be built from the old list and undo the first, so a user's row is locked while it saves.
function useAccess() {
  const updateUser = useStore((s) => s.updateUser)
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set())
  const mark = (id: string, on: boolean) => setSaving((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n })
  const save = (u: User, modules: ModuleKey[], description: string) => {
    if (saving.has(u.id)) return
    mark(u.id, true)
    updateUser(u.id, { modules }).then(
      () => toast.success('Access updated', { description }),
      (e) => toast.error('Access not changed', { description: errorMessage(e) }),
    ).finally(() => mark(u.id, false))
  }
  const toggle = (u: User, k: ModuleKey, on: boolean) => {
    const set = new Set(u.modules)
    if (on) set.add(k); else set.delete(k)
    save(u, ordered(set), `${u.name} · ${NAV.find((n) => n.key === k)!.label} ${on ? 'enabled' : 'removed'}`)
  }
  const preset = (u: User, name: string) => {
    if (!PRESETS[name]) return
    save(u, PRESETS[name], `${u.name} → ${name} preset (${PRESETS[name].length} modules)`)
  }
  return { toggle, preset, busy: (u: User) => saving.has(u.id) }
}

export function PresetSelect({ value, onChange, disabled, className }: { value: string; onChange: (v: string) => void; disabled?: boolean; className?: string }) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger size="sm" className={cn('w-32', className)}><SelectValue /></SelectTrigger>
      <SelectContent>
        {[...Object.keys(PRESETS), 'Custom'].map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

export function AccessMatrix({ users }: { users: User[] }) {
  const { toggle, preset, busy } = useAccess()
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-card pb-3 pr-4 text-left font-medium text-muted-foreground">User</th>
            <th className="pb-3 pr-3 text-left font-medium text-muted-foreground">Preset</th>
            {NAV.map((n) => (
              <th key={n.key} className="px-1 pb-3 align-bottom" title={n.label}>
                <div className="flex flex-col items-center gap-1 text-[10px] font-medium text-muted-foreground">
                  <n.icon className="size-4 text-foreground/70" />
                  <span className="max-w-14 truncate">{n.label.split(' ')[0]}</span>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {users.map((u) => {
            const locked = u.role === 'Owner'
            return (
              <tr key={u.id} className="group">
                <td className="sticky left-0 z-10 border-t bg-card py-2.5 pr-4">
                  <div className="flex items-center gap-2">
                    <Avatar user={u} className="size-7" />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{u.name}</p>
                      <p className="text-xs text-muted-foreground">{u.role}</p>
                    </div>
                  </div>
                </td>
                <td className="border-t py-2.5 pr-3">
                  {locked ? <Badge variant="secondary"><Lock className="size-3" />Full access</Badge>
                    : <PresetSelect value={presetOf(u.modules)} onChange={(v) => preset(u, v)} disabled={busy(u)} />}
                </td>
                {NAV.map((n) => (
                  <td key={n.key} className="border-t px-1 py-2.5 text-center">
                    <Checkbox
                      aria-label={`${u.name} – ${n.label}`}
                      checked={locked || u.modules.includes(n.key)}
                      disabled={locked || busy(u)}
                      onCheckedChange={(c) => toggle(u, n.key, c === true)}
                    />
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function AccessCards({ users }: { users: User[] }) {
  const { toggle, preset, busy } = useAccess()
  const [open, setOpen] = useState<string | null>(null)
  return (
    <div className="space-y-2 md:hidden">
      {users.map((u) => {
        const locked = u.role === 'Owner', isOpen = open === u.id
        return (
          <div key={u.id} className="rounded-xl border">
            <button className="flex w-full items-center gap-3 p-3 text-left" onClick={() => setOpen(isOpen ? null : u.id)} aria-expanded={isOpen}>
              <Avatar user={u} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{u.name}</p>
                <p className="text-xs text-muted-foreground">{locked ? 'Owner · all modules' : `${presetOf(u.modules)} · ${u.modules.length} modules`}</p>
              </div>
              {locked ? <Lock className="size-4 text-muted-foreground" />
                : <motion.span animate={{ rotate: isOpen ? 180 : 0 }} transition={spring}><ChevronDown className="size-4" /></motion.span>}
            </button>
            <AnimatePresence initial={false}>
              {isOpen && !locked && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring} className="overflow-hidden">
                  <div className="space-y-1 border-t p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Role preset</span>
                      <PresetSelect value={presetOf(u.modules)} onChange={(v) => preset(u, v)} disabled={busy(u)} />
                    </div>
                    {NAV.map((n) => (
                      <label key={n.key} className="flex items-center gap-3 rounded-lg px-1 py-1.5">
                        <n.icon className="size-4 text-muted-foreground" />
                        <span className="flex-1 text-sm">{n.label}</span>
                        <Switch checked={u.modules.includes(n.key)} disabled={busy(u)} onCheckedChange={(c) => toggle(u, n.key, c)} />
                      </label>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )
      })}
    </div>
  )
}
