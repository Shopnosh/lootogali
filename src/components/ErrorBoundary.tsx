import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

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
    let message = 'Something went wrong while rendering LootoGali.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) message = parsed.error;
    } catch {
      if (error.message) message = error.message;
    }
    return { hasError: true, message };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('LootoGali ErrorBoundary:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B1518] text-[#F4F1EA] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#122126] border border-white/10 rounded-2xl p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h2 className="font-display text-xl font-bold">LootoGali Recovery Mode</h2>
            <p className="text-sm text-[#94A8AD] break-words">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#F0B429] text-[#0B1518] font-semibold text-sm hover:bg-[#F5C54E] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
