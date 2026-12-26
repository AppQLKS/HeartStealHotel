import { NavLink, Outlet } from 'react-router';
import type { Department } from '../api';
import { useAuth, useStaff } from '../auth';
import { LanguageSwitch, useI18n } from '../i18n';
import type { MessageKey } from '../locales';
import { Icon, initials } from './ui';

interface NavItem {
  to: string;
  label: MessageKey;
  icon: string;
  /** Bộ phận thấy mục này; bỏ trống = mọi bộ phận. */
  roles?: Department[];
}

// Menu theo vai trò (RBAC phía giao diện; server vẫn kiểm tra quyền ở từng API)
export const NAV: NavItem[] = [
  { to: '/rooms', label: 'nav.rooms', icon: 'grid_view' },
  { to: '/kitchen', label: 'nav.kitchen', icon: 'restaurant', roles: ['KITCHEN', 'RECEPTION', 'MANAGER'] },
  { to: '/menu', label: 'nav.menu', icon: 'menu_book', roles: ['MANAGER', 'RECEPTION'] },
  { to: '/housekeeping', label: 'nav.housekeeping', icon: 'cleaning_services', roles: ['HOUSEKEEPING', 'RECEPTION', 'MANAGER'] },
  { to: '/knowledge', label: 'nav.knowledge', icon: 'auto_awesome', roles: ['MANAGER'] },
  { to: '/analytics', label: 'nav.analytics', icon: 'bar_chart', roles: ['MANAGER'] },
  { to: '/staff', label: 'nav.staff', icon: 'badge', roles: ['MANAGER'] },
];

export default function Layout() {
  const staff = useStaff();
  const { logout } = useAuth();
  const { t, dept, fmtDate } = useI18n();
  const role = dept(staff.department);
  const nav = NAV.filter((item) => !item.roles || item.roles.includes(staff.department));

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface">
      {/* Sidebar cố định cao bằng màn hình: nút đăng xuất luôn ở đáy */}
      <aside className="w-full lg:w-72 shrink-0 bg-sidebar-surface text-on-brand-slate flex flex-col justify-between lg:sticky lg:top-0 lg:h-screen border-b lg:border-b-0 lg:border-r border-sidebar-active">
        <div className="p-gutter-xl flex flex-col gap-section min-h-0 lg:overflow-y-auto">
          <div className="flex items-center gap-gutter-md">
            <div className="w-9 h-9 rounded bg-primary flex items-center justify-center shrink-0">
              <Icon name="apartment" className="text-[20px] text-on-primary" />
            </div>
            <div className="flex flex-col">
              <span className="text-title-md">HeartStealHotel</span>
              <span className="text-label-sm text-sidebar-muted">{t('brand.portal')}</span>
            </div>
          </div>

          <div className="w-full flex items-center gap-2 px-gutter-md py-gutter-sm rounded bg-sidebar-active border border-sidebar-muted/25">
            <span className="w-2 h-2 rounded-full bg-status-emerald shrink-0" aria-hidden="true" />
            <span className="text-label-md truncate">{t('layout.role', { role })}</span>
          </div>

          <nav aria-label={t('nav.label')} className="flex flex-col gap-gutter-xs">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-gutter-md px-gutter-md py-2.5 rounded transition-colors ${
                    isActive ? 'bg-sidebar-active text-on-brand-slate' : 'text-sidebar-muted hover:bg-sidebar-active hover:text-on-brand-slate'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon name={item.icon} className={`text-[20px] shrink-0 ${isActive ? 'text-status-blue' : ''}`} />
                    <span className="text-label-lg whitespace-nowrap">{t(item.label)}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="p-gutter-xl border-t border-sidebar-active flex items-center shrink-0 gap-gutter-md">
          <div className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center text-label-md shrink-0">{initials(staff.name)}</div>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-label-lg truncate">{staff.name}</span>
            <span className="text-label-sm text-sidebar-muted truncate">
              {role} · {staff.id}
            </span>
          </div>
          <button
            type="button"
            onClick={logout}
            aria-label={t('layout.signOut')}
            title={t('layout.signOut')}
            className="inline-flex items-center justify-center w-8 h-8 rounded text-sidebar-muted hover:bg-sidebar-active hover:text-on-brand-slate transition-colors"
          >
            <Icon name="logout" className="text-[18px]" />
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-surface-low border-b border-outline-variant px-page-margin py-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-0.5">
            <h1 className="text-headline-lg">{t('layout.title')}</h1>
            <p className="text-body-sm text-on-surface-variant">{fmtDate(new Date(), { weekday: 'long', month: 'short', day: 'numeric' })}</p>
          </div>
          <div className="flex items-center gap-gutter-md shrink-0">
            <LanguageSwitch />
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded bg-surface-container border border-outline-variant">
              <Icon name="person" className="text-[16px] text-on-surface-variant" />
              <span className="text-label-md">
                {staff.name} ({role})
              </span>
            </div>
          </div>
        </header>

        <main className="p-page-margin flex flex-col gap-section">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
