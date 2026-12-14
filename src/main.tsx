import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    gm_authFailure?: () => void;
    __GMP_QUOTA_ERROR__?: { type: string; message: string } | null;
  }
}

const emitMapsQuotaEvent = (type: string, message: string) => {
  window.__GMP_QUOTA_ERROR__ = { type, message };
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { type, message } }));
};

window.gm_authFailure = () => {
  emitMapsQuotaEvent(
    'gm_authFailure',
    'Error de autenticación o cuota excedida en Google Maps Platform.'
  );
};

const origError = console.error;
console.error = (...args: unknown[]) => {
  const msg = args.map((a) => (typeof a === 'string' ? a : String(a ?? ''))).join(' ');
  if (
    /OverQuotaMapError|QuotaExceededError|BillingNotEnabledMapError|ApiTargetBlockedMapError|RefererNotAllowedMapError/i.test(
      msg
    )
  ) {
    emitMapsQuotaEvent('ConsoleQuotaError', msg);
  }
  origError.apply(console, args);
};

createRoot(document.getElementById('root')!).render(<App />);
