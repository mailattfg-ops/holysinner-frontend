# Holysinner ERP — build brief for module agents

Demo ERP for "Holysinner", a clothing & footwear shop in Kochi, Kerala (India, ₹, GST). Front-end only, no backend/auth.
Stack: Vite + React 19 + TS, Tailwind v4, shadcn/ui (radix-nova style, components in src/components/ui — add more with
`npx shadcn@latest add -y <name>` if needed), motion (`import { motion } from 'motion/react'`), Recharts via shadcn
`ChartContainer` (src/components/ui/chart.tsx), lucide-react icons, sonner toasts (`import { toast } from 'sonner'`),
date-fns, react-router-dom v7, zustand.

## Read these first (do NOT edit them; they are shared contracts)
- src/lib/types.ts — data model
- src/lib/store.ts — `useStore` zustand store with all data + actions; helpers `saleNet`, `profitAndLoss`, `tripCost`,
  `lastSoldByProduct`, `useCurrentUser`, `variantMap`, `productMap`
- src/lib/billing.ts — `computeBill`, `gstRateFor`, `splitProfit`, `pointsEarned`
- src/lib/format.ts — `inr`, `inrShort` (₹1.2 L / ₹1.52 Cr), `num`, `fDate`, `fDateTime`, `fAgo`
- src/components/common.tsx — `PageHeader`, `StatCard` (animated count-up), `AnimatedNumber`, `ProductThumb`,
  `BarcodeSvg`, `EmptyState`, `stagger`, `spring`
- src/components/AppShell.tsx — exports `Avatar`
- src/index.css — theme tokens + utilities: `.chrome` (brushed silver bg), `.chrome-border`, `.chrome-text`, `.tabular`

If you truly need a store mutation that doesn't exist, do it from your page with `useStore.setState(...)` — don't edit store.ts.
Select store slices narrowly (`useStore(s => s.sales)`) and derive with `useMemo`; never return new objects/arrays from a
selector (causes infinite re-render loops with zustand v5).

## Design rules
- Colours: red (primary), off-white background, chrome (silver gradients via `.chrome`), black. Light + dark mode must both
  look right — use tokens (bg-card, text-muted-foreground, bg-primary, border) not hard-coded colours. Charts use
  `var(--chart-1)`..`var(--chart-5)` (chart-1 is the brand red).
- Neat & clean, generous whitespace, rounded-xl cards, subtle shadows. Numbers use `.tabular`.
- Animations fluid: motion springs (`spring` from common), staggered entrances (`stagger`), `layout` animations for lists,
  AnimatePresence for add/remove. Keep it tasteful, not bouncy-silly.
- MOBILE FIRST: investors use phones. Every page must work at 375px wide with no horizontal page scroll. Wide tables:
  wrap in `overflow-x-auto` or render as stacked cards on small screens (`hidden md:table` / `md:hidden` card list).
  The page sits inside a shell with a bottom nav on mobile (already padded).
- Use realistic copy (Indian retail context). The demo is for a client pitch: every module should look complete and
  "do something" when clicked (mutate store + toast), even if simplified. Mark deliberate demo simplifications with a
  `ponytail:` comment.
- Each page file default-exports its component. Keep files reasonably sized; split into src/components/<area>/*.tsx if big.

## Rules
- Edit ONLY the files assigned to you (plus new files under src/components/<your-area>/).
- Dev server already running at http://localhost:5180 — don't start another. Don't use the browser; the lead tests visually.
- Finish by running `npx tsc -b` from /Users/nxhyn/codes/saleserp and fix all errors in your files. Don't git commit.
- Report: what you built (short), any store actions you wished existed, any known gaps.
