// A till-style beep through Web Audio (no sound file). Phones only play audio started from a tap, so the camera
// button primes it; each beep reuses that context.
let audio: AudioContext | undefined
export function primeBeep() {
  audio ??= new AudioContext()
  void audio.resume()
}
export function beep() {
  if (!audio) return
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.frequency.value = 1800
  gain.gain.setValueAtTime(0.2, audio.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.12)
  osc.connect(gain).connect(audio.destination)
  osc.start()
  osc.stop(audio.currentTime + 0.12)
}
