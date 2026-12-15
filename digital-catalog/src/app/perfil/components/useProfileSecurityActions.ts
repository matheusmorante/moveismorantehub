'use client';
import { useState, type MutableRefObject } from 'react';
import type React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { supabase } from '@/lib/supabase/client';
import { catalogPasswordReauthenticationFormSchema } from '@/shared-utils/accountFormSchemas';
import {
  catalogPasswordRecoveryFormSchema,
  passwordRecoveryEmailSchema,
} from '@/shared-utils/authFormSchemas';
import { waitForAuthOperation } from '@/shared-utils/authOperationTimeout';
import { getProfileNameUpdateStatus } from '@/shared-utils/profileNameUpdateLock';

interface UseProfileSecurityActionsParams {
  userEmail?: string;
  accountInFlightRef: MutableRefObject<boolean>;
  logout: () => Promise<{ error?: { message: string } | null } | undefined>;
}

/** Gerencia alteração de senha, recuperação via código OTP e encerramento de sessão. */
export function useProfileSecurityActions({
  userEmail,
  accountInFlightRef,
  logout,
}: UseProfileSecurityActionsParams) {
  const router = useRouter();
  const [passwordMode, setPasswordMode] = useState<'with_current' | 'forgot_code'>('with_current');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const [passwordOtpCode, setPasswordOtpCode] = useState('');
  const [sendingPasswordCode, setSendingPasswordCode] = useState(false);
  const [verifyingPasswordCode, setVerifyingPasswordCode] = useState(false);

  const currentPasswordForm = useZodForm(catalogPasswordReauthenticationFormSchema, {
    email: userEmail || '',
    password: newPassword,
    confirmation: confirmPassword,
    currentPassword,
  });
  const passwordEmailForm = useZodForm(passwordRecoveryEmailSchema, { email: userEmail || '' });
  const passwordCodeForm = useZodForm(catalogPasswordRecoveryFormSchema, {
    email: userEmail || '',
    code: passwordOtpCode,
    password: newPassword,
    confirmation: confirmPassword,
  });

  const runSecurityOperation = async (operation: () => Promise<unknown>) => {
    if (accountInFlightRef.current || getProfileNameUpdateStatus() !== 'idle') {
      toast.info(
        'Já existe uma alteração da conta aguardando resposta. Aguarde antes de iniciar outra ação.'
      );
      return;
    }
    accountInFlightRef.current = true;
    try {
      await operation();
    } finally {
      accountInFlightRef.current = false;
    }
  };

  const handlePasswordUpdateWithCurrentPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSecurityOperation(() =>
      currentPasswordForm.validateAndRun(
        {
          email: userEmail || '',
          password: newPassword,
          confirmation: confirmPassword,
          currentPassword,
        },
        async (validated) => {
          setUpdatingPassword(true);
          try {
            const { error: authError } = await waitForAuthOperation(
              supabase.auth.signInWithPassword({
                email: validated.email,
                password: validated.currentPassword,
              }),
              'perfil:confirmar-senha-atual'
            );
            if (authError) throw new Error('A senha atual digitada está incorreta.');
            const { error: updateError } = await waitForAuthOperation(
              supabase.auth.updateUser({ password: validated.password }),
              'perfil:alterar-senha'
            );
            if (updateError) throw new Error(updateError.message);
            toast.success('Senha alterada com sucesso!');
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
          } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Erro ao atualizar a senha.');
          } finally {
            setUpdatingPassword(false);
          }
        },
        (errors) => toast.error(Object.values(flattenFormErrors(errors))[0])
      )
    );
  };

  const handleRequestPasswordCode = async () => {
    await runSecurityOperation(() =>
      passwordEmailForm.validateAndRun(
        { email: userEmail || '' },
        async (validated) => {
          setPasswordMode('forgot_code');
          setSendingPasswordCode(true);
          try {
            const { error } = await waitForAuthOperation(
              supabase.auth.resetPasswordForEmail(validated.email),
              'perfil:solicitar-codigo-senha'
            );
            if (error) throw new Error(error.message);
            toast.success(
              `Código enviado para ${validated.email}! Insira o código e defina sua nova senha.`
            );
          } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Erro ao enviar código.');
          } finally {
            setSendingPasswordCode(false);
          }
        },
        (errors) => toast.error(Object.values(flattenFormErrors(errors))[0])
      )
    );
  };

  const handleVerifyPasswordCodeAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSecurityOperation(() =>
      passwordCodeForm.validateAndRun(
        {
          email: userEmail || '',
          code: passwordOtpCode,
          password: newPassword,
          confirmation: confirmPassword,
        },
        async (validated) => {
          setVerifyingPasswordCode(true);
          try {
            const { error: otpError } = await waitForAuthOperation(
              supabase.auth.verifyOtp({
                email: validated.email,
                token: validated.code,
                type: 'recovery',
              }),
              'perfil:verificar-codigo-senha'
            );
            if (otpError) throw new Error(otpError.message);
            const { error: updateError } = await waitForAuthOperation(
              supabase.auth.updateUser({ password: validated.password }),
              'perfil:redefinir-senha'
            );
            if (updateError) throw new Error(updateError.message);
            toast.success('Senha redefinida com sucesso via código de e-mail!');
            setPasswordMode('with_current');
            setPasswordOtpCode('');
            setNewPassword('');
            setConfirmPassword('');
          } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Código inválido ou expirado.');
          } finally {
            setVerifyingPasswordCode(false);
          }
        },
        (errors) => toast.error(Object.values(flattenFormErrors(errors))[0])
      )
    );
  };

  const handleLogoutAccount = async () => {
    await runSecurityOperation(async () => {
      try {
        const result = await waitForAuthOperation(logout(), 'perfil:sair');
        if (result?.error) throw new Error(result.error.message);
        toast.success('Você saiu da sua conta.');
        router.push('/');
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Não foi possível sair da conta.');
      }
    });
  };

  return {
    passwordMode,
    setPasswordMode,
    currentPassword,
    setCurrentPassword,
    newPassword,
    setNewPassword,
    confirmPassword,
    setConfirmPassword,
    updatingPassword,
    passwordOtpCode,
    setPasswordOtpCode,
    sendingPasswordCode,
    verifyingPasswordCode,
    handlePasswordUpdateWithCurrentPassword,
    handleRequestPasswordCode,
    handleVerifyPasswordCodeAndSave,
    handleLogoutAccount,
  };
}
