// Datos bancarios simulados y valores de referencia para el cuestionario.

export const accounts = [
  { name: "Cuenta principal", type: "Cuenta corriente", iban: "ES•• •••• •••• •••• 4821", amount: 4895.24, theme: "primary" },
  { name: "Cuenta Ahorro", type: "Ahorro disponible", iban: "ES•• •••• •••• •••• 1048", amount: 12000, theme: "saving" },
];
export const movements = [
  ["22 nov", "Nómina", "Ingresos", 2500, "N"], ["21 nov", "Mercado Central", "Alimentación", -84.65, "M"],
  ["20 nov", "Alquiler vivienda", "Vivienda", -850, "V"], ["19 nov", "Transporte urbano", "Transporte", -32.4, "T"],
  ["18 nov", "Aportación a cartera", "Inversión", -400, "I"], ["17 nov", "Restaurante", "Ocio", -46.8, "R"],
  ["15 nov", "Suministros del hogar", "Hogar", -112.3, "S"], ["12 nov", "Suscripciones digitales", "Ocio", -28.99, "D"],
] as const;

const roundMoney = (value: number) => Math.round(value * 100) / 100;
export const totalBalance = roundMoney(accounts.reduce((sum, account) => sum + account.amount, 0));
export const monthlyInvestment = roundMoney(movements.reduce(
  (sum, [, , category, amount]) => sum + (category === "Inversión" && amount < 0 ? -amount : 0), 0,
));
// Obtiene los datos precargados del asesor sin contar la aportación como gasto habitual.
export const advisorDefaults = {
  monthly_income: roundMoney(movements.reduce((sum, [, , category, amount]) => sum + (category === "Ingresos" && amount > 0 ? amount : 0), 0)),
  monthly_expenses: roundMoney(movements.reduce((sum, [, , category, amount]) => sum + (category !== "Inversión" && amount < 0 ? -amount : 0), 0)),
  liquid_savings: accounts.find((account) => account.theme === "saving")!.amount,
};
export const monthlyOutflows = roundMoney(advisorDefaults.monthly_expenses + monthlyInvestment);
export const monthlyBalance = roundMoney(advisorDefaults.monthly_income - monthlyOutflows);
export const monthlySurplus = roundMoney(advisorDefaults.monthly_income - advisorDefaults.monthly_expenses);
