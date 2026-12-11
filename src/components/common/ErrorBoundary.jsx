import { Component } from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import Button from '../ui/Button';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isAdmin =
      typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');

    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-6 text-text">
        <div className="w-full max-w-md rounded-lg border border-border bg-surface p-6 text-center shadow-[var(--shadow-md)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger/12 text-danger">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-text">Something went wrong</h1>
          <p className="mt-1 text-xs text-muted">{this.state.errorMessage}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => window.location.reload()}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reload
            </Button>
            <Button
              size="sm"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.href = isAdmin ? '/admin/dashboard' : '/filer/dashboard';
              }}
            >
              <Home className="h-3.5 w-3.5" />
              Go to dashboard
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
