import { Sidebar, Topbar } from '@/components/sidebar';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900">
      <Sidebar />
      <main className="flex-1 flex flex-col max-h-screen overflow-y-auto">
        <Topbar title="Dashboard" />
        <div className="p-6">{children}</div>
      </main>
    </div>
  );
}
