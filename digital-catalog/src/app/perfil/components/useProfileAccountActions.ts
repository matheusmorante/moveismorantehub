'use client';
import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { useAuth } from '@/hooks/use-auth';
import { supabase } from '@/lib/supabase/client';
import {
  accountEmailChangeFormSchema,
  accountNameFormSchema,
} from '@/shared-utils/accountFormSchemas';
import { passwordRecoveryCodeSchema } from '@/shared-utils/authFormSchemas';
import { waitForAuthOperation } from '@/shared-utils/authOperationTimeout';
import {
  finishProfileNameUpdate,
  getProfileNameUpdateStatus,
  subscribeProfileNameUpdateStatus,
  tryStartProfileNameUpdate,
  type ProfileNameUpdateStatus,
} from '@/shared-utils/profileNameUpdateLock';
import { useProfileSecurityActions } from './useProfileSecurityActions';

/** Centraliza estado de abas, validações RHF+Zod e operações de conta do catálogo digital. */
export function useProfileAccountActions() {
  const { user, loading: authLoading, logout } = useAuth();
  const router = useRouter();

  const [nameDraft, setNameDraft] = useState<{ userId: string; value: string } | null>(null);
  const fullName =
    nameDraft && nameDraft.userId === user?.id
      ? nameDraft.value
      : user?.user_metadata?.full_name || '';
  const setFullName = (value: string) => setNameDraft({ userId: user?.id || '', value });
  const [profileNameUpdateStatus, setProfileNameUpdateStatus] =
    useState<ProfileNameUpdateStatus>(getProfileNameUpdateStatus);

  const [emailStep, setEmailStep] = useState<1 | 2>(1);
  const [newEmail, setNewEmail] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [emailOtpCode, setEmailOtpCode] = useState('');
  const [sendingEmailCode, setSendingEmailCode] = useState(false);
  const [verifyingEmailCode, setVerifyingEmailCode] = useState(false);

  const nameForm = useZodForm(accountNameFormSchema, { fullName });
  const emailForm = useZodForm(accountEmailChangeFormSchema, {
    email: newEmail,
    confirmation: confirmEmail,
  });
  const emailCodeForm = useZodForm(passwordRecoveryCodeSchema, {
    email: newEmail,
    code: emailOtpCode,
  });
  const accountInFlight = useRef(false);

  useEffect(() => subscribeProfileNameUpdateStatus(setProfileNameUpdateStatus), []);

  const security = useProfileSecurityActions({
    userEmail: user?.email,
    accountInFlightRef: accountInFlight,
    logout,
  });

  const runAccountOperation = async (operation: () => Promise<unknown>) => {
    if (accountInFlight.current || getProfileNameUpdateStatus() !== 'idle') {
      toast.info('Já existe uma alteração da conta aguardando resposta. Aguarde antes de iniciar outra ação.');
      return;
    }
    accountInFlight.current = true;
    try {
      await operation();
    } finally {
      accountInFlight.current = false;
    }
  };

  const handleUpdateName = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAccountOperation(() =>
      nameForm.validateAndRun(
        { fullName },
        async (validated) => {
          if (!tryStartProfileNameUpdate()) {
            toast.info('Já existe uma atualização do nome aguardando resposta. Aguarde antes de enviar novamente.');
            return;
          }
          try {
            const { error } = await supabase.auth.updateUser({
              data: { full_name: validated.fullName },
            });
            if (error) throw new Error(error.message);
            toast.success('Nome atualizado com sucesso!');
          } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Erro ao atualizar o nome.');
          } finally {
            finishProfileNameUpdate();
          }
        },
        (errors) => toast.error(Object.values(flattenFormErrors(errors))[0])
      )
    );
  };

  const handleRequestEmailChangeCode = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAccountOperation(() =>
      emailForm.validateAndRun(
        { email: newEmail, confirmation: confirmEmail },
        async (validated) => {
          if (validated.email === user?.email?.trim().toLowerCase()) {
            toast.error('O novo e-mail é idêntico ao e-mail atual.');
            return;
          }
          setSendingEmailCode(true);
          try {
            const { error } = await waitForAuthOperation(
              supabase.auth.updateUser({ email: validated.email }),
              'perfil:solicitar-email'
            );
            if (error) throw new Error(error.message);
            toast.success(
              `Código/link de confirmação enviado para ${validated.email}! Insira o código recebido abaixo.`
            );
            setEmailStep(2);
          } catch (error) {
            toast.error(
              error instanceof Error ? error.message : 'Erro ao enviar código de verificação.'
            );
          } finally {
            setSendingEmailCode(false);
          }
        },
        (errors) => toast.error(Object.values(flattenFormErrors(errors))[0])
      )
    );
  };

  const handleVerifyEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAccountOperation(() =>
      emailCodeForm.validateAndRun(
        { email: newEmail, code: emailOtpCode },
        async (validated) => {
          setVerifyingEmailCode(true);
          try {
            const payload = { email: validated.email.toLowerCase(), token: validated.code };
            const { error } = await waitForAuthOperation(
              supabase.auth.verifyOtp({ ...payload, type: 'email_change' }),
              'perfil:verificar-email'
            );
            if (error) {
              const alternative = await waitForAuthOperation(
                supabase.auth.verifyOtp({ ...payload, type: 'email' }),
                'perfil:verificar-email-alternativo'
              );
              if (alternative.error) throw new Error(error.message);
            }
            toast.success('E-mail verificado e alterado com sucesso! Redirecionando para login...');
            const result = await waitForAuthOperation(logout(), 'perfil:sair-apos-email');
            if (result?.error) throw new Error(result.error.message);
            router.push('/auth/login?email_updated=true');
          } catch (error) {
            toast.error(
              error instanceof Error ? error.message : 'Código inválido ou expirado. Tente novamente.'
            );
          } finally {
            setVerifyingEmailCode(false);
          }
        },
        (errors) => toast.error(Object.values(flattenFormErrors(errors))[0])
      )
    );
  };

  return {
    user,
    authLoading,
    fullName,
    setFullName,
    profileNameUpdateStatus,
    emailStep,
    setEmailStep,
    newEmail,
    setNewEmail,
    confirmEmail,
    setConfirmEmail,
    emailOtpCode,
    setEmailOtpCode,
    sendingEmailCode,
    verifyingEmailCode,
    accountInFlight,
    handleUpdateName,
    handleRequestEmailChangeCode,
    handleVerifyEmailCode,
    ...security,
  };
}
