import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

interface ProfileDropdownProps {
  inSidebar?: boolean;
  collapsed?: boolean;
  compact?: boolean;
  mobileSidebar?: boolean;
  onNavigate?: () => void;
}

export default function ProfileDropdown({
  inSidebar = false,
  collapsed = false,
  compact = false,
  mobileSidebar = false,
  onNavigate,
}: ProfileDropdownProps) {
  const { user, profile, logout, isAdmin, isAdministrator, isManager } = useAuth();
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileCloseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const profileDropdownRef = useRef<HTMLDivElement>(null);

  const handleProfileMouseEnter = () => {
    if (profileCloseTimeoutRef.current) {
      clearTimeout(profileCloseTimeoutRef.current);
      profileCloseTimeoutRef.current = null;
    }
    setIsProfileMenuOpen(true);
  };

  const handleProfileMouseLeave = () => {
    if (profileCloseTimeoutRef.current) {
      clearTimeout(profileCloseTimeoutRef.current);
    }
    profileCloseTimeoutRef.current = setTimeout(() => {
      setIsProfileMenuOpen(false);
    }, 500);
  };

  useEffect(() => {
    return () => {
      if (profileCloseTimeoutRef.current) {
        clearTimeout(profileCloseTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isProfileMenuOpen) return;
    const handleOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !profileDropdownRef.current?.contains(event.target)) {
        setIsProfileMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointer);
    return () => document.removeEventListener('pointerdown', handleOutsidePointer);
  }, [isProfileMenuOpen]);

  const avatarInitial =
    profile?.full_name?.charAt(0) || user?.email?.charAt(0) || 'U';
  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'Usuário';
  const closeProfileMenu = () => {
    setIsProfileMenuOpen(false);
    onNavigate?.();
  };
  const hideProfileName = inSidebar && (collapsed || compact || mobileSidebar);
  const dropdownPosition = !inSidebar
    ? 'absolute right-0 top-full mt-2'
    : collapsed || (compact && !mobileSidebar)
      ? 'absolute bottom-0 left-full ml-2'
      : 'absolute bottom-full right-0 mb-2';

  return (
    <div
      ref={profileDropdownRef}
      className={inSidebar && !collapsed && !compact && !mobileSidebar ? 'relative min-w-0 flex-1' : 'relative'}
      onMouseEnter={inSidebar ? undefined : handleProfileMouseEnter}
      onMouseLeave={inSidebar ? undefined : handleProfileMouseLeave}
    >
      <button
        onClick={() => setIsProfileMenuOpen((prev) => !prev)}
        aria-expanded={isProfileMenuOpen}
        aria-haspopup="menu"
        aria-label="Menu do usuário"
        title={hideProfileName ? 'Menu do usuário' : undefined}
        className={`flex items-center rounded-xl transition-all border border-transparent cursor-pointer ${inSidebar
          ? `text-slate-200 hover:bg-slate-700 hover:text-white ${collapsed || compact || mobileSidebar ? 'h-10 w-10 justify-center p-1' : 'min-w-0 w-full justify-start gap-1.5 px-1.5 py-1 hover:border-slate-600'}`
          : 'gap-2 p-1 pl-2 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-200 dark:hover:border-slate-700 rounded-full'
        }`}
      >
        <div className="h-8 w-8 shrink-0 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs uppercase shadow-md shadow-blue-500/20">
          {avatarInitial}
        </div>
        {(!inSidebar || !hideProfileName) && <div className={`flex min-w-0 flex-col text-left ${inSidebar ? 'flex-1' : 'mr-1'}`}>
          <span className={`text-xs font-bold leading-tight truncate ${inSidebar ? 'max-w-[76px] text-slate-100' : 'max-w-[120px] text-slate-800 dark:text-slate-200'}`}>
            {displayName}
          </span>
        </div>}
        {(!inSidebar || !hideProfileName) && (
          <i
            className={`bi bi-chevron-down shrink-0 text-xs text-slate-400 transition-transform duration-200 ${
              isProfileMenuOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        )}
      </button>

      {isProfileMenuOpen && (
        <div
          role="menu"
          className={`${dropdownPosition} w-64 overflow-y-auto bg-white dark:bg-slate-900 rounded-[2rem] shadow-premium-hover border border-slate-100 dark:border-slate-800 p-2 transition-all z-[99999] animate-slide-up`}
          style={{ maxHeight: 'min(85vh, calc(100dvh - 24px))' }}
          onMouseEnter={handleProfileMouseEnter}
          onMouseLeave={handleProfileMouseLeave}
        >
          <div className="p-4 border-b border-slate-100 dark:border-slate-800">
            <p className="text-sm font-black text-slate-900 dark:text-slate-100 truncate">
              {profile?.full_name || 'Usuário'}
            </p>
            <p className="text-xs text-slate-400 truncate">{user?.email}</p>
            <span className="inline-block mt-2 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">
              {isAdministrator ? 'Administrador' : isManager ? 'Gestor' : 'Colaborador'}
            </span>
          </div>

          <div className="p-2 space-y-1">
            <Link
              to="/profile"
              onClick={closeProfileMenu}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl transition-all"
            >
              <i className="bi bi-person text-base"></i>
              Meu Perfil
            </Link>

            <Link
              to="/system-docs"
              onClick={closeProfileMenu}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl transition-all"
            >
              <i className="bi bi-book-half text-base text-indigo-500"></i>
              Documentação do Sistema
            </Link>

            {isAdmin && (
              <>
                <Link
                  to="/settings"
                  onClick={closeProfileMenu}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl transition-all"
                >
                  <i className="bi bi-gear-fill text-base"></i>
                  Configurações do ERP
                </Link>
                <Link
                  to="/acessos-e-usuarios"
                  onClick={closeProfileMenu}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl transition-all"
                >
                  <i className="bi bi-shield-lock-fill text-base text-blue-500"></i>
                  Gerenciar Cargos de Usuários
                </Link>
                <Link
                  to="/finance/dashboard"
                  onClick={closeProfileMenu}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl transition-all"
                >
                  <i className="bi bi-bank2 text-lg"></i>
                  Financeiro e Rede
                </Link>

                <a
                  href="https://drive.google.com/file/d/1UfEAzpIbgAYA6hG-fx7w7Ja73uXEVE74/view?usp=sharing"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={closeProfileMenu}
                  className="flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500 hover:text-white transition-all shadow-sm group"
                >
                  <i className="bi bi-android2 text-blue-400"></i>
                  <span>Baixar App Android</span>
                </a>
              </>
            )}
          </div>

          <div className="h-px bg-slate-100 dark:bg-slate-800 my-2 mx-4"></div>

          <button
            onClick={() => {
              closeProfileMenu();
              logout();
            }}
            className="w-full flex items-center gap-4 p-3 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-[1.5rem] transition-all font-bold text-[10px] uppercase tracking-widest cursor-pointer"
          >
            <i className="bi bi-box-arrow-right text-lg"></i>
            Encerrar Sessão
          </button>
        </div>
      )}
    </div>
  );
}
