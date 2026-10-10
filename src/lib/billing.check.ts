// Run: node --experimental-strip-types src/lib/billing.check.ts
import assert from 'node:assert/strict'
import { computeBill, ean13, gstRateFor, splitProfit } from './billing.ts'

assert.equal(gstRateFor(2500), 5)
assert.equal(gstRateFor(2501), 18)

// ₹1050 incl 5% → taxable 1000, tax 50 split CGST/SGST
const a = computeBill([{ price: 1050, qty: 1, gstRate: 5 }])
assert.equal(a.taxable, 1000); assert.equal(a.cgst, 25); assert.equal(a.sgst, 25); assert.equal(a.total, 1050)

// 10% offer on ₹2100 (two 5% items) → 1890, tax backed out of discounted amount
const b = computeBill([{ price: 1050, qty: 2, gstRate: 5 }], {
  offer: { code: 'X', type: 'percent', value: 10, minBill: 0, active: true, description: '' },
})
assert.equal(b.offerDiscount, 210); assert.equal(b.total, 1890); assert.equal(b.taxTotal, 90)

// inter-state → IGST only; mixed slabs
const c = computeBill([{ price: 1050, qty: 1, gstRate: 5 }, { price: 3540, qty: 1, gstRate: 18 }], { interState: true })
assert.equal(c.igst, 590); assert.equal(c.cgst, 0); assert.equal(c.total, 4590)

// offer below minBill ignored; discounts never exceed subtotal
const d = computeBill([{ price: 500, qty: 1, gstRate: 5 }], {
  offer: { code: 'Y', type: 'flat', value: 300, minBill: 1000, active: true, description: '' },
  manualDiscount: 9999,
})
assert.equal(d.offerDiscount, 0); assert.equal(d.total, 0)

// profit split always sums to net
const s = splitProfit(100000.01, [{ id: 'a', sharePct: 50 }, { id: 'b', sharePct: 30 }, { id: 'c', sharePct: 20 }])
assert.deepEqual(s.map((x) => x.amount), [50000.01, 30000, 20000])
assert.equal(Math.round(s.reduce((t, x) => t + x.amount, 0) * 100), 10000001)

assert.equal(ean13('400638133393'), '4006381333931') // Wikipedia EAN-13 example
console.log('billing checks ok')
