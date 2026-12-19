import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { NaeviccWordmark } from './components/NaeviccWordmark.tsx';
import './index.css';

if (import.meta.env.DEV && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      registrations.forEach((registration) => {
        registration.unregister().catch(() => {});
      });
    })
    .catch(() => {});
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Naevicc UI recovery boundary caught error:', error, info);
  }

  private handleResetAndReload = () => {
    try {
      localStorage.removeItem('potential_key_profile_v2');
      localStorage.removeItem('pointen_notifications_v1');
      localStorage.removeItem('pointen_arc_vault_v1');
      localStorage.removeItem('naevicc_notifications_v1');
      localStorage.removeItem('naevicc_arc_vault_v1');
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FCF8F2] text-[#241F19] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl border border-[#E6DAC8] bg-[#FFFFFF] p-6 shadow-sm text-center space-y-4">
            <p className="text-xs font-semibold tracking-[0.2em] text-[#241F19]">
              <NaeviccWordmark />
            </p>
            <h1 className="text-xl font-bold text-[#241F19]">
              Tampilan perlu dimuat ulang
            </h1>
            <p className="text-sm text-[#5C5243] leading-relaxed">
              Ada data lokal lama atau cache browser yang belum selaras. Muat ulang halaman untuk memulihkan tampilan.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2 justify-center">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2.5 rounded-xl border border-[#E6DAC8] bg-[#FFFFFF] text-sm font-semibold text-[#241F19] hover:bg-[#F4EBDD] cursor-pointer"
              >
                Muat Ulang
              </button>
              <button
                type="button"
                onClick={this.handleResetAndReload}
                className="px-4 py-2.5 rounded-xl bg-[#C4AC82] text-[#241F19] text-sm font-semibold hover:bg-[#AD9468] cursor-pointer"
              >
                Bersihkan Cache Lokal
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
