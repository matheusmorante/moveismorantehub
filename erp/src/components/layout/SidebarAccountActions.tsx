import { useTheme } from '../../context/ThemeContext';
import NotificationBell from '../shared/NotificationBell';
import ProfileDropdown from './ProfileDropdown';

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
  const themeLabel = theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro';
  const stackActions = collapsed || compact || mobileSidebar;

  return (
    <div className={`flex items-center ${stackActions ? 'flex-col' : 'flex-row'} gap-1`}>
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
  );
}
