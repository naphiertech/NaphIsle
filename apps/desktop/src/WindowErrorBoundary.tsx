import React from "react";

interface State {
  error: Error | null;
}

export class WindowErrorBoundary extends React.Component<
  { title: string; children: React.ReactNode },
  State
> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center gap-2 bg-[#0e0e10] p-6 text-center text-[#f5f5f5]">
          <h1 className="text-sm font-semibold">{this.props.title} failed to render</h1>
          <pre className="max-w-lg overflow-auto rounded-lg bg-white/5 p-3 text-left text-xs text-[#ff7b72]">
            {this.state.error.message}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}
