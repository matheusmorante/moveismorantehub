import { Link, useLocation } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import NotificationBell from '../shared/NotificationBell';
import ProfileDropdown from './ProfileDropdown';
import SidebarNavTooltip from './nav/SidebarNavTooltip';

const downloadLabel = 'Baixar App Android';
const academyLabel = 'Academia Morante';

interface SidebarAccountActionsProps {
  collapsed?: boolean;
  compact?: boolean;
  mobileSidebar?: boolean;
  onNavigate?: () => void;
}

export default function SidebarAccountActions({
  collapsed = false,
  compact = false,
  mobileSidebar = false,
  onNavigate,
}: SidebarAccountActionsProps) {
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const themeLabel = theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro';
  const stackActions = collapsed || compact;
  const isAcademyActive =
    location.pathname === '/academia' || location.pathname.startsWith('/academia/');

  return (
    <>
      <SidebarNavTooltip label={downloadLabel} collapsed={collapsed}>
        <a
          href="https://drive.google.com/file/d/1UfEAzpIbgAYA6hG-fx7w7Ja73uXEVE74/view?usp=sharing"
          target="_blank"
          rel="noopener noreferrer"
          onClick={onNavigate}
          className={`mb-1 flex w-full items-center gap-3 rounded-xl py-2 text-sm font-semibold text-emerald-300 transition-colors hover:bg-slate-700 hover:text-emerald-200 ${collapsed ? 'justify-center' : 'px-3'}`}
        >
          <i className="bi bi-android2 text-lg" aria-hidden="true" />
          <span className={collapsed ? 'sr-only' : 'flex-1'}>{downloadLabel}</span>
          {!collapsed && <i className="bi bi-box-arrow-up-right text-xs" aria-hidden="true" />}
        </a>
      </SidebarNavTooltip>
      <SidebarNavTooltip label={academyLabel} collapsed={collapsed}>
        <Link
          to="/academia"
          aria-current={isAcademyActive ? 'page' : undefined}
          onClick={onNavigate}
          className={`mb-1 flex w-full items-center gap-3 rounded-xl py-2 text-sm font-semibold transition-colors ${
            collapsed ? 'justify-center' : 'px-3'
          } ${
            isAcademyActive
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-200 hover:bg-slate-700 hover:text-white'
          }`}
        >
          <i className="bi bi-mortarboard-fill text-lg" aria-hidden="true" />
          <span className={collapsed ? 'sr-only' : 'flex-1'}>{academyLabel}</span>
        </Link>
      </SidebarNavTooltip>
      <div className={`flex items-center gap-1 ${stackActions ? 'flex-col' : 'justify-between'}`}>
        <NotificationBell
          inSidebar
          collapsed={collapsed || compact}
          mobileSidebar={mobileSidebar}
          onNavigate={onNavigate}
        />

        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-200 transition-colors hover:bg-slate-700 hover:text-white"
          title={themeLabel}
          aria-label={themeLabel}
        >
          <i
            className={`bi ${theme === 'dark' ? 'bi-sun-fill text-amber-400' : 'bi-moon-stars-fill text-blue-300'} text-lg`}
            aria-hidden="true"
          />
        </button>

        <ProfileDropdown
          inSidebar
          collapsed={collapsed}
          compact={compact}
          mobileSidebar={mobileSidebar}
          onNavigate={onNavigate}
        />
      </div>
    </>
  );
}
