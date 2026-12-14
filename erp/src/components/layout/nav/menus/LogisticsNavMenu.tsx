import React from 'react';
import type { NavMenuProps } from '../navTypes';
import NavDropdown from '../NavDropdown';
import DropdownGroup from '../DropdownGroup';
import DropdownSeparator from '../DropdownSeparator';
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
      <DropdownGroup title="Operação" storageKey="erp-nav-logistics-operation">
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
      </DropdownGroup>

      <DropdownSeparator />
      <DropdownGroup title="Mobile" storageKey="erp-nav-logistics-mobile">
        <DropdownItem
          href="https://drive.google.com/file/d/1UfEAzpIbgAYA6hG-fx7w7Ja73uXEVE74/view?usp=sharing"
          icon="bi-android2"
          title="Baixar App Android"
          description="Instalação via APK"
        />
      </DropdownGroup>
    </NavDropdown>
  );
};

export default LogisticsNavMenu;
