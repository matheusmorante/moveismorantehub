'use client';

import { Suspense } from 'react';
import {
  ArrowLeft,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ProfileAccountHeader from './components/ProfileAccountHeader';
import ProfileEmailTab from './components/ProfileEmailTab';
import ProfileNameTab from './components/ProfileNameTab';
import ProfilePasswordTab from './components/ProfilePasswordTab';
import { useProfileAccountActions } from './components/useProfileAccountActions';

function ProfileContent() {
  const account = useProfileAccountActions();

  if (!account.authLoading && !account.user) {
    return (
      <div className="container mx-auto px-4 py-16 flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6">
        <div className="h-16 w-16 bg-primary/10 rounded-full flex items-center justify-center text-primary">
          <Lock className="h-8 w-8" />
        </div>
        <div className="space-y-2 max-w-md">
          <h1 className="text-2xl font-bold text-gray-900">Acesso Restrito</h1>
          <p className="text-muted-foreground text-sm">
            Você precisa estar conectado à sua conta para visualizar e alterar suas configurações de
            perfil.
          </p>
        </div>
        <Button asChild size="lg" className="rounded-full px-8 font-bold">
          <Link href="/auth/login">Fazer Login</Link>
        </Button>
      </div>
    );
  }

  if (account.authLoading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-muted-foreground font-medium text-sm">Carregando seu perfil...</p>
      </div>
    );
  }

  const userName =
    account.fullName ||
    account.user?.user_metadata?.full_name ||
    account.user?.email ||
    'Usuário';
  const userInitials =
    userName
      .split(' ')
      .filter(Boolean)
      .map((namePart: string) => namePart[0])
      .join('')
      .toUpperCase()
      .substring(0, 2) || 'U';

  return (
    <div className="bg-gray-50/50 min-h-screen py-8 md:py-12">
      <div className="container mx-auto px-4 sm:px-8 md:px-12 max-w-5xl space-y-8">
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            asChild
            className="gap-2 text-muted-foreground hover:text-primary rounded-full"
          >
            <Link href="/">
              <ArrowLeft className="h-4 w-4" />
              Voltar para a Loja
            </Link>
          </Button>
          <Badge
            variant="outline"
            className="bg-white border-gray-200 text-gray-600 px-3 py-1 font-bold text-xs gap-1.5"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-green-600" />
            Conta Segura
          </Badge>
        </div>

        <ProfileAccountHeader
          userName={userName}
          userInitials={userInitials}
          email={account.user?.email}
          isAdmin={account.user?.email === 'matheusmorante002@gmail.com'}
          onLogout={account.handleLogoutAccount}
        />

        <Tabs defaultValue="nome" className="w-full space-y-6">
          <TabsList className="bg-white p-1.5 border border-gray-200 rounded-2xl w-full flex flex-wrap sm:flex-nowrap gap-1 h-auto shadow-2xs">
            <TabsTrigger
              value="nome"
              className="flex-1 py-3 font-extrabold text-xs sm:text-sm rounded-xl data-[state=active]:bg-primary data-[state=active]:text-white gap-2 transition-all"
            >
              <UserIcon className="h-4 w-4" />
              <span>Dados Pessoais</span>
            </TabsTrigger>

            <TabsTrigger
              value="email"
              className="flex-1 py-3 font-extrabold text-xs sm:text-sm rounded-xl data-[state=active]:bg-primary data-[state=active]:text-white gap-2 transition-all"
            >
              <Mail className="h-4 w-4" />
              <span>Alterar E-mail</span>
            </TabsTrigger>

            <TabsTrigger
              value="senha"
              className="flex-1 py-3 font-extrabold text-xs sm:text-sm rounded-xl data-[state=active]:bg-primary data-[state=active]:text-white gap-2 transition-all"
            >
              <KeyRound className="h-4 w-4" />
              <span>Segurança & Senha</span>
            </TabsTrigger>
          </TabsList>

          <ProfileNameTab
            fullName={account.fullName}
            email={account.user?.email}
            profileNameUpdateStatus={account.profileNameUpdateStatus}
            onFullNameChange={account.setFullName}
            onSubmit={account.handleUpdateName}
          />

          <ProfileEmailTab
            user={account.user}
            emailStep={account.emailStep}
            setEmailStep={account.setEmailStep}
            newEmail={account.newEmail}
            setNewEmail={account.setNewEmail}
            confirmEmail={account.confirmEmail}
            setConfirmEmail={account.setConfirmEmail}
            emailOtpCode={account.emailOtpCode}
            setEmailOtpCode={account.setEmailOtpCode}
            sendingEmailCode={account.sendingEmailCode}
            verifyingEmailCode={account.verifyingEmailCode}
            accountInFlight={account.accountInFlight}
            onRequestEmailChangeCode={account.handleRequestEmailChangeCode}
            onVerifyEmailCode={account.handleVerifyEmailCode}
          />

          <ProfilePasswordTab
            passwordMode={account.passwordMode}
            email={account.user?.email}
            currentPassword={account.currentPassword}
            newPassword={account.newPassword}
            confirmPassword={account.confirmPassword}
            passwordOtpCode={account.passwordOtpCode}
            sendingPasswordCode={account.sendingPasswordCode}
            verifyingPasswordCode={account.verifyingPasswordCode}
            updatingPassword={account.updatingPassword}
            onCurrentPasswordChange={account.setCurrentPassword}
            onNewPasswordChange={account.setNewPassword}
            onConfirmPasswordChange={account.setConfirmPassword}
            onPasswordOtpCodeChange={account.setPasswordOtpCode}
            onRequestPasswordCode={account.handleRequestPasswordCode}
            onUpdateWithCurrentPassword={account.handlePasswordUpdateWithCurrentPassword}
            onVerifyCodeAndSave={account.handleVerifyPasswordCodeAndSave}
            onReturnToCurrentPassword={() => {
              if (!account.accountInFlight.current) account.setPasswordMode('with_current');
            }}
          />
        </Tabs>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="text-muted-foreground font-medium text-sm">Carregando seu perfil...</p>
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
