interface AppHeaderProps {
  onToggleMobileMenu: () => void;
}

export default function AppHeader({
  onToggleMobileMenu,
}: AppHeaderProps) {
  return (
    <header className="relative z-[99999] flex h-14 w-full items-center px-4 md:hidden">
      <button
        type="button"
        aria-label="Abrir menu de navegação"
        className="rounded-xl p-2.5 text-slate-500 shadow-premium-sm transition-all hover:bg-white hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-blue-400 cursor-pointer"
        onClick={onToggleMobileMenu}
      >
        <i className="bi bi-list text-2xl" aria-hidden="true" />
      </button>
    </header>
  );
}
