import type { FreightContractResponsible } from '../../../../../../../../shared-utils/fiscalTransportModel';

export interface TransportModalInfo {
  title: string;
  tooltip: string;
  description: string;
  sefazRule: string;
}

export function getTransportModalInfo(
  modFrete: string,
  freightContractResponsible?: FreightContractResponsible
): TransportModalInfo {
  switch (modFrete) {
    case '3':
      return {
        title: 'Modalidade Fiscal: 3 — Transporte próprio por conta do remetente',
        tooltip:
          'A entrega é realizada pela própria empresa. Não é necessário cadastrar uma transportadora terceirizada.',
        description:
          'A mercadoria é entregue pela própria empresa remetente; não preencha dados de transportadora terceirizada.',
        sefazRule:
          'Modalidade 3 — Transporte próprio por conta do remetente. Aplicável quando a entrega é realizada com veículos ou equipe próprios da empresa.',
      };
    case '4':
      return {
        title: 'Modalidade Fiscal: 4 — Transporte próprio por conta do destinatário',
        tooltip:
          'Indica transporte realizado diretamente pelo adquirente (retirada). Não gera grupo de transportadora.',
        description:
          'A retirada e o transporte da mercadoria são realizados pelo próprio cliente (destinatário). Não há contratação de transportadora terceirizada.',
        sefazRule:
          'Modalidade 4 — Transporte próprio por conta do destinatário. Use quando a NF-e 55 indicar explicitamente que o destinatário realiza o transporte.',
      };
    case '9':
      return {
        title: 'Modalidade Fiscal: 9 — Sem ocorrência de transporte',
        tooltip: 'Venda presencial sem frete. Nenhum grupo de transportador é gerado no XML.',
        description:
          'Operação presencial no balcão sem circulação de transporte rodoviário ou entrega associada à nota fiscal.',
        sefazRule:
          'Modalidade 9 — Sem ocorrência de transporte. No emissor, aplica-se à NF-e 55 e à NFC-e 65 quando o controle “Informar entrega?” está desligado.',
      };
    default:
      return {
        title: `Modalidade Fiscal: ${modFrete} — Transportador terceirizado`,
        tooltip: 'Transporte realizado por empresa transportadora terceirizada contratada.',
        description:
          'Frete realizado por transportadora terceirizada, exigindo preenchimento dos dados do transportador (CNPJ/CPF, razão social, IE e endereço).',
        sefazRule: `Modalidade ${modFrete} — Contratação de frete terceirizado (${
          freightContractResponsible === 'RECIPIENT'
            ? 'FOB - Destinatário'
            : freightContractResponsible === 'THIRD_PARTY'
              ? 'Terceiros'
              : 'CIF - Remetente'
        }).`,
      };
  }
}
