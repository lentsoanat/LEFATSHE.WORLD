import { Component, type ErrorInfo, type ReactNode } from 'react';

interface PanelErrorBoundaryProps {
  title?: string;
  resetKey?: string;
  children: ReactNode;
}

interface PanelErrorBoundaryState {
  error: Error | null;
}

/** Keeps a failed panel from blanking the rest of the atlas. */
export class PanelErrorBoundary extends Component<PanelErrorBoundaryProps, PanelErrorBoundaryState> {
  state: PanelErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): PanelErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[LEFATSHE panel]', this.props.title ?? 'panel', error, info.componentStack);
  }

  componentDidUpdate(prev: PanelErrorBoundaryProps) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        role="alert"
        data-testid="panel-error-card"
        className="m-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-slate-900 dark:text-slate-100"
      >
        <h2 className="font-display text-sm font-semibold">
          {this.props.title ? `${this.props.title} hit a problem` : 'This panel hit a problem'}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          The rest of the atlas is still open. You can retry this view.
        </p>
        <button
          type="button"
          data-testid="panel-error-retry"
          onClick={() => this.setState({ error: null })}
          className="mt-3 rounded-lg border border-slate-900/15 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
        >
          Retry
        </button>
      </div>
    );
  }
}
