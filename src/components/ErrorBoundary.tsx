import { Component, type ReactNode } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'

// A crash on one screen, or a page file that's gone after a deploy, shows this instead of a blank app.
// Keyed by the route where it wraps the pages, so moving to another page from the sidebar starts afresh.
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="mx-auto flex max-w-sm flex-col items-center gap-3 px-4 py-16 text-center">
        <TriangleAlert className="size-8 text-amber-500" />
        <h2 className="text-lg font-semibold">This screen hit a problem</h2>
        <p className="text-sm text-muted-foreground">Everything already saved is safe. Reloading usually fixes it, for example after the app was updated.</p>
        <Button onClick={() => location.reload()}>Reload</Button>
      </div>
    )
  }
}
