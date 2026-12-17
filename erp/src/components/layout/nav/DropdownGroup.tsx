import React, { useContext, useEffect, useId, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { NavMenuPresentationContext } from './NavMenuPresentationContext';
import { isNavigationRouteActive } from './navRouteMatch';

interface DropdownGroupProps {
  title: string;
  storageKey?: string;
  showHeader?: boolean;
  children?: React.ReactNode;
}

function containsActiveRoute(
  children: React.ReactNode,
  pathname: string,
  search: string,
): boolean {
  let found = false;
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const props = child.props as { to?: unknown; children?: React.ReactNode };
    if (typeof props.to === 'string' && isNavigationRouteActive(props.to, pathname, search)) {
      found = true;
      return;
    }
    if (props.children && containsActiveRoute(props.children, pathname, search)) found = true;
  });
  return found;
}

export const DropdownGroup: React.FC<DropdownGroupProps> = ({
  title,
  storageKey,
  showHeader = true,
  children,
}) => {
  const { sidebar } = useContext(NavMenuPresentationContext);
  const { pathname, search } = useLocation();
  const id = useId();
  const hasChildren = React.Children.toArray(children).length > 0;
  const isActive = hasChildren && containsActiveRoute(children, pathname, search);
  const [isExpanded, setIsExpanded] = useState(() => {
    if (!storageKey || typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(storageKey) === 'expanded';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!isActive) return;
    setIsExpanded(true);
    if (storageKey) {
      try {
        window.localStorage.setItem(storageKey, 'expanded');
      } catch {
        // The active route still expands this group in memory.
      }
    }
  }, [isActive, pathname, search, storageKey]);

  const toggleExpanded = () => {
    const next = !isExpanded;
    setIsExpanded(next);
    if (storageKey) {
      try {
        window.localStorage.setItem(storageKey, next ? 'expanded' : 'collapsed');
      } catch {
        // Keep the updated state for the current session.
      }
    }
  };

  if (!hasChildren) return null;

  if (!showHeader) {
    return <>{children}</>;
  }

  if (!sidebar) {
    return (
      <>
        <div className="px-3 pt-3 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400 select-none">
          {title}
        </div>
        {children}
      </>
    );
  }

  return (
    <div className="w-full">
      <button
        type="button"
        aria-expanded={isExpanded}
        aria-controls={id}
        onClick={toggleExpanded}
        className={`flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-[10px] font-bold uppercase tracking-wider transition-colors duration-200 ${
          isActive ? 'text-blue-300' : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <span>{title}</span>
        <i
          className={`bi bi-chevron-down text-[9px] transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      <div
        id={id}
        aria-hidden={!isExpanded}
        className={`grid transition-[grid-template-rows,opacity,visibility] duration-200 ${isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
        style={{ visibility: isExpanded ? 'visible' : 'hidden' }}
      >
        <div className="min-h-0 overflow-hidden border-l border-slate-600 ml-2 pl-2">
          {children}
        </div>
      </div>
    </div>
  );
};

export default DropdownGroup;
