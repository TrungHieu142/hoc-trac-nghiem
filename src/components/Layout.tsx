import { NavLink, Outlet } from 'react-router-dom';

const NAV = [
  { to: '/', label: 'Học', icon: 'M12 6.25v13m0-13C10.83 5.48 9.25 5 7.5 5S4.17 5.48 3 6.25v13C4.17 18.48 5.75 18 7.5 18s3.33.48 4.5 1.25m0-13C13.17 5.48 14.75 5 16.5 5s3.33.48 4.5 1.25v13C19.83 18.48 18.25 18 16.5 18s-3.33.48-4.5 1.25' },
  { to: '/import', label: 'Nhập', icon: 'M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M12 4v12m0 0l-4-4m4 4l4-4' },
  { to: '/questions', label: 'Câu hỏi', icon: 'M4 6h16M4 12h16M4 18h10' },
  { to: '/stats', label: 'Thống kê', icon: 'M4 20V10m6 10V4m6 16v-7m4 7H2' },
  { to: '/settings', label: 'Cài đặt', icon: 'M12 15a3 3 0 100-6 3 3 0 000 6zm7.4-3a7.4 7.4 0 00-.1-1.2l2-1.6-2-3.4-2.4 1a7.3 7.3 0 00-2-1.2L14.5 3h-5l-.4 2.6a7.3 7.3 0 00-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 000 2.4l-2 1.6 2 3.4 2.4-1a7.3 7.3 0 002 1.2l.4 2.6h5l.4-2.6a7.3 7.3 0 002-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z' },
];

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="size-6" aria-hidden>
      <path d={d} />
    </svg>
  );
}

export function Layout() {
  return (
    <div className="min-h-dvh pb-20 md:pb-0">
      <header className="sticky top-0 z-30 border-b-2 bg-slate-50/90 backdrop-blur dark:bg-slate-950/90">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <NavLink to="/" className="flex items-center gap-2 text-xl">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-8 -rotate-6" />
            <span className="sk-hl font-bold">Học Trắc Nghiệm</span>
          </NavLink>
          <nav className="hidden gap-1 md:flex">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-lg ${isActive ? 'bg-white ring-1 -rotate-1 text-indigo-700 dark:bg-slate-800 dark:text-indigo-300' : 'text-slate-600 hover:bg-[var(--hl-soft)] dark:text-slate-400'}`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-5">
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
            <Icon d={n.icon} />
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
