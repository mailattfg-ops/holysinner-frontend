import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

// Renders `children` into <div id="print-root"> (index.css hides everything else in @media print).
// Portalled to <body> so it escapes the shell's transformed/filtered wrappers.
export function PrintRoot({ children, thermal }: { children: ReactNode; thermal?: boolean }) {
  return createPortal(
    <div id="print-root" className="hidden bg-white text-black print:block">
      <style>{thermal ? '@page { size: 80mm auto; margin: 0 }' : '@page { size: A4; margin: 10mm }'}</style>
      {children}
    </div>,
    document.body,
  )
}

// const [job, print] = usePrint<'receipt' | 'a4'>(); render <PrintRoot>{job === ...}</PrintRoot>; print('receipt')
export function usePrint<T extends string>() {
  const [job, setJob] = useState<T | null>(null)
  useEffect(() => {
    if (!job) return
    const t = setTimeout(() => { window.print(); setJob(null) }, 80) // let the portal + barcode svg paint first
    return () => clearTimeout(t)
  }, [job])
  return [job, setJob] as const
}
