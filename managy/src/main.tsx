import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import './index.css';
import { Spinner, usePath } from './ui';

const Observer = lazy(() => import('./observer/Observer'));
const Invite = lazy(() => import('./pub/Invite'));
const Join = lazy(() => import('./pub/Join'));
const Privacy = lazy(() => import('./pub/Privacy'));
const Admin = lazy(() => import('./admin/Admin'));
const CoachApp = lazy(() => import('./coach/App'));
const Setup = lazy(() => import('./pub/Setup'));

function Root() {
  const [path, go] = usePath();
  const seg = path.split('/').filter(Boolean);
  let page;
  if (seg[0] === 'o' && seg[1]) page = <Observer token={seg[1]} />;
  else if (seg[0] === 'i' && seg[1]) page = <Invite token={seg[1]} go={go} />;
  else if (seg[0] === 'invitation' && seg[1]) page = <Join token={seg[1]} go={go} />;
  else if (seg[0] === 'decouvrir') page = <Join token={null} go={go} />;
  else if (seg[0] === 'confidentialite') page = <Privacy go={go} />;
  else if (seg[0] === 'installer') page = <Setup go={go} />;
  else if (seg[0] === 'admin') page = <Admin go={go} />;
  else page = <CoachApp path={path} go={go} />;
  return <Suspense fallback={<Spinner />}>{page}</Suspense>;
}
createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>);

// Service worker : l'application reste utilisable sans réseau une fois ouverte.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  addEventListener('load', async () => {
    try {
      await navigator.serviceWorker.register('/sw.js');
      const reg = await navigator.serviceWorker.ready;
      // Les fichiers déjà chargés avant l'activation sont confiés au cache.
      const urls = [location.pathname, ...performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin) && !u.includes('/api/'))];
      reg.active?.postMessage({ type: 'cache', urls });
    } catch { /* sans service worker, l'application fonctionne en ligne */ }
  });
}
