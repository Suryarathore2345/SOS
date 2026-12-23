import { useRegisterSW } from 'virtual:pwa-register/react';

export function PwaStatus() {
  const { offlineReady: [offlineReady, setOfflineReady], needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW();
  if (!offlineReady && !needRefresh) return null;
  const close = () => { setOfflineReady(false); setNeedRefresh(false); };
  return (
    <div role="status" className="fixed inset-x-4 top-[calc(env(safe-area-inset-top)+0.75rem)] z-50 mx-auto max-w-md rounded-2xl border border-line bg-surface p-4 shadow-lg">
      <p className="text-sm">{needRefresh ? 'A new version of SOS is ready.' : 'SOS is ready to use offline.'}</p>
      <div className="mt-3 flex gap-2">
        {needRefresh && <button type="button" onClick={() => updateServiceWorker(true)} className="h-11 rounded-xl bg-primary px-4 text-sm font-medium text-on-primary">Update now</button>}
        <button type="button" onClick={close} className="h-11 rounded-xl px-4 text-sm text-ink-muted hover:bg-surface-2">{needRefresh ? 'Later' : 'Got it'}</button>
      </div>
    </div>
  );
}
