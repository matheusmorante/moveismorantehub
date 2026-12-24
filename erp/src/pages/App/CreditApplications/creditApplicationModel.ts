import { z } from 'zod';

export const STATES = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'] as const;
export const EMPLOYMENT_NATURE_OPTIONS = ['Assalariado(a)', 'Empresário(a)', 'Autônomo(a)', 'Aposentado(a)'] as const;
export const SEX_OPTIONS = ['Feminino', 'Masculino', 'Outro', 'Prefiro não informar'] as const;
export const MARITAL_STATUS_OPTIONS = ['Casado', 'Divorciado', 'Solteiro', 'União estável', 'Viúvo'] as const;
export const EDUCATION_LEVEL_OPTIONS = ['Analfabeto', 'Doutorado', 'Fundamental completo', 'Fundamental incompleto', 'Médio completo', 'Médio incompleto', 'Mestrado', 'Pós-graduado', 'Superior completo', 'Superior incompleto'] as const;
export const RESIDENCE_STATUS_OPTIONS = ['Própria quitada', 'Própria financiada', 'Alugada', 'Pais', 'Funcional', 'Outros'] as const;
export const DOCUMENT_TYPE_OPTIONS = ['Identidade', 'Habilitação', 'Carteira classe', 'RNE'] as const;
// TODO(pendencias-crediario.md): completar os 3 trechos faltantes de OCCUPATION_OPTIONS.
export const OCCUPATION_OPTIONS = [
  'Administrador',
  'Advogado',
  'Agenciador de propaganda',
  'Agente',
  'Ajudantes diversos',
  'Alfaiate, costureira e tricoteira',
  'Analista',
  'Analista contábil e de crédito',
  'Analista de sistemas',
  'Aposentado',
  'Artesão',
  'Ascensorista',
  'Assistente',
  'Assistente administrativo e assemelhados',
  'Assistente social',
  'Auditor',
  'Auxiliar',
  'Auxiliar de escritório e assemelhados',
  'Auxiliar de laboratório',
  'Bibliotecário, arquivista e museólogo',
  'Biólogo e bioquímico',
  'Bolsista, estagiário e assemelhados',
  'Bombeiro',
  'Cabeleireiro',
  'Caixa',
  'Camareiro e porteiro',
  'Cantor e compositor',
  'Carteiro',
  'Comissário de bordo',
  'Compradores e agentes de compras',
  'Consultor de vendas / vendedor',
  'Contador',
  'Coordenador',
  'Corretor',
  'Costureira',
  'Cozinheiro e garçom',
  'Decorador e paisagista',
  'Delegado de polícia',
  'Demonstrador de produtos',
  'Desenhista técnico',
  'Despachante (todo tipo, inclusive aduaneiro)',
  'Detetive particular',
  'Diretor',
  'Dona de casa',
  'Economista',
  'Eletricista',
  'Empregado doméstico',
  'Encanador',
  'Enfermeiro e nutricionista',
  'Engenheiro',
  'Estatístico',
  'Esteticista',
  'Estudantes sem rendimentos próprios',
  'Farmacêutico',
  'Faxineiro',
  'Feirante',
  'Frentista',
  'Funcionário público civil aposentado',
  'Garagista',
  'Gari da prefeitura',
  'Geógrafo',
  'Geólogo',
  'Gerente',
  'Jardineiro',
  'Joalheiros, ourives e pedristas',
  'Jornaleiro',
  'Jornalista',
  'Lavadeira',
  'Lavador de veículos',
  'Manicure',
  'Manobrista',
  'Maquiador',
  'Marceneiro e auxiliares de marcenaria',
  'Massagista',
  'Matemática e atuário',
  'Mecânico',
  'Músico (maestro e instrumentista)',
  'Nadador ou técnico',
  'Odontológico (dentista)',
  'Office-boy',
  'Operador de telemarketing',
  'Outros',
  'Passadeira',
  'Pedagogo',
  'Pedreiro',
  'Pensionista',
  'Pintor',
  'Porteiro',
  'Professor',
  'Profissional da saúde',
  'Promotor de vendas',
  'Proprietário de estabelecimento de prestação de serviços',
  'Protético',
  'Psicólogo',
  'Publicitário e propagandista',
  'Recepcionistas',
  'Representante comercial',
  'Representantes de vendas de produtos de beleza (Avon, Natura, Amye, etc.)',
  'Sacerdote ou membro da religião católica',
  'Sapateiro',
  'Secretárias',
  'Segurança',
  'Serventes',
  'Sociólogo (cientista/analista político, arqueólogo e cientista da sociedade)',
  'Soldador e ferreiros',
  'Supervisores e inspetores',
  'Tabelião',
  'Taxista',
  'Técnico',
  'Telefonista',
  'Trabalhador agrícola',
  'Vendedor pracista e camelô',
  'Veterinário e zootecnista',
] as const;
export const BANK_OPTIONS = [
  'Ailos Cooperativa de Crédito',
  'Amazônia',
  'Asaas',
  'Banco Caixa Geral - Brasil S.A.',
  'Banco de Brasília',
  'Banco de la Nación Argentina',
  'Banco Inter S.A.',
  'Banco Itaú BBA S.A.',
  'Banco Neon',
  'Banco Pan',
  'Banco Paulista S.A.',
  'Banco Ribeirão Preto',
  'Banco Sicoob',
  'Banco Votorantim S.A.',
  'Banco XP SA',
  'Banese',
  'Banestes',
  'Bankly - Acesso Soluções de Pagamento',
  'Banpará',
  'Banrisul',
  'Bco Agibank S.A.',
  'Bco Itaubank S.A.',
  'Bco Rendimento S.A.',
  'BM Tricury',
  'BMG',
  'BMP SCMEPP Ltda',
  'BNDES',
  'Bocom BBM',
  'Bradesco',
  'Bradesco BBI',
  'Brasil',
  'BS2 Bonsucesso',
  'BTG Pactual',
  'Caixa Econômica Federal',
  'Capital',
  'CCB Brasil',
  'CCR Coopavel',
  'CCR de Abelardo Luz',
  'Centralcredi',
  'Cifra S.A.',
  'Citibank',
  'Clássico',
  'CloudWalk IP Ltda',
  'Cora SCD',
  'Credialiança',
  'Credicoamo',
  'Credisan CC',
  'Crediseara',
  'Cresol',
  'C6 Bank',
  'Itaú',
  'J. Safra',
  'Mercado Pago',
  'Mercantil do Brasil',
  'NBC Bank',
  'Nordeste do Brasil',
  'Nu Pagamentos S.A.',
  'Original',
  'PagBank',
  'Pay IP S.A.',
  'PicPay Instituição de Pagamento',
  'Primacredi - Cooperativa de Crédito',
  'QI Sociedade de Crédito Direto S.A.',
  'Safra',
  'Santander',
  'Scotiabank Brasil',
  'Senff S.A.',
  'Sicred',
  'Stone Pagamentos S.A.',
  'Tokio - Mitsubishi',
  'Topázio',
  'Unicred - Norte do Paraná',
  'Unicred do Brasil',
  'Uniprime Coopcentral',
] as const;
export const isSalariedEmployment = (value: string | null | undefined) => value === 'Assalariado(a)' || value === 'Assalariado';
const required = (max: number) => z.string().trim().min(1, 'Campo obrigatório').max(max, `Máximo de ${max} caracteres`);
const optional = (max: number) => z.string().trim().max(max, `Máximo de ${max} caracteres`);
const uf = z.string().refine((value) => STATES.some((state) => state === value), 'Selecione uma UF');

export const creditApplicationSchema = z.object({
  full_name: required(150), cpf: optional(20).refine((value) => !value || value.replace(/\D/g, '').length === 11, 'Informe um CPF com 11 dígitos'),
  document_type: required(60), rg: required(40), birth_date: required(10).refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && value <= new Date().toLocaleDateString('en-CA'), 'Informe uma data válida'),
  birth_uf: uf, rg_uf: uf, mother_name: required(150), sex: required(40),
  marital_status: required(60), education_level: required(80),
  postcode: required(15).refine((value) => value.replace(/\D/g, '').length === 8, 'Informe um CEP com 8 dígitos'),
  street: required(200), address_number: required(30), neighborhood: required(100), city: required(100), address_uf: uf,
  complement: required(150), residence_status: required(80),
  phone_1: optional(30), phone_1_owner: optional(150), phone_2: optional(30), phone_2_owner: optional(150),
  employment_status: required(80).refine(
    (value) => EMPLOYMENT_NATURE_OPTIONS.some((option) => option === value),
    'Selecione a natureza da ocupação'
  ),
  occupation: optional(120), company_name: optional(150),
  service_time: optional(60), commercial_phone: optional(30),
  income: z.number().min(0).max(999999999999.99).nullable(),
  has_bank_account: z.enum(['', 'sim', 'nao']), bank_name: optional(100), bank_branch: optional(30),
}).superRefine((data, ctx) => {
  if (isSalariedEmployment(data.employment_status)) {
    if (!data.occupation.trim()) ctx.addIssue({ code: 'custom', path: ['occupation'], message: 'Campo obrigatório' });
    if (!data.company_name.trim()) ctx.addIssue({ code: 'custom', path: ['company_name'], message: 'Campo obrigatório' });
    if (!data.service_time.trim()) ctx.addIssue({ code: 'custom', path: ['service_time'], message: 'Campo obrigatório' });
    if (!data.commercial_phone.trim()) ctx.addIssue({ code: 'custom', path: ['commercial_phone'], message: 'Campo obrigatório' });
  }
  if (data.income === null || data.income <= 0) {
    ctx.addIssue({ code: 'custom', path: ['income'], message: 'Campo obrigatório' });
  }
  if (data.has_bank_account === '') {
    ctx.addIssue({ code: 'custom', path: ['has_bank_account'], message: 'Campo obrigatório' });
  } else if (data.has_bank_account === 'sim') {
    if (!data.bank_name.trim()) ctx.addIssue({ code: 'custom', path: ['bank_name'], message: 'Campo obrigatório' });
    if (!data.bank_branch.trim()) ctx.addIssue({ code: 'custom', path: ['bank_branch'], message: 'Campo obrigatório' });
  }
});

export type CreditApplicationValues = z.infer<typeof creditApplicationSchema>;
export type CreditApplicationRecord = Omit<CreditApplicationValues, 'has_bank_account'> & {
  id: string; created_at: string; has_bank_account: boolean | null;
};
export type CreditApplicationSummary = Pick<CreditApplicationRecord, 'id' | 'full_name' | 'phone_1' | 'phone_2' | 'created_at'>;

export const emptyCreditApplication: CreditApplicationValues = {
  full_name: '', cpf: '', document_type: '', rg: '', birth_date: '', birth_uf: '', rg_uf: '', mother_name: '', sex: '',
  marital_status: '', education_level: '', postcode: '', street: '', address_number: '', neighborhood: '',
  city: '', address_uf: '', complement: '', residence_status: '', phone_1: '', phone_1_owner: '',
  phone_2: '', phone_2_owner: '', employment_status: '', occupation: '', company_name: '',
  service_time: '', commercial_phone: '', income: null,
  has_bank_account: '', bank_name: '', bank_branch: '',
};

export function creditApplicationValues(record?: CreditApplicationRecord): CreditApplicationValues {
  if (!record) return { ...emptyCreditApplication };
  const values = { ...emptyCreditApplication };
  for (const key of Object.keys(values) as Array<keyof CreditApplicationValues>) {
    if (key === 'has_bank_account' || key === 'income') continue;
    (values[key] as string) = record[key] ?? '';
  }
  values.income = record.income == null ? null : Number(record.income);
  values.has_bank_account = record.has_bank_account == null ? '' : record.has_bank_account ? 'sim' : 'nao';
  return values;
}

export function creditApplicationPayload(values: CreditApplicationValues) {
  const isSalaried = isSalariedEmployment(values.employment_status);
  const hasBankAccount = values.has_bank_account === 'sim';
  const result: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(values)) {
    if (!isSalaried && (key === 'occupation' || key === 'company_name' || key === 'service_time' || key === 'commercial_phone')) {
      result[key] = null;
      continue;
    }
    if (!hasBankAccount && (key === 'bank_name' || key === 'bank_branch')) {
      result[key] = null;
      continue;
    }
    result[key] = key === 'has_bank_account' ? (value === '' ? null : value === 'sim')
      : typeof value === 'string' ? value.trim() || null : value;
  }
  return result;
}
