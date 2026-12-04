import { useState, type ReactNode } from 'react'
import { /* Link, */ useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  BadgePercent, Calculator, MessageCircle, Moon, Pencil, Plus, Printer, RotateCcw, ScanBarcode, /* ShoppingBag, */ Store, Sun, TriangleAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, spring, stagger } from '@/components/common'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { printHtml } from '@/lib/download'
import { errorMessage, serverMode } from '@/lib/api'
import { useStore } from '@/lib/store'
import { /* fAgo, */ fDateTime, inr } from '@/lib/format'
import type { Offer, Settings } from '@/lib/types'

function Field({ label, id, children, className }: { label: string; id?: string; children: ReactNode; className?: string }) {
  return <div className={`space-y-1.5 ${className ?? ''}`}><Label htmlFor={id}>{label}</Label>{children}</div>
}

function Section({ title, description, children, icon: Icon }: { title: string; description?: string; children: ReactNode; icon?: typeof Store }) {
  return (
    <motion.div variants={stagger.item}>
      <Card className="chrome-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">{Icon && <Icon className="size-4" />}{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </motion.div>
  )
}

function ShopProfile() {
  const settings = useStore((s) => s.settings)
  const updateSettings = useStore((s) => s.updateSettings)
  const [f, setF] = useState<Settings>(settings)
  const text = (k: keyof Settings) => ({ id: `st-${k}`, value: String(f[k]), onChange: (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value })) })
  const num = (k: 'pointsPer100' | 'pointValue' | 'deadStockDays' | 'maxDiscountPct') => ({ id: `st-${k}`, type: 'number', min: 0, step: k === 'pointValue' ? 0.25 : 1, value: f[k], onChange: (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: Number(e.target.value) })) })
  const save = (what: string, keys: (keyof Settings)[]) => updateSettings(Object.fromEntries(keys.map((k) => [k, f[k]]))).then(
    () => toast.success(`${what} saved`),
    (e) => toast.error(`${what} not saved`, { description: errorMessage(e) }),
  )
  return (
    <>
      <Section title="Shop profile" description="Printed on every bill and GST invoice." icon={Store}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Shop name" id="st-shopName"><Input {...text('shopName')} /></Field>
          <Field label="Tagline" id="st-tagline"><Input {...text('tagline')} /></Field>
          <Field label="Address" id="st-address" className="sm:col-span-2"><Textarea rows={2} {...text('address')} /></Field>
          <Field label="State" id="st-state"><Input {...text('state')} /></Field>
          <Field label="GSTIN" id="st-gstin"><Input {...text('gstin')} className="uppercase" maxLength={15} /></Field>
          <Field label="Phone" id="st-phone"><Input {...text('phone')} inputMode="tel" /></Field>
          <Field label="Receipt footer" id="st-receiptFooter" className="sm:col-span-2"><Textarea rows={2} {...text('receiptFooter')} /></Field>
        </div>
        <div className="mt-4 flex justify-end"><Button onClick={() => save('Shop profile', ['shopName', 'tagline', 'address', 'state', 'gstin', 'phone', 'receiptFooter'])}>Save profile</Button></div>
      </Section>
      <Section title="Billing & loyalty" description="How customers earn and redeem points, and when stock counts as dead." icon={Calculator}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Points per ₹100" id="st-pointsPer100"><Input {...num('pointsPer100')} /></Field>
          <Field label="₹ value per point" id="st-pointValue"><Input {...num('pointValue')} /></Field>
          <Field label="Dead stock after (days)" id="st-deadStockDays"><Input {...num('deadStockDays')} /></Field>
          <Field label="Max manual discount (%)" id="st-maxDiscountPct"><Input {...num('maxDiscountPct')} max={100} /></Field>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          A ₹2,000 bill earns {Math.floor(2000 / 100) * f.pointsPer100} points worth {inr(Math.floor(2000 / 100) * f.pointsPer100 * f.pointValue, true)}.
          Cashiers can take up to {f.maxDiscountPct}% off a bill by hand; the owner and managers have no limit.
        </p>
        <div className="mt-4 flex justify-end"><Button onClick={() => save('Billing & loyalty', ['pointsPer100', 'pointValue', 'deadStockDays', 'maxDiscountPct'])}>Save</Button></div>
      </Section>
    </>
  )
}

const BLANK: Offer = { code: '', type: 'percent', value: 10, minBill: 0, active: true, description: '' }

function Offers() {
  const offers = useStore((s) => s.offers)
  const upsertOffer = useStore((s) => s.upsertOffer)
  const [edit, setEdit] = useState<{ o: Offer; isNew: boolean } | null>(null)
  const save = async () => {
    if (!edit) return
    const o = { ...edit.o, code: edit.o.code.trim().toUpperCase() }
    if (!o.code || o.value <= 0) return toast.error('Code and value are required')
    if (edit.isNew && offers.some((x) => x.code === o.code)) return toast.error(`${o.code} already exists`)
    try {
      await upsertOffer(o)
      toast.success(edit.isNew ? `Offer ${o.code} created` : `Offer ${o.code} updated`)
      setEdit(null)
    } catch (e) {
      toast.error('Offer not saved', { description: errorMessage(e) })
    }
  }
  const toggle = (o: Offer, active: boolean) => upsertOffer({ ...o, active }).then(
    () => toast.success(`${o.code} ${active ? 'activated' : 'paused'}`),
    (e) => toast.error('Offer not saved', { description: errorMessage(e) }),
  )
  const set = (patch: Partial<Offer>) => setEdit((e) => e && { ...e, o: { ...e.o, ...patch } })
  return (
    <Section title="Offers & coupons" description="Codes the cashier can apply at billing." icon={BadgePercent}>
      <ul className="divide-y">
        {offers.map((o) => (
          <motion.li layout key={o.code} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2"><span className="font-mono text-sm font-semibold">{o.code}</span>
                <Badge variant="secondary" className="tabular">{o.type === 'percent' ? `${o.value}% off` : `${inr(o.value)} off`}</Badge></p>
              <p className="truncate text-xs text-muted-foreground">{o.description}{o.minBill ? ` · min bill ${inr(o.minBill)}` : ''}</p>
            </div>
            <Button variant="ghost" size="icon" aria-label={`Edit ${o.code}`} onClick={() => setEdit({ o, isNew: false })}><Pencil className="size-4" /></Button>
            <Switch aria-label={`${o.code} active`} checked={o.active} onCheckedChange={(active) => toggle(o, active)} />
          </motion.li>
        ))}
      </ul>
      <Button variant="outline" className="mt-3" onClick={() => setEdit({ o: BLANK, isNew: true })}><Plus className="size-4" />New offer</Button>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{edit?.isNew ? 'New offer' : `Edit ${edit?.o.code}`}</DialogTitle>
            <DialogDescription>Applied automatically when the bill crosses the minimum.</DialogDescription>
          </DialogHeader>
          {edit && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Code" id="of-code"><Input id="of-code" value={edit.o.code} disabled={!edit.isNew} onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/\s/g, '') })} placeholder="ONAM25" className="font-mono" /></Field>
              <Field label="Type">
                <Select value={edit.o.type} onValueChange={(v) => set({ type: v as Offer['type'] })}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="percent">Percent off</SelectItem><SelectItem value="flat">Flat ₹ off</SelectItem></SelectContent>
                </Select>
              </Field>
              <Field label={edit.o.type === 'percent' ? 'Discount %' : 'Discount ₹'} id="of-val"><Input id="of-val" type="number" min={1} value={edit.o.value} onChange={(e) => set({ value: Number(e.target.value) })} /></Field>
              <Field label="Minimum bill (₹)" id="of-min"><Input id="of-min" type="number" min={0} value={edit.o.minBill} onChange={(e) => set({ minBill: Number(e.target.value) })} /></Field>
              <Field label="Description" id="of-desc" className="sm:col-span-2"><Input id="of-desc" value={edit.o.description} onChange={(e) => set({ description: e.target.value })} placeholder="Onam special — 25% off above ₹2,500" /></Field>
              <label className="flex items-center gap-2 text-sm sm:col-span-2"><Switch checked={edit.o.active} onCheckedChange={(active) => set({ active })} />Active</label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
            <Button onClick={save}>Save offer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  )
}

function Device({ icon: Icon, name, status, children }: { icon: typeof Store; name: string; status: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex items-center gap-3">
        <span className="chrome grid size-10 shrink-0 place-items-center rounded-xl shadow-sm"><Icon className="size-5" /></span>
        <p className="flex-1 font-medium">{name}</p>
        <Badge variant="outline" className="border-emerald-500/40 text-emerald-700 dark:text-emerald-400">
          <span className="size-1.5 rounded-full bg-emerald-500" />{status}
        </Badge>
      </div>
      <div className="text-sm text-muted-foreground">{children}</div>
    </div>
  )
}

function Hardware() {
  const settings = useStore((s) => s.settings)
  // const shopify = useStore((s) => s.shopify)
  const [scan, setScan] = useState('')
  const [scanned, setScanned] = useState<string | null>(null)
  // Bills print through the browser's print dialog (owner decision, 2026-11-28: no direct ESC/POS printing).
  const testPrint = () => {
    printHtml(`<div style="width:72mm;font-family:monospace;font-size:12px;padding:4mm;color:#000;text-align:center">
<div style="font-size:16px;font-weight:bold">${settings.shopName.replace(/</g, '&lt;')}</div><div>Printer test slip</div>
<div style="border-top:1px dashed #000;margin:6px 0"></div><div style="text-align:left">80mm receipt<br/>${fDateTime(new Date())}</div>
<div style="border-top:1px dashed #000;margin:6px 0"></div><div>If you can read this, billing is ready ✓</div></div>`)
    toast.success('Test slip sent to printer')
  }
  return (
    <Section title="Hardware & integrations" description="Plug-and-play at the counter, connected online." icon={Printer}>
      <div className="grid gap-3 md:grid-cols-2">
        <Device icon={Printer} name="Thermal printer" status="Ready">
          <p>80mm receipt printer, through the browser's print dialog. Pick it once and the browser remembers.</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={testPrint}><Printer className="size-3.5" />Test print</Button>
        </Device>
        <Device icon={ScanBarcode} name="Barcode scanner" status="Ready">
          <p>USB HID — works as a keyboard, no setup. Scan any tag into the box:</p>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (scan.trim()) { setScanned(scan.trim()); setScan('') } }}>
            <Input value={scan} onChange={(e) => setScan(e.target.value)} placeholder="Click here, then scan" className="font-mono" aria-label="Scanner test" />
          </form>
          {scanned && <motion.p key={scanned} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={spring} className="mt-2 text-foreground">Scanned: <span className="font-mono font-semibold">{scanned}</span></motion.p>}
        </Device>
        {/* {!serverMode && ( // the demo simulates a Shopify store; the real shop's won't be connected (step 16 dropped)
          <Device icon={ShoppingBag} name="Shopify (demo)" status={shopify.connected ? 'Connected' : 'Not connected'}>
            <p>{shopify.storeUrl} · last sync {fAgo(shopify.lastSync)}</p>
            <Button asChild size="sm" variant="outline" className="mt-3"><Link to="/online">Open online store</Link></Button>
          </Device>
        )} */}
        <Device icon={MessageCircle} name="WhatsApp" status="Click-to-chat">
          <p>Bills and offers open WhatsApp with the message ready to send. Free, no Business API account.</p>
        </Device>
        <Device icon={Calculator} name="Accounting export" status="CSV">
          <p>GST tables (GSTR-1) in Finance → GST, and sales reports in Analytics, download as CSV for the accountant.</p>
        </Device>
      </div>
    </Section>
  )
}

function Appearance() {
  const theme = useStore((s) => s.theme)
  const setTheme = useStore((s) => s.setTheme)
  return (
    <Section title="Appearance" icon={theme === 'dark' ? Moon : Sun}>
      <Tabs value={theme} onValueChange={(v) => setTheme(v as 'light' | 'dark')}>
        <TabsList>
          <TabsTrigger value="light"><Sun className="size-4" />Light</TabsTrigger>
          <TabsTrigger value="dark"><Moon className="size-4" />Dark</TabsTrigger>
        </TabsList>
      </Tabs>
    </Section>
  )
}

function DangerZone() {
  const resetDemo = useStore((s) => s.resetDemo)
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  return (
    <motion.div variants={stagger.item}>
      <Card className="border-primary/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-primary"><TriangleAlert className="size-4" />Danger zone</CardTitle>
          <CardDescription>Wipes every bill, return, purchase and change made in this demo and restores the sample shop.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="destructive" onClick={() => setOpen(true)}><RotateCcw className="size-4" />Reset demo data</Button>
        </CardContent>
      </Card>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset demo data?</DialogTitle>
            <DialogDescription>All changes on this device will be lost. This can't be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={() => { resetDemo(); setOpen(false); toast.success('Demo data reset'); navigate('/') }}>Yes, reset</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  )
}

export default function SettingsPage() {
  return (
    <div>
      <PageHeader title="Settings" description="Shop details, loyalty, offers and connected hardware." />
      <motion.div variants={stagger.container} initial="hidden" animate="show" className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <div className="space-y-4"><ShopProfile /></div>
        <div className="space-y-4"><Offers /><Appearance /></div>
        <div className="lg:col-span-2"><Hardware /></div>
        {!serverMode && <div className="lg:col-span-2"><DangerZone /></div>}{/* resets the offline demo only; live data is never wiped from here */}
      </motion.div>
    </div>
  )
}
