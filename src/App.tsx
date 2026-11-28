import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import AppShell from '@/components/AppShell'
import { SessionGate } from '@/components/auth/SessionGate'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'

const pages = {
  '/': lazy(() => import('@/pages/Dashboard')),
  '/analytics': lazy(() => import('@/pages/Analytics')),
  '/investors': lazy(() => import('@/pages/Investors')),
  '/pos': lazy(() => import('@/pages/Pos')),
  '/returns': lazy(() => import('@/pages/Returns')),
  '/customers': lazy(() => import('@/pages/Customers')),
  '/online': lazy(() => import('@/pages/Online')),
  '/inventory': lazy(() => import('@/pages/Inventory')),
  '/barcodes': lazy(() => import('@/pages/Barcodes')),
  '/purchases': lazy(() => import('@/pages/Purchases')),
  '/trips': lazy(() => import('@/pages/Trips')),
  '/finance': lazy(() => import('@/pages/Finance')),
  '/users': lazy(() => import('@/pages/Users')),
  '/settings': lazy(() => import('@/pages/Settings')),
}

const Dashboard = pages['/']

export default function App() {
  return (
    <BrowserRouter>
      <TooltipProvider>
        <SessionGate>
          <AppShell>
            <Suspense fallback={<div className="h-[60vh]" />}>
              <Routes>
                {Object.entries(pages).map(([path, Page]) => <Route key={path} path={path} element={<Page />} />)}
                <Route path="*" element={<Dashboard />} />
              </Routes>
            </Suspense>
          </AppShell>
        </SessionGate>
        <Toaster position="top-center" richColors />
      </TooltipProvider>
    </BrowserRouter>
  )
}
