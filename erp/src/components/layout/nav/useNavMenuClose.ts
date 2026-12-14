import { useCallback, useContext } from 'react';
import type { MenuKey } from '../types';
import { NavMenuPresentationContext } from './NavMenuPresentationContext';

export function useNavMenuClose(setActiveMenu: (menu: MenuKey) => void): () => void {
  const { closeOnNavigation } = useContext(NavMenuPresentationContext);
  return useCallback(() => {
    if (closeOnNavigation) setActiveMenu(null);
  }, [closeOnNavigation, setActiveMenu]);
}
