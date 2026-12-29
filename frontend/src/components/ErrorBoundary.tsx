import { Component, type ErrorInfo, type ReactNode } from 'react'

interface State {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI ErrorBoundary caught:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F6F1EC] p-6">
          <div className="max-w-md rounded-lg border border-[#DECFC2] bg-white p-6 text-center shadow-xs">
            <h2 className="text-lg font-semibold text-[#241712]">Something went wrong</h2>
            <p className="mt-2 text-sm text-[#5C453B]">{this.state.message || 'An unexpected interface error occurred.'}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 rounded-md bg-[#9E2A2B] px-4 py-2 text-sm font-medium text-white hover:bg-[#7E1F20]"
            >
              Reload Page
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
