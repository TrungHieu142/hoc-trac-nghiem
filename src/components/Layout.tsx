import { NavLink, Outlet } from 'react-router-dom';
import { BookOpen, ChartColumn, FileInput, ListChecks, Settings, type LucideIcon } from 'lucide-react';

const NAV: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Học', icon: BookOpen },
  { to: '/import', label: 'Nhập', icon: FileInput },
  { to: '/questions', label: 'Câu hỏi', icon: ListChecks },
  { to: '/stats', label: 'Thống kê', icon: ChartColumn },
  { to: '/settings', label: 'Cài đặt', icon: Settings },
];

export function Layout() {
  return (
    <div className="min-h-dvh pb-20 md:pb-0">
      <header className="sticky top-0 z-30 border-b-2 bg-slate-50/90 backdrop-blur dark:bg-slate-950/90">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <NavLink to="/" className="flex items-center gap-2 text-xl">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-8 -rotate-6" />
            <span className="sk-hl whitespace-nowrap font-bold">Học Trắc Nghiệm</span>
          </NavLink>
          <nav className="hidden gap-0.5 md:flex lg:gap-1">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) =>
                  `inline-flex items-center whitespace-nowrap rounded-lg px-2.5 py-1.5 text-base lg:px-3 lg:text-lg ${isActive ? 'bg-white ring-1 -rotate-1 text-indigo-700 dark:bg-slate-800 dark:text-indigo-300' : 'text-slate-600 hover:bg-[var(--hl-soft)] dark:text-slate-400'}`
                }
              >
                <n.icon className="mr-1.5 size-5" />
                {n.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-5">
        <Outlet />
      </main>
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t-2 bg-slate-50/95 backdrop-blur md:hidden dark:bg-slate-950/95">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.to === '/'}
            className={({ isActive }) =>
              `flex min-h-14 flex-col items-center justify-center gap-0.5 text-[13px] ${isActive ? 'text-indigo-700 dark:text-indigo-300 [&>svg]:-rotate-6 [&>svg]:scale-110 [&>span]:bg-[var(--hl-soft)] [&>span]:px-1 [&>span]:rounded-sm' : 'text-slate-500'}`
            }
          >
            <n.icon className="size-6" />
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
