import { createContext } from 'react';
import type { MenuKey } from '../types';

export interface NavMenuPresentation {
  sidebar: boolean;
  collapsed: boolean;
  activeRouteMenu: MenuKey;
  closeOnNavigation: boolean;
}

export const NavMenuPresentationContext = createContext<NavMenuPresentation>({
  sidebar: false,
  collapsed: false,
  activeRouteMenu: null,
  closeOnNavigation: true,
});
