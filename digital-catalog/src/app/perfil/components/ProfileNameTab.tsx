'use client';
import type React from 'react';
import { Loader2, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TabsContent } from '@/components/ui/tabs';
import type { ProfileNameUpdateStatus } from '@/shared-utils/profileNameUpdateLock';

interface ProfileNameTabProps {
  fullName: string;
  email?: string;
  profileNameUpdateStatus: ProfileNameUpdateStatus;
  onFullNameChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

/** Aba de dados pessoais permitindo editar o nome completo com exibição somente leitura do e-mail. */
export default function ProfileNameTab({
  fullName,
  email,
  profileNameUpdateStatus,
  onFullNameChange,
  onSubmit,
}: ProfileNameTabProps) {
  return (
    <TabsContent value="nome">
      <Card className="border-gray-100 shadow-sm rounded-3xl overflow-hidden bg-white">
        <CardHeader className="border-b bg-gray-50/50 p-6">
          <CardTitle className="text-xl font-bold flex items-center gap-2 text-primary">
            <UserCheck className="h-5 w-5 text-primary" />
            Dados Pessoais
          </CardTitle>
          <CardDescription>
            Atualize seu nome completo exibido no perfil e nos pedidos.
          </CardDescription>
        </CardHeader>

        <form noValidate onSubmit={onSubmit}>
          <CardContent className="p-6 space-y-6">
            <div className="space-y-2 max-w-xl">
              <Label htmlFor="fullName" className="font-bold text-gray-700">
                Nome Completo
              </Label>
              <Input
                id="fullName"
                value={fullName}
                onChange={(e) => onFullNameChange(e.target.value)}
                placeholder="Seu nome completo"
                className="h-12 rounded-xl border-gray-200 bg-gray-50/30 focus:bg-white text-base font-semibold"
                disabled={profileNameUpdateStatus !== 'idle'}
                required
              />
            </div>

            {profileNameUpdateStatus === 'uncertain' && (
              <div role="status" aria-live="polite" className="space-y-2 text-sm text-muted-foreground">
                <p>
                  A atualização do nome ainda não foi confirmada. O pedido pode continuar em
                  andamento; aguarde e não envie outra alteração.
                </p>
                <p>
                  Recarregar não confirma se o pedido anterior terminou. Confira o nome exibido no
                  perfil antes de tentar salvar novamente.
                </p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="text-primary hover:underline"
                >
                  Recarregar para conferir
                </button>
              </div>
            )}

            <div className="space-y-2 max-w-xl">
              <Label htmlFor="currentEmailDisplay" className="font-bold text-gray-700">
                E-mail Cadastrado (Somente leitura)
              </Label>
              <Input
                id="currentEmailDisplay"
                value={email || ''}
                disabled
                className="h-12 rounded-xl bg-gray-100 text-gray-500 font-semibold cursor-not-allowed"
              />
            </div>
          </CardContent>

          <CardFooter className="p-6 border-t bg-gray-50/30 flex justify-end">
            <Button
              type="submit"
              size="lg"
              className="rounded-xl font-bold h-12 px-8 bg-primary hover:bg-primary/90 text-white"
              disabled={profileNameUpdateStatus !== 'idle'}
              aria-busy={profileNameUpdateStatus !== 'idle'}
            >
              {profileNameUpdateStatus !== 'idle' ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {profileNameUpdateStatus === 'uncertain'
                    ? 'Aguardando confirmação...'
                    : 'Salvando...'}
                </>
              ) : (
                'Salvar Alterações de Nome'
              )}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </TabsContent>
  );
}
