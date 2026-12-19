import React from 'react';
import type Person from '../../../../types/person.type';
import DropdownPortal from '../../../../../components/shared/DropdownPortal';
import SupplierDeleteMenuItem from './SupplierDeleteMenuItem';
import type { SupplierDeletionCounts } from '../../../../../../../shared-utils/supplierDeletion';

interface PersonRowActionsMenuProps {
  person: Person;
  isSupplier: boolean;
  isCustomer: boolean;
  showTrash?: boolean;
  orderCount: number;
  isMenuOpen: boolean;
  setIsMenuOpen: (open: boolean) => void;
  menuAnchorRef: React.RefObject<HTMLButtonElement>;
  onEdit: (person: Person) => void;
  onRestore: (id: string) => void;
  onPermanentDelete: (id: string) => void;
  onRequestDeleteCustomer: () => void;
  onViewPurchaseHistory?: (person: Person) => void;
  supplierDeletionCounts?: SupplierDeletionCounts;
  supplierDeletionCountLoading?: boolean;
  supplierDeletionCountError?: boolean;
}

export const PersonRowActionsMenu: React.FC<PersonRowActionsMenuProps> = ({
  person,
  isSupplier,
  isCustomer,
  showTrash,
  orderCount,
  isMenuOpen,
  setIsMenuOpen,
  menuAnchorRef,
  onEdit,
  onRestore,
  onPermanentDelete,
  onRequestDeleteCustomer,
  onViewPurchaseHistory,
  supplierDeletionCounts,
  supplierDeletionCountLoading,
  supplierDeletionCountError,
}) => {
  const hasActions = showTrash || person.type !== 'employees' || Boolean(onViewPurchaseHistory);

  return (
    <td key="actions" className="px-3 py-1.5 text-center" onClick={(e) => e.stopPropagation()}>
      {hasActions && (
        <div className="flex items-center justify-center">
          <div className="relative">
            <button
              ref={menuAnchorRef}
              onClick={(e) => {
                e.stopPropagation();
                setIsMenuOpen(!isMenuOpen);
              }}
              className={`p-2 transition-colors ${
                isMenuOpen
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
              title="Mais Ações"
            >
              <i className="bi bi-three-dots-vertical text-sm" />
            </button>

            <DropdownPortal
              isOpen={isMenuOpen}
              onClose={() => {
                setIsMenuOpen(false);
              }}
              anchorRef={menuAnchorRef}
              className="min-w-[190px]"
            >
              <div
                className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-2xl py-2 flex flex-col z-[9999] animate-slide-up"
                onMouseLeave={() => {
                  setIsMenuOpen(false);
                }}
              >
                {showTrash ? (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsMenuOpen(false);
                        onRestore(person.id!);
                      }}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-955 transition-colors text-left group"
                    >
                      <i className="bi bi-arrow-counterclockwise text-emerald-500" />
                      <span className="text-[10px] font-black uppercase tracking-widest text-slate-700 dark:text-slate-200">
                        Restaurar
                      </span>
                    </button>

                    {isSupplier ? (
                      <SupplierDeleteMenuItem
                        counts={supplierDeletionCounts}
                        loading={supplierDeletionCountLoading}
                        error={supplierDeletionCountError}
                        onDelete={() => {
                          setIsMenuOpen(false);
                          onPermanentDelete(person.id!);
                        }}
                      />
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsMenuOpen(false);
                          onPermanentDelete(person.id!);
                        }}
                        className="flex items-center gap-3 px-4 py-2.5 hover:bg-red-50 dark:hover:bg-red-955/20 transition-colors text-left group border-t border-slate-50 dark:border-slate-800/50"
                      >
                        <i className="bi bi-trash3-fill text-red-500" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-red-600 dark:text-red-400">
                          Excluir Permanentemente
                        </span>
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    {person.type !== 'employees' && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsMenuOpen(false);
                          onEdit(person);
                        }}
                        className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-955 transition-colors text-left group"
                      >
                        <i className="bi bi-pencil-fill text-blue-500" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-700 dark:text-slate-200">
                          Editar
                        </span>
                      </button>
                    )}

                    {onViewPurchaseHistory && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsMenuOpen(false);
                          onViewPurchaseHistory(person);
                        }}
                        className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-955 transition-colors text-left group"
                      >
                        <i className="bi bi-bag-check-fill text-amber-500" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-700 dark:text-slate-200">
                          Histórico de Pedidos
                        </span>
                      </button>
                    )}

                    {isSupplier && (
                      <SupplierDeleteMenuItem
                        counts={supplierDeletionCounts}
                        loading={supplierDeletionCountLoading}
                        error={supplierDeletionCountError}
                        onDelete={() => {
                          setIsMenuOpen(false);
                          onPermanentDelete(person.id!);
                        }}
                      />
                    )}

                    {person.type !== 'employees' && !isSupplier && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsMenuOpen(false);
                          import('../../../../utils/whatsapp/whatsapp').then(
                            ({ sendDirectPersonGroupInviteMessage }) => {
                              sendDirectPersonGroupInviteMessage(person);
                            }
                          );
                        }}
                        className="flex items-center gap-3 px-4 py-2.5 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors text-left group"
                      >
                        <i className="bi bi-person-lines-fill text-indigo-500" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-indigo-700 dark:text-indigo-300">
                          Enviar Convite VIP
                        </span>
                      </button>
                    )}

                    {person.type !== 'employees' &&
                      !isSupplier &&
                      isCustomer &&
                      orderCount === 0 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsMenuOpen(false);
                            onRequestDeleteCustomer();
                          }}
                          className="flex items-center gap-3 px-4 py-2.5 hover:bg-red-50 dark:hover:bg-red-955/20 transition-colors text-left group border-t border-slate-50 dark:border-slate-800/50 w-full"
                        >
                          <i className="bi bi-trash-fill text-red-500" />
                          <span className="text-[10px] font-black uppercase tracking-widest text-red-600 dark:text-red-400">
                            Excluir Cliente
                          </span>
                        </button>
                      )}
                  </>
                )}
              </div>
            </DropdownPortal>
          </div>
        </div>
      )}
    </td>
  );
};
