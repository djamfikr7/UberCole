'use client';

import dynamic from 'next/dynamic';

const DispatchMap = dynamic(() => import('@/components/dispatch-map').then((m) => m.DispatchMap), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-screen text-slate-400">Loading map…</div>,
});

const ActiveRides = dynamic(() => import('@/components/active-rides-panel').then((m) => m.ActiveRidesPanel), {
  ssr: false,
});

export default function DispatchDashboard() {
  return (
    <main className="relative h-screen w-screen overflow-hidden">
      <DispatchMap />
      <aside className="absolute top-4 right-4 w-80 bg-slate-800/95 backdrop-blur rounded-lg border border-slate-700 shadow-xl">
        <h2 className="p-4 border-b border-slate-700 font-semibold">Active Rides</h2>
        <ActiveRides />
      </aside>
      <header className="absolute top-4 left-4 px-4 py-2 bg-slate-800/95 backdrop-blur rounded-lg border border-slate-700">
        <h1 className="font-bold">UberCole Dispatcher</h1>
        <p className="text-xs text-slate-400">Live fleet console</p>
      </header>
    </main>
  );
}
