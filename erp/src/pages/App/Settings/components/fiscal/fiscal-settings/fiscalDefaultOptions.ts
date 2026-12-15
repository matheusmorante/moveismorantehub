export interface FiscalSelectOption {
  value: string;
  label: string;
}

export const DEFAULT_FISCAL_DEFAULTS = {
  ncm: '94036000',
  cest: '',
  cfop: '5102',
  cst: '103',
  icmsPercent: 0,
  origem: '0',
  pisCst: '99',
  cofinsCst: '99',
};

/** Origens da mercadoria (tabela padrão nacional). */
export const FISCAL_ORIGEM_OPTIONS: FiscalSelectOption[] = [
  { value: '0', label: '0 - Nacional, exceto as indicadas nos códigos 3, 4, 5 e 8' },
  { value: '1', label: '1 - Estrangeira - Importação direta, exceto a indicada no código 6' },
  {
    value: '2',
    label: '2 - Estrangeira - Adquirida no mercado interno, exceto a indicada no código 7',
  },
  {
    value: '3',
    label: '3 - Nacional, mercadoria ou bem com Conteúdo de Importação superior a 40%',
  },
  {
    value: '4',
    label:
      '4 - Nacional, cuja produção tenha sido feita em conformidade com os processos produtivos básicos',
  },
  {
    value: '5',
    label: '5 - Nacional, mercadoria ou bem com Conteúdo de Importação inferior ou igual a 40%',
  },
  {
    value: '6',
    label:
      '6 - Estrangeira - Importação direta, sem similar nacional, constante em lista da CAMEX',
  },
  {
    value: '7',
    label:
      '7 - Estrangeira - Adquirida no mercado interno, sem similar nacional, constante em lista da CAMEX',
  },
  {
    value: '8',
    label: '8 - Nacional, mercadoria ou bem com Conteúdo de Importação superior a 70%',
  },
];

/** CSOSN (Situação da Operação no Simples Nacional). */
export const FISCAL_CSOSN_OPTIONS: FiscalSelectOption[] = [
  { value: '101', label: '101 - Tributada pelo Simples Nacional com permissão de crédito' },
  { value: '102', label: '102 - Tributada pelo Simples Nacional sem permissão de crédito' },
  {
    value: '103',
    label: '103 - Isenção do ICMS no Simples Nacional para faixa de receita bruta',
  },
  { value: '201', label: '201 - Tributada pelo Simples Nacional com permissão de crédito e ST' },
  { value: '202', label: '202 - Tributada pelo Simples Nacional sem permissão de crédito e ST' },
  { value: '300', label: '300 - Imune' },
  { value: '400', label: '400 - Não tributada pelo Simples Nacional' },
  {
    value: '500',
    label: '500 - ICMS cobrado anteriormente por substituição tributária (Substituído)',
  },
  { value: '900', label: '900 - Outros' },
];

/** CSTs de PIS/COFINS comuns. */
export const FISCAL_PIS_COFINS_CST_OPTIONS: FiscalSelectOption[] = [
  { value: '49', label: '49 - Outras Operações de Saída' },
  { value: '07', label: '07 - Operação Isenta da Contribuição' },
  { value: '08', label: '08 - Operação Sem Incidência da Contribuição' },
  { value: '09', label: '09 - Operação com Suspensão da Contribuição' },
  { value: '01', label: '01 - Operação Tributável com Alíquota Básica' },
  { value: '02', label: '02 - Operação Tributável com Alíquota Diferenciada' },
  {
    value: '03',
    label: '03 - Operação Tributável com Alíquota por Unidade de Medida de Produto',
  },
  { value: '04', label: '04 - Operação Tributável Monofásica (Alíquota Zero)' },
  { value: '06', label: '06 - Operação Tributável com Alíquota Zero' },
  { value: '99', label: '99 - Outras Operações' },
];

/** CESTs comuns relacionados a móveis/colchões (ST no PR quando aplicável). */
export const FISCAL_COMMON_CEST_OPTIONS: FiscalSelectOption[] = [
  { value: '', label: 'Sem Substituição Tributária (Nenhum / Nulo)' },
  { value: '2806100', label: '28.061.00 - Colchões e box-springs (Sujeitos a ST)' },
  { value: '2806200', label: '28.062.00 - Suportes para camas (Estrados)' },
];
