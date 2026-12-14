import React, { useContext } from 'react';
import { NavMenuPresentationContext } from './NavMenuPresentationContext';

export const DropdownSeparator = () => {
  const { sidebar } = useContext(NavMenuPresentationContext);
  return <div className={`my-1 mx-2 h-px ${sidebar ? 'bg-slate-700' : 'bg-slate-100 dark:bg-slate-800'}`} />;
};

export default DropdownSeparator;
