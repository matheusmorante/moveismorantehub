import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '@/context/AuthContext';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import type { AppSettings } from '@/pages/utils/settingsService';
import { whatsappGraphService } from '@/pages/utils/whatsappGraphService';
import {
  whatsappConnectionFormSchema,
  whatsappTemplatesQueryFormSchema,
  whatsappTemplateTestCommandSchema,
} from '../../../../../../../shared-utils/messagingFormSchemas';
import { withTimeout } from '../../../../../../../shared-utils/withTimeout';
import { getWhatsAppTemplateSampleVariables } from './whatsappTemplateVariables';

const DEFAULT_WHATSAPP_CONFIG = {
  phoneNumberId: '',
  wabaId: '',
  catalogId: '',
  sendMode: 'wame' as const,
  templateNameOrderConfirmation: '',
  templateLanguage: 'pt_BR',
  templateVariableCount: 7,
};

interface UseWhatsAppConfigSectionParams {
  settings: AppSettings;
  onChange: (path: string, value: any) => void;
}

/** Gerencia validações Zod, proteções de concorrência e ações da API do WhatsApp nas configurações. */
export function useWhatsAppConfigSection({ settings, onChange }: UseWhatsAppConfigSectionParams) {
  const [isTesting, setIsTesting] = useState(false);
  const [isTestingTemplate, setIsTestingTemplate] = useState(false);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(false);
  const [fetchedTemplates, setFetchedTemplates] = useState<any[]>([]);
  const [testPhone, setTestPhone] = useState('');
  const [operationError, setOperationError] = useState('');
  const [working, setWorking] = useState(false);

  const config = settings.whatsappConfig || DEFAULT_WHATSAPP_CONFIG;
  const connectionForm = useZodForm(whatsappConnectionFormSchema, config);
  const queryForm = useZodForm(whatsappTemplatesQueryFormSchema, config);
  const templateForm = useZodForm(whatsappTemplateTestCommandSchema, {
    phone: testPhone,
    template: config.templateNameOrderConfirmation || '',
    language: config.templateLanguage || 'pt_BR',
    variableCount: config.templateVariableCount ?? 7,
    config,
  });

  const inFlight = useRef(false);
  const active = useRef(true);
  const completedSends = useRef(new Set<string>());
  const { user } = useAuth();
  const identity = [
    user?.id,
    config.phoneNumberId,
    config.wabaId,
    config.templateNameOrderConfirmation,
    config.templateLanguage,
    config.templateVariableCount,
    testPhone,
  ];
  const context = useRef({ identity });
  if (context.current.identity.some((value, index) => value !== identity[index])) {
    context.current = { identity };
  }

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  useEffect(() => {
    setFetchedTemplates([]);
  }, [user?.id, config.wabaId]);

  const showFormError = (errors: Parameters<typeof flattenFormErrors>[0]) => {
    const message = Object.values(flattenFormErrors(errors))[0];
    setOperationError(message);
    toast.warning(message);
  };

  const handleFieldChange = (field: string, value: any) => {
    if (!inFlight.current) onChange('whatsappConfig.' + field, value);
  };

  const run = async (
    kind: 'connection' | 'templates' | 'send',
    action: (current: () => boolean) => Promise<unknown>
  ) => {
    if (inFlight.current) return false;
    if (!user?.id) {
      setOperationError('Aguarde a confirmação da sessão.');
      return false;
    }
    inFlight.current = true;
    setWorking(true);
    setOperationError('');
    setIsTesting(kind === 'connection');
    setIsLoadingTemplates(kind === 'templates');
    setIsTestingTemplate(kind === 'send');
    const submitted = context.current;
    const current = () => active.current && context.current === submitted;
    try {
      return await action(current);
    } catch (error) {
      if (current()) {
        const message =
          error instanceof Error ? error.message : 'Não foi possível confirmar a operação.';
        setOperationError(message);
        toast.error(message);
      }
      return false;
    } finally {
      inFlight.current = false;
      if (active.current) {
        setWorking(false);
        setIsTesting(false);
        setIsLoadingTemplates(false);
        setIsTestingTemplate(false);
      }
    }
  };

  const handleTestConnection = () =>
    run('connection', async (current) =>
      connectionForm.validateAndRun(
        config,
        async (values) => {
          const result = await withTimeout(
            whatsappGraphService.testConnection(values),
            20_000,
            null,
            'Conexão WhatsApp'
          );
          if (!current()) return false;
          if (!result || !result.id) {
            throw new Error('A conexão não devolveu confirmação do telefone. Tente novamente.');
          }
          if (result.id !== values.phoneNumberId) {
            throw new Error('A resposta pertence a outro telefone. Confira a configuração.');
          }
          if (result.code_verification_status === 'NOT_VERIFIED') {
            toast.warning(
              'Conexão confirmada; conclua a verificação do número no painel da Meta antes de enviar mensagens.'
            );
          } else {
            toast.success('Conexão com WhatsApp API estabelecida com sucesso! ✅');
          }
          return true;
        },
        (errors) => {
          if (current()) showFormError(errors);
        }
      )
    );

  const handleFetchTemplates = () =>
    run('templates', async (current) =>
      queryForm.validateAndRun(
        config,
        async (values) => {
          const list = await withTimeout(
            whatsappGraphService.fetchMessageTemplates(values),
            20_000,
            null,
            'Modelos WhatsApp'
          );
          if (!current()) return false;
          if (!Array.isArray(list)) {
            throw new Error('A consulta dos modelos não foi confirmada. Tente novamente.');
          }
          setFetchedTemplates(list);
          if (!list.length) toast.info('Nenhum modelo encontrado no WABA informado.');
          else toast.success(list.length + ' modelo(s) encontrado(s) na sua conta Meta!');
          return true;
        },
        (errors) => {
          if (current()) showFormError(errors);
        }
      )
    );

  const handleTestTemplateSend = () =>
    run('send', async (current) =>
      templateForm.validateAndRun(
        {
          phone: testPhone,
          template: config.templateNameOrderConfirmation || '',
          language: config.templateLanguage || 'pt_BR',
          variableCount: config.templateVariableCount ?? 7,
          config,
        },
        async (values) => {
          const key = JSON.stringify([
            values.phone,
            values.template,
            values.language,
            values.variableCount,
            values.config.phoneNumberId,
          ]);
          if (completedSends.current.has(key)) {
            throw new Error(
              'Este teste já foi enviado ou ficou sem confirmação. Confira as mensagens antes de repetir.'
            );
          }
          const params = getWhatsAppTemplateSampleVariables(values.variableCount);
          let result;
          try {
            result = await withTimeout(
              whatsappGraphService.sendTemplateMessage(
                values.phone,
                values.template,
                params,
                values.language,
                values.config,
                'settings_test'
              ),
              30_000,
              null,
              'Teste de mensagem WhatsApp'
            );
          } catch (error) {
            if (
              !error ||
              typeof error !== 'object' ||
              !('confirmedFailure' in error) ||
              error.confirmedFailure !== true
            ) {
              completedSends.current.add(key);
            }
            throw error;
          }
          completedSends.current.add(key);
          if (!current()) return false;
          if (!result?.messages?.[0]?.id) {
            throw new Error('O envio não foi confirmado. Confira o WhatsApp antes de repetir.');
          }
          toast.success('Mensagem de teste confirmada pela Meta. Verifique seu WhatsApp.');
          return true;
        },
        (errors) => {
          if (current()) showFormError(errors);
        }
      )
    );

  return {
    config,
    isTesting,
    isTestingTemplate,
    isLoadingTemplates,
    fetchedTemplates,
    testPhone,
    setTestPhone,
    operationError,
    working,
    handleFieldChange,
    handleTestConnection,
    handleFetchTemplates,
    handleTestTemplateSend,
  };
}
