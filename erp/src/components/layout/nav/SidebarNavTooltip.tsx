import React, { createContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export const SidebarNavTooltipContext = createContext<string | undefined>(undefined);

interface SidebarNavTooltipProps {
  label: string;
  collapsed: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}

export const SidebarNavTooltip: React.FC<SidebarNavTooltipProps> = ({
  label,
  collapsed,
  disabled = false,
  children,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);
  const tooltipId = useId();
  const [isVisible, setIsVisible] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const hideTooltip = () => {
    clearTimer();
    setIsVisible(false);
  };

  const scheduleTooltip = () => {
    if (!collapsed || disabled) return;
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      const bounds = wrapperRef.current?.getBoundingClientRect();
      if (!bounds) return;
      setPosition({ top: bounds.top + bounds.height / 2, left: bounds.right + 8 });
      setIsVisible(true);
      timerRef.current = null;
    }, 200);
  };

  useEffect(() => {
    if (!collapsed || disabled) setIsVisible(false);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [collapsed, disabled]);

  return (
    <div
      ref={wrapperRef}
      className="w-full"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') scheduleTooltip();
      }}
      onPointerLeave={hideTooltip}
      onFocus={(event) => {
        if (event.target instanceof HTMLElement && event.target.matches(':focus-visible')) {
          scheduleTooltip();
        }
      }}
      onBlur={(event) => {
        const nextTarget = event.relatedTarget;
        if (!(nextTarget instanceof Node && event.currentTarget.contains(nextTarget))) {
          hideTooltip();
        }
      }}
    >
      <SidebarNavTooltipContext.Provider value={isVisible && collapsed && !disabled ? tooltipId : undefined}>
        {children}
      </SidebarNavTooltipContext.Provider>
      {isVisible && collapsed && !disabled && typeof document !== 'undefined' && createPortal(
        <div
          id={tooltipId}
          role="tooltip"
          className="fixed z-[100002] -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg"
          style={{ top: position.top, left: position.left }}
        >
          <span
            className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 bg-slate-900"
            aria-hidden="true"
          />
          {label}
        </div>,
        document.body,
      )}
    </div>
  );
};

export default SidebarNavTooltip;
