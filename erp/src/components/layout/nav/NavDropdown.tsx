import React, { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { MenuKey } from '../types';
import { dropdownClass, menuBtnClass, chevronClass } from './navStyles';
import { NavMenuPresentationContext } from './NavMenuPresentationContext';
import { SidebarNavTooltipContext } from './SidebarNavTooltip';

export interface NavDropdownProps {
  menuKey: NonNullable<MenuKey>;
  activeMenu: MenuKey;
  setActiveMenu: (menu: MenuKey) => void;
  icon: string;
  label: string;
  disabled?: boolean;
  disabledTooltip?: string;
  betaBadge?: React.ReactNode;
  children: React.ReactNode;
}

export const NavDropdown: React.FC<NavDropdownProps> = ({
  menuKey,
  activeMenu,
  setActiveMenu,
  icon,
  label,
  disabled = false,
  disabledTooltip,
  betaBadge,
  children,
}) => {
  const presentation = useContext(NavMenuPresentationContext);
  const tooltipId = useContext(SidebarNavTooltipContext);
  const { sidebar, collapsed, activeRouteMenu } = presentation;
  const isOpen = activeMenu === menuKey;
  const isCurrent = isOpen || activeRouteMenu === menuKey;
  const clickDismissArmed = useRef(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [popoverPosition, setPopoverPosition] = useState({ top: 12, left: 84, maxHeight: 520 });
  const sidebarButtonClass = [
    'w-full flex items-center gap-3 rounded-lg py-2.5 text-sm font-semibold transition-colors',
    collapsed ? 'justify-center px-2' : 'justify-start px-3',
    isCurrent ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-200 hover:bg-slate-700',
    disabled ? 'cursor-not-allowed opacity-50' : '',
  ].filter(Boolean).join(' ');

  const toggle = () => {
    if (disabled) return;
    if (sidebar) {
      clickDismissArmed.current = false;
      if (collapsed) {
        if (isOpen) {
          setActiveMenu(null);
          return;
        }
        const bounds = triggerRef.current?.getBoundingClientRect();
        if (bounds) {
          const maxHeight = Math.min(520, Math.max(200, window.innerHeight - 24));
          const maxTop = Math.max(12, window.innerHeight - maxHeight - 12);
          setPopoverPosition({
            top: Math.min(Math.max(bounds.top, 12), maxTop),
            left: bounds.right + 8,
            maxHeight,
          });
        }
        setActiveMenu(menuKey);
        return;
      }
      setActiveMenu(isOpen ? null : menuKey);
      return;
    }
    if (isOpen && !clickDismissArmed.current) {
      clickDismissArmed.current = true;
      return;
    }
    clickDismissArmed.current = !isOpen;
    setActiveMenu(isOpen ? null : menuKey);
  };

  const handleMouseEnter = () => {
    clickDismissArmed.current = false;
    setActiveMenu(menuKey);
  };

  const handleMouseLeave = () => {
    clickDismissArmed.current = false;
    setActiveMenu(null);
  };

  useEffect(() => {
    if (!sidebar || !collapsed || !isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !wrapperRef.current?.contains(event.target) &&
        !popoverRef.current?.contains(event.target)
      ) {
        setActiveMenu(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveMenu(null);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [sidebar, collapsed, isOpen, setActiveMenu]);

  const submenuContent = (
    <NavMenuPresentationContext.Provider value={{ ...presentation, collapsed: false }}>
      {children}
    </NavMenuPresentationContext.Provider>
  );

  return (
    <div
      ref={wrapperRef}
      className={sidebar ? 'relative w-full' : 'relative h-full flex items-center'}
      onMouseEnter={disabled || sidebar ? undefined : handleMouseEnter}
      onMouseLeave={disabled || sidebar ? undefined : handleMouseLeave}
    >
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-disabled={disabled}
        aria-expanded={isOpen && !disabled}
        aria-controls={isOpen && !disabled ? menuKey + '-submenu' : undefined}
        aria-describedby={tooltipId}
        title={disabled && !collapsed ? disabledTooltip : undefined}
        onClick={toggle}
        className={sidebar ? sidebarButtonClass : [
          menuBtnClass(isOpen, disabled),
          disabled ? 'cursor-not-allowed disabled:active:scale-100' : '',
        ].filter(Boolean).join(' ')}
      >
        <i className={[icon, 'shrink-0', sidebar ? 'text-base' : ''].filter(Boolean).join(' ')} aria-hidden="true" />
        <span className={sidebar && collapsed ? 'sr-only' : undefined}>{label}</span>
        {betaBadge && <span className={sidebar && collapsed ? 'sr-only' : undefined}>{betaBadge}</span>}
        {!disabled && (!sidebar || !collapsed) && (
          <i className={[chevronClass(isOpen), sidebar ? 'ml-auto' : ''].filter(Boolean).join(' ')} aria-hidden="true" />
        )}
      </button>

      {isOpen && !disabled && (!sidebar || !collapsed) && (
        <div
          id={menuKey + '-submenu'}
          className={sidebar
            ? 'mt-1 ml-3 flex flex-col gap-1 border-l border-slate-600 py-1 pl-3 pr-1 animate-slide-up'
            : dropdownClass}
        >
          {submenuContent}
        </div>
      )}
      {sidebar && collapsed && isOpen && !disabled && typeof document !== 'undefined' && createPortal(
        <div
          ref={popoverRef}
          id={menuKey + '-submenu'}
          className="fixed z-[100001] flex flex-col gap-1 overflow-y-auto overscroll-contain rounded-xl border border-slate-600 bg-slate-800 p-2 shadow-2xl animate-slide-up"
          style={{
            top: popoverPosition.top,
            left: popoverPosition.left,
            width: 288,
            maxHeight: popoverPosition.maxHeight,
          }}
        >
          {submenuContent}
        </div>,
        document.body,
      )}
    </div>
  );
};

export default NavDropdown;
