import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Bell, Check, ChevronsUpDown, Lock, LogOut, Menu, Moon, PackageX, Search, Sun, TriangleAlert, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from '@/components/ui/command'
import { toast } from 'sonner'
import { Logo, spring } from '@/components/common'
import { errorMessage, logout, serverMode } from '@/lib/api'
import { MOBILE_PRIORITY, NAV, type NavItem } from '@/lib/nav'
import { deadStock, isLow } from '@/lib/catalog'
import { useCurrentUser, useStore } from '@/lib/store'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { User } from '@/lib/types'

export function Avatar({ user, className }: { user: Pick<User, 'name' | 'hue'>; className?: string }) {
  return (
    <span
      className={cn('grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold text-white shadow-sm ring-2 ring-background', className)}
      style={{ background: `linear-gradient(135deg, oklch(0.55 0.15 ${user.hue}), oklch(0.35 0.1 ${user.hue}))` }}
    >
      {initials(user.name)}
    </span>
  )
}

function useAllowedNav() {
  const user = useCurrentUser()
  return useMemo(() => NAV.filter((n) => user.modules.includes(n.key)), [user])
}

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  const items = useAllowedNav()
  const groups = [...new Set(items.map((i) => i.group))]
  return (
    <nav className="flex flex-col gap-5">
      {groups.map((g) => (
        <div key={g}>
          <div className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">{g}</div>
          <div className="flex flex-col gap-0.5">
            {items.filter((i) => i.group === g).map((i) => <SideLink key={i.key} item={i} onClick={onNavigate} />)}
          </div>
        </div>
      ))}
    </nav>
  )
}

function SideLink({ item, onClick }: { item: NavItem; onClick?: () => void }) {
  const Icon = item.icon
  return (
    <NavLink to={item.path} end={item.path === '/'} onClick={onClick} className="relative">
      {({ isActive }) => (
        <span className={cn('relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors', isActive ? 'text-primary-foreground' : 'text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground')}>
          {isActive && <motion.span layoutId="side-active" transition={spring} className="absolute inset-0 rounded-lg bg-primary shadow-[0_6px_20px_-6px] shadow-primary/60" />}
          <Icon className="relative size-4" />
          <span className="relative font-medium">{item.label}</span>
        </span>
      )}
    </NavLink>
  )
}

function ThemeToggle() {
  const theme = useStore((s) => s.theme)
  const setTheme = useStore((s) => s.setTheme)
  return (
    <Button variant="ghost" size="icon" aria-label="Toggle theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={theme} initial={{ rotate: -90, scale: 0, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} exit={{ rotate: 90, scale: 0, opacity: 0 }} transition={spring}>
          {theme === 'dark' ? <Moon className="size-4" /> : <Sun className="size-4" />}
        </motion.span>
      </AnimatePresence>
    </Button>
  )
}

function UserSwitcher() {
  const users = useStore((s) => s.users)
  const user = useCurrentUser()
  const setUser = useStore((s) => s.setUser)
  const navigate = useNavigate()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center gap-2 rounded-full border bg-card py-1 pl-1 pr-2 text-left shadow-sm transition hover:shadow-md sm:pr-3">
          <Avatar user={user} className="size-7" />
          <span className="hidden leading-tight sm:block">
            <span className="block text-xs font-semibold">{user.name}</span>
            <span className="block text-[10px] text-muted-foreground">{user.role}</span>
          </span>
          <ChevronsUpDown className="size-3.5 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {serverMode ? <SessionMenu /> : <>
        <DropdownMenuLabel className="text-xs text-muted-foreground">Switch user (demo)</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {users.map((u) => (
          <DropdownMenuItem
            key={u.id}
            onClick={() => {
              setUser(u.id)
              // land on the first module this user may open
              const first = NAV.find((n) => u.modules.includes(n.key))
              navigate(first?.path ?? '/')
            }}
            className="gap-2.5"
          >
            <Avatar user={u} className="size-7" />
            <span className="flex-1 leading-tight">
              <span className="block text-sm">{u.name}</span>
              <span className="block text-[11px] text-muted-foreground">{u.role}{u.sharePct ? ` · ${u.sharePct}% share` : ''}</span>
            </span>
            {u.id === user.id && <Check className="size-4 text-primary" />}
          </DropdownMenuItem>
        ))}
        </>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// Server mode: real sign-out, and a way back after previewing another user with "View as" (Users page).
function SessionMenu() {
  const user = useCurrentUser()
  const sessionUserId = useStore((s) => s.sessionUserId)
  const setUser = useStore((s) => s.setUser)
  const navigate = useNavigate()
  const signOut = async () => {
    try {
      await logout()
      window.location.assign('/') // a fresh page load clears every slice of the store
    } catch (e) {
      toast.error('Not logged out', { description: errorMessage(e) })
    }
  }
  return (
    <>
      {user.id !== sessionUserId && (
        <>
          <DropdownMenuItem onClick={() => { setUser(sessionUserId); navigate('/') }} className="gap-2.5"><Undo2 className="size-4" />Back to my account</DropdownMenuItem>
          <DropdownMenuSeparator />
        </>
      )}
      <DropdownMenuItem onClick={signOut} className="gap-2.5"><LogOut className="size-4" />Log out</DropdownMenuItem>
    </>
  )
}

function Alerts() {
  const variants = useStore((s) => s.variants)
  const products = useStore((s) => s.products)
  const sales = useStore((s) => s.sales)
  const days = useStore((s) => s.settings.deadStockDays)
  const canOpen = useCurrentUser().modules.includes('inventory')
  const navigate = useNavigate()
  // The same rules as the Inventory page and the dashboard tiles, so all three show the same numbers.
  const { low, dead } = useMemo(() => ({ low: variants.filter(isLow), dead: deadStock(products, variants, sales, days) }), [variants, products, sales, days])
  const count = (low.length ? 1 : 0) + (dead.length ? 1 : 0)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Alerts">
          <Bell className="size-4" />
          {count > 0 && <span className="absolute right-1.5 top-1.5 size-2 animate-pulse rounded-full bg-primary" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-2">
        <div className="px-2 py-1.5 text-sm font-semibold">Alerts</div>
        <button onClick={() => navigate('/inventory?filter=low')} disabled={!canOpen} className="flex w-full items-start gap-3 rounded-md p-2 text-left enabled:hover:bg-muted">
          <TriangleAlert className="mt-0.5 size-4 text-amber-500" />
          <span className="text-sm"><b>{low.length} variants</b> at or below reorder level<span className="block text-xs text-muted-foreground">Raise a purchase or move stock between channels</span></span>
        </button>
        <button onClick={() => navigate('/inventory?filter=dead')} disabled={!canOpen} className="flex w-full items-start gap-3 rounded-md p-2 text-left enabled:hover:bg-muted">
          <PackageX className="mt-0.5 size-4 text-primary" />
          <span className="text-sm"><b>{dead.length} products</b> are dead stock<span className="block text-xs text-muted-foreground">No sale in {days}+ days. Run a clearance offer?</span></span>
        </button>
      </PopoverContent>
    </Popover>
  )
}

function CommandMenu({ open, setOpen }: { open: boolean; setOpen: (o: boolean) => void }) {
  const items = useAllowedNav()
  const products = useStore((s) => s.products)
  const customers = useStore((s) => s.customers)
  const navigate = useNavigate()
  const go = (p: string) => { setOpen(false); navigate(p) }
  // This shadcn CommandDialog doesn't wrap its children in <Command>, and cmdk crashes without it.
  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <Command>
        <CommandInput placeholder="Search modules, products, customers…" />
        <CommandList>
          <CommandEmpty>No results.</CommandEmpty>
          <CommandGroup heading="Modules">
            {items.map((i) => <CommandItem key={i.key} onSelect={() => go(i.path)}><i.icon className="size-4" />{i.label}</CommandItem>)}
          </CommandGroup>
          {/* Products open in Inventory and customers in Customers: offer them only to users who can open those pages. */}
          {items.some((i) => i.key === 'inventory') && (
            <CommandGroup heading="Products">
              {products.slice(0, 60).map((p) => <CommandItem key={p.id} value={`${p.name} ${p.brand}`} onSelect={() => go(`/inventory?q=${encodeURIComponent(p.name)}`)}>{p.name}<span className="ml-auto text-xs text-muted-foreground">{p.brand}</span></CommandItem>)}
            </CommandGroup>
          )}
          {items.some((i) => i.key === 'customers') && (
            <CommandGroup heading="Customers">
              {customers.slice(0, 40).map((c) => <CommandItem key={c.id} value={`${c.name} ${c.phone}`} onSelect={() => go(`/customers?id=${c.id}`)}>{c.name}<span className="ml-auto text-xs text-muted-foreground">{c.phone}</span></CommandItem>)}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  )
}

function MobileNav({ onMore }: { onMore: () => void }) {
  const items = useAllowedNav()
  const bar = MOBILE_PRIORITY.map((k) => items.find((i) => i.key === k)).filter(Boolean).slice(0, 4) as NavItem[]
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-background/85 backdrop-blur-xl md:hidden">
      <div className="grid grid-cols-5">
        {bar.map((i) => (
          <NavLink key={i.key} to={i.path} end={i.path === '/'} className="relative flex flex-col items-center gap-0.5 py-2 text-[10px]">
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="mob-active" transition={spring} className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-primary" />}
                <i.icon className={cn('size-5 transition-colors', isActive ? 'text-primary' : 'text-muted-foreground')} />
                <span className={cn('font-medium', isActive ? 'text-foreground' : 'text-muted-foreground')}>{i.label.split(' ')[0]}</span>
              </>
            )}
          </NavLink>
        ))}
        <button onClick={onMore} className="flex flex-col items-center gap-0.5 py-2 text-[10px] text-muted-foreground">
          <Menu className="size-5" /><span className="font-medium">More</span>
        </button>
      </div>
    </nav>
  )
}

// noModules: the account has no module this build shows (e.g. only the hidden Online Store), so it can open nothing.
function NoAccess({ noModules }: { noModules: boolean }) {
  return (
    <div className="grid min-h-[60vh] place-items-center text-center">
      <div>
        <span className="chrome mx-auto grid size-14 place-items-center rounded-2xl shadow"><Lock className="size-6 text-primary" /></span>
        <h2 className="mt-4 text-lg font-semibold">{noModules ? 'No modules on your account' : 'No access to this module'}</h2>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{noModules ? 'Your account has no modules to open yet' : "The admin hasn't enabled this module for your account"}. Ask the owner to grant access in Users &amp; Access.</p>
      </div>
    </div>
  )
}

export default function AppShell({ children }: { children: ReactNode }) {
  const theme = useStore((s) => s.theme)
  const [cmd, setCmd] = useState(false)
  const [more, setMore] = useState(false)
  const loc = useLocation()
  const user = useCurrentUser()
  // An unknown path shows the dashboard (App's catch-all route), so it gets the dashboard's access check too.
  const current = NAV.find((n) => (n.path === '/' ? loc.pathname === '/' : loc.pathname.startsWith(n.path))) ?? NAV[0]
  const home = NAV.find((n) => user.modules.includes(n.key))

  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark') }, [theme])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'k' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setCmd((o) => !o) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => { window.scrollTo({ top: 0 }) }, [loc.pathname])

  return (
    <div className="min-h-dvh bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-sidebar md:flex">
        <div className="flex h-16 items-center px-5"><Logo /></div>
        <div className="flex-1 overflow-y-auto px-3 py-2"><SideNav /></div>
        {/* {!serverMode && ( // the demo's simulated Shopify store; the real shop's isn't connected
          <div className="m-3 rounded-xl border bg-card p-3 text-xs">
            <div className="flex items-center gap-2"><span className="size-2 animate-pulse rounded-full bg-emerald-500" /><span className="font-medium">Shopify synced (demo)</span></div>
            <p className="mt-1 text-muted-foreground">Master inventory live across store &amp; online.</p>
          </div>
        )} */}
      </aside>

      <div className="md:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur-xl sm:h-16 sm:px-6">
          <div className="md:hidden"><Logo compact /></div>
          <div className="truncate text-sm font-semibold md:hidden">{current?.label}</div>
          <button onClick={() => setCmd(true)} className="ml-auto hidden w-72 items-center gap-2 rounded-lg border bg-card px-3 py-1.5 text-sm text-muted-foreground shadow-sm transition hover:border-primary/40 md:flex">
            <Search className="size-4" />Search anything…<kbd className="ml-auto rounded border bg-muted px-1.5 text-[10px]">⌘K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-1 md:ml-2">
            <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setCmd(true)} aria-label="Search"><Search className="size-4" /></Button>
            <Alerts />
            <ThemeToggle />
            <UserSwitcher />
          </div>
        </header>

        <main className="mx-auto max-w-[1400px] px-4 pb-28 pt-5 sm:px-6 md:pb-10">
          <motion.div key={loc.pathname + user.id} initial={{ opacity: 0, y: 12, filter: 'blur(4px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
            {!user.modules.includes(current.key)
              // Someone without the dashboard (e.g. online-only staff) lands on their first module after login.
              ? (loc.pathname === '/' && home ? <Navigate to={home.path} replace /> : <NoAccess noModules={!home} />)
              : children}
          </motion.div>
        </main>
      </div>

      <MobileNav onMore={() => setMore(true)} />
      <Sheet open={more} onOpenChange={setMore}>
        <SheetContent side="bottom" className="max-h-[80dvh] overflow-y-auto rounded-t-2xl">
          <SheetHeader><SheetTitle className="flex items-center gap-2">All modules <Badge variant="secondary">{user.role}</Badge></SheetTitle></SheetHeader>
          <div className="px-4 pb-6"><SideNav onNavigate={() => setMore(false)} /></div>
        </SheetContent>
      </Sheet>
      <CommandMenu open={cmd} setOpen={setCmd} />
    </div>
  )
}
