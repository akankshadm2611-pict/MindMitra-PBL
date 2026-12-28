import React from 'react';
import { LotusMark } from './LotusMark';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Something unexpected happened.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F4EC] px-6 text-center text-[#1E1B18]">
          <LotusMark className="mb-4 h-14 w-14" />
          <h1 className="font-serif text-2xl font-medium">MindMitra paused for a moment</h1>
          <p className="mt-2 max-w-md text-sm text-[#574F46]">
            We hit an unexpected issue while loading your experience. Please reload the page to try again.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 rounded-full bg-[#C86D51] px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#B35A3F]"
          >
            Reload MindMitra
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
