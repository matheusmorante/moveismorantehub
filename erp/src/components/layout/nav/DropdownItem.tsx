import React, { useContext } from 'react';
import { Link, useLocation } from 'react-router-dom';
import ReturnIcon from '../../shared/ReturnIcon';
import type { DropdownItemProps } from './navTypes';
import { NavMenuPresentationContext } from './NavMenuPresentationContext';
import { isNavigationRouteActive } from './navRouteMatch';

export const DropdownItem: React.FC<DropdownItemProps> = ({
  to,
  href,
  icon,
  iconColor,
  title,
  description,
  beta,
  onClick,
}) => {
  const { sidebar } = useContext(NavMenuPresentationContext);
  const location = useLocation();
  const isActive = Boolean(to && isNavigationRouteActive(to, location.pathname, location.search));
  const titleClass = sidebar
    ? `text-[11px] font-bold ${isActive ? 'text-white' : 'text-slate-100'} group-hover:text-white transition-colors flex items-center gap-2`
    : 'text-[11px] font-bold text-slate-600 dark:text-slate-300 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors flex items-center gap-2';
  const descriptionClass = sidebar
    ? 'sr-only'
    : 'text-[9.5px] text-slate-400 dark:text-slate-500 font-medium leading-tight mt-0.5';
  const className = sidebar
    ? `w-full min-h-[40px] rounded-lg px-2 py-2 ${isActive ? 'bg-blue-600' : 'hover:bg-slate-700'} transition-colors cursor-pointer flex items-center select-none`
    : 'p-2 hover:bg-blue-50/50 dark:hover:bg-blue-900/20 rounded-2xl transition-all duration-300 min-h-[44px] cursor-pointer flex items-center select-none';
  const content = (
    <div className="flex items-center justify-between w-full group">
      <div className={`flex items-center ${sidebar ? 'gap-0' : 'gap-3'}`}>
        {!sidebar && (
          <div className="w-6 h-6 flex items-center justify-center shrink-0">
            {icon === 'bi-arrow-return-left' ? (
              <ReturnIcon className={`h-6 w-6 ${iconColor || 'text-orange-500'}`} />
            ) : icon === 'bi bi-wrench-adjustable' ? (
              <i
                className={`${icon} text-[15px] ${iconColor || 'text-orange-500'} transition-colors group-hover:text-orange-600`}
                aria-hidden="true"
              />
            ) : (
              <i
                className={`${icon} text-[15px] ${iconColor || 'text-blue-500 dark:text-blue-400'} transition-colors group-hover:text-blue-600 dark:group-hover:text-blue-300`}
                aria-hidden="true"
              />
            )}
          </div>
        )}
        <div className="flex flex-col text-left">
          <span className={titleClass}>
            {title}
            {beta && (
              <span className="text-[7px] font-black bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-1 py-0.5 rounded tracking-tighter uppercase">
                BETA
              </span>
            )}
          </span>
          {description && (
            <span className={descriptionClass}>
              {description}
            </span>
          )}
        </div>
      </div>
      {!sidebar && (
        <i className="bi bi-chevron-right text-[10px] text-slate-300 dark:text-slate-600 group-hover:text-blue-500 dark:group-hover:text-blue-400 transition-colors shrink-0" aria-hidden="true" />
      )}
    </div>
  );

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
        aria-current={isActive ? 'page' : undefined}
        onClick={onClick}
      >
        {content}
      </a>
    );
  }

  return (
    <Link to={to!} onClick={onClick} className={className} aria-current={isActive ? 'page' : undefined}>
      {content}
    </Link>
  );
};

export default DropdownItem;
