import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    const raw = error.message || '';
    const isQuota = raw.toLowerCase().includes('quota exceeded');
    return {
      hasError: true,
      message: isQuota
        ? 'Daily cloud storage limit reached. Your quota resets at midnight Pacific time.'
        : 'Something quiet went wrong while loading this view. You can safely refresh and try again.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Hearth UI error boundary:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF5EF] text-[#2E231D] flex items-center justify-center px-6">
          <div className="max-w-md w-full bg-[#FCF9F5] border border-[#E3D5C5] rounded-2xl p-8">
            <h1 className="font-display text-2xl font-medium tracking-tight mb-3">
              A brief pause
            </h1>
            <p className="text-[15px] leading-relaxed text-[#6E5A4E] mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-[#B85D43] hover:bg-[#9F4C35] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
