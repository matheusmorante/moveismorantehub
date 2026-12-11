const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export const financialMonthKey = (year: number, month: number) =>
  `${year}-${String(month).padStart(2, '0')}`;

export const currentFinancialMonth = (now = new Date()) =>
  financialMonthKey(now.getFullYear(), now.getMonth() + 1);

export const financialMonthRange = (month: string) => {
  const [year, monthNumber] = month.split('-').map(Number);
  const lastDay = new Date(year, monthNumber, 0).getDate();
  return { startDate: `${month}-01`, endDate: `${month}-${lastDay}` };
};

export const financialMonthLabel = (month: string) => {
  const [year, monthNumber] = month.split('-').map(Number);
  return `${MONTH_NAMES[monthNumber - 1]} ${year}`;
};

export const financialMonthChoices = (months: string[], currentMonth: string) =>
  [...new Set([...months.map((month) => month.slice(0, 7)), currentMonth])]
    .filter((month) => /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month <= currentMonth)
    .sort();

export const adjacentFinancialMonths = (months: string[], selectedMonth: string) => {
  const index = months.indexOf(selectedMonth);
  return {
    previous: index > 0 ? months[index - 1] : null,
    next: index >= 0 && index < months.length - 1 ? months[index + 1] : null,
  };
};
