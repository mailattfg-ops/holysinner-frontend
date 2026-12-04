import {
  BarChart3, Boxes, Barcode, Crown, LayoutDashboard, Plane, ReceiptText, Settings, /* ShoppingBag, */ Store,
  Undo2, Users, UserCog, Wallet,
} from 'lucide-react'
import type { ModuleKey } from './types'

export interface NavItem { key: ModuleKey; label: string; path: string; icon: typeof Store; group: string }

export const NAV: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', path: '/', icon: LayoutDashboard, group: 'Overview' },
  { key: 'analytics', label: 'Analytics', path: '/analytics', icon: BarChart3, group: 'Overview' },
  { key: 'investors', label: 'Investors', path: '/investors', icon: Crown, group: 'Overview' },
  { key: 'pos', label: 'POS Billing', path: '/pos', icon: ReceiptText, group: 'Sales' },
  { key: 'returns', label: 'Returns', path: '/returns', icon: Undo2, group: 'Sales' },
  { key: 'customers', label: 'Customers', path: '/customers', icon: Users, group: 'Sales' },
  // { key: 'online', label: 'Online Store', path: '/online', icon: ShoppingBag, group: 'Sales' },
  { key: 'inventory', label: 'Inventory', path: '/inventory', icon: Boxes, group: 'Stock' },
  { key: 'barcodes', label: 'Barcodes', path: '/barcodes', icon: Barcode, group: 'Stock' },
  { key: 'purchases', label: 'Purchases', path: '/purchases', icon: Store, group: 'Stock' },
  { key: 'trips', label: 'Buying Trips', path: '/trips', icon: Plane, group: 'Stock' },
  { key: 'finance', label: 'Finance', path: '/finance', icon: Wallet, group: 'Admin' },
  { key: 'users', label: 'Users & Access', path: '/users', icon: UserCog, group: 'Admin' },
  { key: 'settings', label: 'Settings', path: '/settings', icon: Settings, group: 'Admin' },
]

// mobile bottom bar priority
export const MOBILE_PRIORITY: ModuleKey[] = ['dashboard', 'pos', 'investors', 'inventory', 'analytics', 'purchases', 'trips', 'customers']
