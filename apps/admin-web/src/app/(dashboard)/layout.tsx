import { Sidebar, Topbar } from '@/components/sidebar';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <main className="flex max-h-screen flex-1 flex-col overflow-y-auto">
        <Topbar title="Dashboard" />
        <div className="flex-1">{children}</div>
      </main>
    </div>
  );
}
