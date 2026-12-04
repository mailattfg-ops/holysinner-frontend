import { useEffect, useRef, useState } from 'react'
import { Camera } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { beep } from './beep'

// Reads product barcodes from the camera. Uses the browser's own BarcodeDetector where it exists (Android Chrome);
// elsewhere (iPhone Safari, desktop browsers) ZXing, loaded only when the camera opens. Needs https or localhost.
type Stop = () => void
type ReadCode = (code: string) => void
type OnCode = (code: string) => boolean // true when the item went on the bill
interface Detector { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
interface DetectorClass { new (opts: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> }

const FORMATS = ['ean_13', 'code_128'] // our labels are EAN-13; Code 128 covers supplier tags
// The same code must be out of view this long before it counts again. Readers miss frames while a label is held
// still, so a short gap re-added it; for a 2nd piece, move the camera away and back.
const REPEAT_MS = 2500

// `live` is false once the dialog closed (or React re-ran the effect): a late start must not grab the video
// element from the newer one, or that one's play() is interrupted and the scanner reports a broken camera.
async function startNative(video: HTMLVideoElement, onCode: ReadCode, live: () => boolean): Promise<Stop | null> {
  const Native = (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector
  if (!Native || !(await Native.getSupportedFormats()).includes('ean_13')) return null
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
  let running = true
  const stop = () => { running = false; stream.getTracks().forEach((t) => t.stop()) }
  if (!live()) return stop
  video.srcObject = stream
  try {
    await video.play()
  } catch (e) {
    stop() // e.g. the dialog closed mid-start: the camera was already on, so switch it off before giving up
    throw e
  }
  const detector = new Native({ formats: FORMATS })
  const tick = async () => {
    if (!running) return
    const [hit] = await detector.detect(video).catch(() => [])
    if (hit) onCode(hit.rawValue)
    setTimeout(tick, 150)
  }
  void tick()
  return stop
}

async function startZxing(video: HTMLVideoElement, onCode: ReadCode, live: () => boolean): Promise<Stop> {
  const { BrowserMultiFormatOneDReader } = await import('@zxing/browser')
  if (!live()) return () => {} // stopping a late reader would clear the video the current one is using
  const controls = await new BrowserMultiFormatOneDReader().decodeFromConstraints(
    { video: { facingMode: 'environment' } }, video, (result) => { if (result) onCode(result.getText()) },
  )
  return () => controls.stop()
}

const cameraError = (e: unknown) => {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError') return 'Camera permission was refused. Allow the camera for this site in the browser settings.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera found on this device.'
  if (name === 'NotReadableError') return 'The camera is in use by another app.'
  return `The camera could not be started${name ? ` (${name})` : ''}.` // the name helps when someone reports it
}

// Stays open for several items: each new code is passed on; close it when done.
export function CameraScan({ open, onOpenChange, onCode }: { open: boolean; onOpenChange: (o: boolean) => void; onCode: OnCode }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Camera className="size-4" />Scan with camera</DialogTitle>
          <DialogDescription>Point the camera at the barcode label. Each item is added to the bill as it's read.</DialogDescription>
        </DialogHeader>
        <Viewfinder onCode={onCode} />
        <Button variant="outline" onClick={() => onOpenChange(false)}>Done</Button>
      </DialogContent>
    </Dialog>
  )
}

// Mounted only while the dialog shows (its content renders a pass after the dialog opens), so the camera starts
// once the <video> exists and stops when the dialog closes.
function Viewfinder({ onCode }: { onCode: OnCode }) {
  const video = useRef<HTMLVideoElement>(null)
  const latest = useRef(onCode)
  const [status, setStatus] = useState<{ error?: string; added?: string }>({})
  useEffect(() => { latest.current = onCode })

  useEffect(() => {
    let stop: Stop | undefined
    let cancelled = false
    let seen = { code: '', at: 0 }
    const handle = (code: string) => {
      if (cancelled) return // a reader still winding down must not add items
      const now = Date.now()
      const again = code === seen.code && now - seen.at < REPEAT_MS
      seen = { code, at: now } // a label held in view keeps refreshing this, so it's added once
      if (again) return
      if (!latest.current(code)) return // not on the bill (unknown code): the toast says why, no beep
      beep()
      navigator.vibrate?.(60)
      setStatus({ added: code })
    }
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('The camera needs a secure (https) connection.', 'InsecureError')
      const el = video.current!
      const live = () => !cancelled
      return (await startNative(el, handle, live)) ?? (await startZxing(el, handle, live))
    }
    start().then(
      (s) => { if (cancelled) s(); else stop = s },
      (e) => !cancelled && setStatus({ error: e instanceof DOMException && e.name === 'InsecureError' ? e.message : cameraError(e) }),
    )
    return () => { cancelled = true; stop?.() }
  }, [])

  return (
    <>
      <div className="relative overflow-hidden rounded-xl bg-black">
        <video ref={video} muted playsInline className="aspect-[4/3] w-full object-cover" aria-label="Camera preview" />
        <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 rounded bg-primary/80 shadow-[0_0_12px] shadow-primary" />
      </div>
      <p role="status" className={status.error ? 'text-sm text-destructive' : 'tabular text-sm text-muted-foreground'}>
        {status.error ?? (status.added ? `Added ${status.added} · move the camera away to scan it again` : 'Looking for a barcode…')}
      </p>
    </>
  )
}
