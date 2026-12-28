import React from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/context/AuthContext';
import { getTestArtifactContext } from '../../../../../../../shared-utils/testing/testArtifactContext';
import Person from '../../../../types/person.type';
import { CustomerContactsSection } from './personForm/CustomerContactsSection';
import {
  usePersonForm,
  PersonIdentificationSection,
  PersonEmployeeRolesSection,
  PersonContactsSection,
  PersonAddressSection,
  PersonObservationsSection,
} from './personForm';

export interface PersonFormModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onSuccess?: (person: Person) => void;
  readonly person?: Person | null;
  readonly collectionName: string;
  readonly title: string;
}

const PersonFormModal: React.FC<PersonFormModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  person,
  collectionName,
  title,
}) => {
  const { isAdministrator } = useAuth();
  const {
    form,
    formData,
    setFormData,
    phoneConfirmed,
    phoneConfirmationError,
    handlePhoneConfirmedChange,
    handleToggleNoPhone,
    isTestArtifact,
    setIsTestArtifact,
    canMarkTestArtifact,
    loading,
    settings,
    isEmployee,
    isAddressOpen,
    setIsAddressOpen,
    routeUrl,
    toggleEmployeeRole,
    handleEmployeeEmailBlur,
    handleAddressChange,
    handleCepBlur,
    contacts,
    addContact,
    changeContact,
    removeContact,
    moveContact,
    handleSubmit,
  } = usePersonForm({
    isOpen,
    onClose,
    onSuccess,
    person,
    collectionName,
    title,
    canManageAccessRoles: isAdministrator,
    canMarkTestArtifact: Boolean(isAdministrator && getTestArtifactContext()),
  });

  if (!isOpen) return null;

  const modalTitle = person
    ? title.startsWith('Editar')
      ? title
      : `Editar ${title}`
    : title.startsWith('Novo')
      ? title
      : `Novo ${title}`;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="person-form-modal-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      className="fixed inset-0 z-[9999999] flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label={`Fechar formulário de ${title}`}
        className="absolute inset-0 bg-slate-900/80 backdrop-blur-sm cursor-default border-0 p-0 m-0 w-full h-full"
        onClick={onClose}
      />
      <div className="relative bg-white dark:bg-slate-900 w-full max-w-2xl rounded-[2.5rem] shadow-2xl overflow-hidden animate-slide-up border border-slate-100 dark:border-slate-800">
        <div className="p-8 border-b border-slate-50 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2
              id="person-form-modal-title"
              className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight"
            >
              {modalTitle}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-red-500 transition-colors ml-auto cursor-pointer"
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </div>

        <form noValidate
          onSubmit={handleSubmit}
          className={`flex flex-col gap-8 max-h-[70vh] overflow-y-auto custom-scrollbar ${collectionName === 'customers' ? 'customer-person-form p-4 sm:p-8' : 'p-8'}`}
        >
          {canMarkTestArtifact && (
            <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white/70 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/40">
              <div>
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Artefato de teste</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  O cadastro será salvo no Supabase vinculado a esta execução.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Artefato de teste do cliente"
                aria-checked={isTestArtifact}
                onClick={() => setIsTestArtifact(!isTestArtifact)}
                className={`inline-flex min-w-12 items-center justify-center rounded-full px-2 py-1 text-[9px] font-black tracking-wider transition-colors ${
                  isTestArtifact
                    ? 'bg-amber-500 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300'
                }`}
              >
                {isTestArtifact ? 'ON' : 'OFF'}
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <PersonIdentificationSection
              formData={formData}
              setFormData={setFormData}
              isEmployee={isEmployee}
              collectionName={collectionName}
              settings={settings}
            />

            {isEmployee && (
              <PersonEmployeeRolesSection
                formData={formData}
                setFormData={setFormData}
                toggleEmployeeRole={toggleEmployeeRole}
                settings={settings}
                canManageAccessRoles={isAdministrator}
              />
            )}

            {collectionName === 'customers' && (
              <CustomerContactsSection
                contacts={contacts}
                errors={form.formState.errors.contacts}
                noPhone={Boolean(formData.noPhone)}
                phoneConfirmed={phoneConfirmed}
                phoneConfirmationError={phoneConfirmationError}
                onConfirmPhone={handlePhoneConfirmedChange}
                onToggleNoPhone={handleToggleNoPhone}
                onAdd={addContact}
                onChange={(rowId, patch) => {
                  changeContact(rowId, patch);
                  const index = contacts.findIndex((contact) => contact.rowId === rowId);
                  if (patch.phone !== undefined) form.clearErrors(`contacts.${index}.phone`);
                  if (patch.name !== undefined || patch.type !== undefined) {
                    form.clearErrors(`contacts.${index}.name`);
                  }
                }}
                onRemove={(rowId) => {
                  removeContact(rowId);
                  form.clearErrors('contacts');
                }}
                onMove={moveContact}
              />
            )}

            <PersonContactsSection
              formData={formData}
              setFormData={setFormData}
              isEmployee={isEmployee}
              person={person}
              collectionName={collectionName}
              settings={settings}
              handleEmployeeEmailBlur={handleEmployeeEmailBlur}
            />
          </div>

          <PersonAddressSection
            formData={formData}
            setFormData={setFormData}
            isEmployee={isEmployee}
            collectionName={collectionName}
            isAddressOpen={isAddressOpen}
            setIsAddressOpen={setIsAddressOpen}
            routeUrl={routeUrl}
            handleAddressChange={handleAddressChange}
            handleCepBlur={handleCepBlur}
          />

          <PersonObservationsSection
            formData={formData}
            setFormData={setFormData}
            collectionName={collectionName}
          />
        </form>

        <div className="p-8 border-t border-slate-50 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-3 rounded-xl font-bold text-xs uppercase tracking-widest text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-all active:scale-95"
          >
            Cancelar
          </button>
          {collectionName === 'employees' && !person && (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading}
              className="px-8 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs uppercase tracking-widest transition-all active:scale-95 disabled:opacity-50 flex items-center gap-2 shadow-lg shadow-emerald-500/20"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <i className="bi bi-check-all text-lg" />
              )}
              Salvar e Selecionar
            </button>
          )}
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading}
            className="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-black text-xs uppercase tracking-widest transition-all active:scale-95 disabled:opacity-50 flex items-center gap-2"
          >
            {loading && (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            )}
            {person ? 'Salvar Alterações' : `Criar ${title}`}
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

export default PersonFormModal;
