import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Enable instant offline caching & auto-updates for the PWA
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(<App />);
