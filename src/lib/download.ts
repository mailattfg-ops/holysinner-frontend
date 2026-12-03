// Files from the browser: print a block of HTML, or save rows (header row first) as a CSV that Excel opens.

export function printHtml(html: string) {
  // own throwaway node: never touch a React-managed #print-root (POS/Barcodes render their own)
  const root = document.createElement('div')
  root.id = 'print-root'
  root.innerHTML = html
  document.body.appendChild(root)
  window.print()
  root.remove()
}

export function downloadCsv(filename: string, rows: unknown[][]) {
  const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = rows.map((row) => row.map(cell).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  a.click()
  URL.revokeObjectURL(url)
}
