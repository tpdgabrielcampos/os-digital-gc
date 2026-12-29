// Moedas das tabelas de preço: Real, Dólar e Peso chileno.
// Cada tabela tem a sua moeda; o dentista ligado a ela vê orçamento, OS e cobranças nela.
// Os totais do Financeiro (caixa, DRE, Simples) somam só Real; as outras moedas aparecem à parte.

export type Moeda = "BRL" | "USD" | "CLP";

export const MOEDAS: { codigo: Moeda; nome: string; simbolo: string; casas: number }[] = [
  { codigo: "BRL", nome: "Real (R$)", simbolo: "R$", casas: 2 },
  { codigo: "USD", nome: "Dólar (US$)", simbolo: "US$", casas: 2 },
  { codigo: "CLP", nome: "Peso chileno (CLP$)", simbolo: "CLP$", casas: 0 },
];

export const moedaValida = (m: unknown): Moeda => (m === "USD" || m === "CLP" ? m : "BRL");
export const simboloMoeda = (m: unknown) => MOEDAS.find((x) => x.codigo === moedaValida(m))!.simbolo;
export const casasMoeda = (m: unknown) => MOEDAS.find((x) => x.codigo === moedaValida(m))!.casas;

/** Valor formatado na moeda: "R$ 1.234,56", "US$ 1.234,56", "CLP$ 120.000". */
export function dinheiro(v: number | null | undefined, moeda: unknown = "BRL", casas?: number) {
  const m = moedaValida(moeda);
  const c = casas ?? casasMoeda(m);
  const n = (v ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: Math.min(c, casasMoeda(m)), maximumFractionDigits: Math.min(c, casasMoeda(m)) });
  return `${simboloMoeda(m)} ${n}`;
}

/** Soma valores por moeda: { BRL: 100, USD: 20 }. */
export function somaPorMoeda<T>(itens: T[], valor: (x: T) => number, moeda: (x: T) => unknown) {
  const r: Partial<Record<Moeda, number>> = {};
  for (const x of itens) {
    const m = moedaValida(moeda(x));
    r[m] = (r[m] ?? 0) + Number(valor(x) || 0);
  }
  return r;
}

/** "R$ 1.000,00 + US$ 200,00" (só as moedas com valor; R$ 0,00 se nada). */
export function textoPorMoeda(s: Partial<Record<Moeda, number>>, casas?: number) {
  const partes = MOEDAS.filter((m) => s[m.codigo]).map((m) => dinheiro(s[m.codigo], m.codigo, casas));
  return partes.length ? partes.join(" + ") : dinheiro(0, "BRL", casas);
}
