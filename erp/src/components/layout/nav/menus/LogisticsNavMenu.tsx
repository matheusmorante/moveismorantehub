import React from 'react';
import type { NavMenuProps } from '../navTypes';
import NavDropdown from '../NavDropdown';
import DropdownItem from '../DropdownItem';
import { useNavMenuClose } from '../useNavMenuClose';

export const LogisticsNavMenu: React.FC<Required<NavMenuProps>> = ({
  activeMenu,
  setActiveMenu,
  permissions,
}) => {
  const close = useNavMenuClose(setActiveMenu);

  return (
    <NavDropdown
      menuKey="logistics"
      activeMenu={activeMenu}
      setActiveMenu={setActiveMenu}
      icon="bi bi-truck"
      label="Logística"
    >
      {permissions.canViewDeliverySchedule && (
        <DropdownItem
          to="/delivery-schedule"
          icon="bi-calendar-event"
          title="Agenda"
          description="Cronograma de entregas"
          onClick={close}
        />
      )}
      {permissions.canViewAssemblyList && (
        <DropdownItem
          to="/logistics/assembly-list"
          icon="bi-list-check"
          title="Lista de montagem"
          description="Roteiro de montadores"
          onClick={close}
        />
      )}
    </NavDropdown>
  );
};

export default LogisticsNavMenu;
