import React from 'react';
import Person, { PersonVisibilitySettings } from '../../../../types/person.type';
import ConfirmModal from '../../../../../components/shared/ConfirmModal';
import type { SupplierDeletionCounts } from '../../../../../../../shared-utils/supplierDeletion';
import { getPersonRoleBadge } from './personRoleBadge';
import { PersonRowActionsMenu } from './PersonRowActionsMenu';

interface PersonRowProps {
  person: Person;
  onEdit: (person: Person) => void;
  onDelete: (id: string) => void;
  onRestore: (id: string) => void;
  onPermanentDelete: (id: string) => void;
  onToggleActive: (id: string, currentStatus: boolean) => void;
  visibilitySettings: PersonVisibilitySettings;
  showTrash?: boolean;
  orderedColumnKeys?: string[];
  isSelected?: boolean;
  onToggleSelection?: () => void;
  onViewPurchaseHistory?: (person: Person) => void;
  productCount?: number;
  supplierDeletionCounts?: SupplierDeletionCounts;
  supplierDeletionCountLoading?: boolean;
  supplierDeletionCountError?: boolean;
  orderCount?: number;
}

const PersonRow = ({
  person,
  onEdit,
  onDelete,
  onRestore,
  onPermanentDelete,
  onToggleActive,
  visibilitySettings,
  showTrash,
  orderedColumnKeys,
  isSelected,
  onToggleSelection,
  onViewPurchaseHistory,
  productCount,
  supplierDeletionCounts,
  supplierDeletionCountLoading,
  supplierDeletionCountError,
  orderCount = 0,
}: PersonRowProps) => {
  const [isMenuOpen, setIsMenuOpen] = React.useState(false);
  const [showDeleteModal, setShowDeleteModal] = React.useState(false);
  const menuAnchorRef = React.useRef<HTMLButtonElement>(null);

  const isSupplier = person.type === 'suppliers';
  const isCustomer = person.type === 'customers' || (person.type as any) === 'customer';

  const renderCell = (key: string) => {
    if (!visibilitySettings[key as keyof PersonVisibilitySettings]) return null;

    switch (key) {
      case 'id':
        return (
          <td key="id" className="px-3 py-1.5 text-left">
            <span className="font-mono text-xs text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg">
              {person.type === 'employees' ? (person.employeeCode ?? '-') : person.id || '-'}
            </span>
          </td>
        );
      case 'fullName':
        return (
          <td key="fullName" className="px-3 py-1.5 text-left">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  {person.fullName}
                  {person.personType === 'PF' && person.socialName && (
                    <span className="text-slate-400 dark:text-slate-500 font-medium ml-2">
                      ({person.socialName})
                    </span>
                  )}
                  {person.personType === 'PJ' && person.tradeName && (
                    <span className="text-slate-400 dark:text-slate-500 font-medium ml-2">
                      ({person.tradeName})
                    </span>
                  )}
                </span>
                {person.type === 'employees' &&
                  (person.roles && person.roles.length > 0
                    ? person.roles
                    : person.role
                      ? [person.role]
                      : []
                  ).map((r) => <React.Fragment key={r}>{getPersonRoleBadge(r)}</React.Fragment>)}
                {isCustomer && orderCount > 0 && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 border border-purple-200 dark:border-purple-800"
                    title="Este cliente possui pedidos de venda, assistência ou devolução vinculados"
                  >
                    <i className="bi bi-link-45deg text-[11px]" />
                    Vinculado ({orderCount})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {person.cpfCnpj && (
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest">
                    {person.cpfCnpj}
                  </span>
                )}
                {person.type === 'employees' && person.position && (
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                    • {person.position}
                  </span>
                )}
              </div>
            </div>
          </td>
        );
      case 'cpfCnpj':
        return (
          <td key="cpfCnpj" className="px-3 py-1.5 text-left">
            <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
              {person.cpfCnpj || '-'}
            </span>
          </td>
        );
      case 'email':
        return (
          <td key="email" className="px-3 py-1.5 text-left">
            <span className="text-sm text-slate-600 dark:text-slate-400">
              {person.email || '-'}
            </span>
          </td>
        );
      case 'phone':
        return (
          <td key="phone" className="px-3 py-1.5 text-left">
            <span className="text-sm text-slate-600 dark:text-slate-400">
              {person.phone || '-'}
            </span>
          </td>
        );
      case 'address':
        return (
          <td key="address" className="px-3 py-1.5 text-left">
            {person.noAddress ? (
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest italic flex items-center gap-1">
                <i className="bi bi-geo-alt-fill text-slate-300"></i>
                Não informado
              </span>
            ) : (
              <div className="flex flex-col">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {person.fullAddress?.street
                    ? `${person.fullAddress.street}, ${person.fullAddress.number || 'S/N'}`
                    : '-'}
                </span>
                {(person.fullAddress?.city || person.fullAddress?.state) && (
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest mt-0.5">
                    {person.fullAddress.city}
                    {person.fullAddress.state ? ` / ${person.fullAddress.state}` : ''}
                  </span>
                )}
              </div>
            )}
          </td>
        );
      case 'products':
        return (
          <td key="products" className="px-3 py-1.5 text-center">
            <span className="inline-flex min-w-8 items-center justify-center rounded-lg bg-blue-50 px-2 py-1 text-xs font-black text-blue-600 dark:bg-blue-900/20 dark:text-blue-400">
              {productCount ?? '…'}
            </span>
          </td>
        );
      case 'actions':
        return (
          <PersonRowActionsMenu
            key="actions"
            person={person}
            isSupplier={isSupplier}
            isCustomer={isCustomer}
            showTrash={showTrash}
            orderCount={orderCount}
            isMenuOpen={isMenuOpen}
            setIsMenuOpen={setIsMenuOpen}
            menuAnchorRef={menuAnchorRef}
            onEdit={onEdit}
            onRestore={onRestore}
            onPermanentDelete={onPermanentDelete}
            onRequestDeleteCustomer={() => setShowDeleteModal(true)}
            onViewPurchaseHistory={onViewPurchaseHistory}
            supplierDeletionCounts={supplierDeletionCounts}
            supplierDeletionCountLoading={supplierDeletionCountLoading}
            supplierDeletionCountError={supplierDeletionCountError}
          />
        );
      default:
        return null;
    }
  };

  return (
    <>
      <tr
        className={`transition-colors group ${person.type !== 'employees' ? 'cursor-pointer' : 'cursor-default'} bg-slate-50/50 dark:bg-slate-900/30 hover:bg-slate-100/50 dark:hover:bg-slate-800/50 ${person.type === 'suppliers' && !person.active ? 'grayscale opacity-55 hover:opacity-70' : ''}`}
        onClick={() => {
          if (person.type !== 'employees') {
            onEdit(person);
          }
        }}
      >
        {person.type !== 'employees' && !isSupplier && (
          <td className="p-0 w-12 text-center">
            <label
              className="flex items-center justify-center w-full h-full cursor-pointer py-1.5 px-3"
              onClick={(e) => e.stopPropagation()}
            >
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => onToggleSelection?.()}
                className="w-4 h-4 text-blue-600 bg-white border-slate-300 rounded focus:ring-blue-500 dark:focus:ring-blue-600 dark:ring-offset-slate-900 focus:ring-2 dark:bg-slate-800 dark:border-slate-700 cursor-pointer"
              />
            </label>
          </td>
        )}

        {orderedColumnKeys ? (
          orderedColumnKeys.map((key) => renderCell(key))
        ) : (
          <>
            {renderCell('fullName')}
            {renderCell('email')}
            {renderCell('phone')}
            {renderCell('actions')}
          </>
        )}
      </tr>

      <ConfirmModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={() => onDelete(person.id!)}
        title="Excluir Cliente"
        message={`Tem certeza que deseja excluir o cliente "${person.fullName}"? Esta ação não pode ser desfeita.`}
        confirmLabel="Excluir Cliente"
        cancelLabel="Cancelar"
        type="danger"
        countdownSeconds={5}
      />
    </>
  );
};

export default PersonRow;
