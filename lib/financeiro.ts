// Módulo financeiro: tipos, categorias e cálculos (Simples Nacional).

export type TipoLanc = "entrada" | "saida";
export type NfStatus = "pendente" | "emitida" | "nao_se_aplica";

export interface Lancamento {
  id: string;
  tipo: TipoLanc;
  descricao: string;
  categoria: string;
  valor: number;
  competencia: string; // AAAA-MM-DD
  vencimento: string | null;
  pago_em: string | null;
  forma_pagamento: string | null;
  dentista_id: string | null;
  pedido_id: string | null;
  fornecedor: string | null;
  parcela: string | null;
  grupo: string | null;
  nf_status: NfStatus;
  nf_numero: string | null;
  observacoes: string | null;
  anexo?: string | null;
  /** BRL (padrão), USD ou CLP. */
  moeda?: string | null;
  /** Recebimentos parciais (cliente que deposita aos poucos). */
  pagamentos?: Pagamento[] | null;
  criado_em: string;
}

export interface DentistaFin {
  id: string;
  nome: string;
  clinica: string | null;
  whatsapp: string | null;
  forma_cobranca: "mensal" | "por_os";
  dia_vencimento: number;
  /** Tabela de preço ligada ao dentista (nome), se houver. */
  tabela?: string | null;
  /** Moeda da tabela do dentista: as cobranças dele saem nela. */
  moeda?: string | null;
}

/** OS entregue (para faturar) ou já cobrada. */
export interface OSFin {
  id: string;
  numero: number | null;
  paciente_nome: string;
  tipo_trabalho: string | null;
  dentista_id: string | null;
  dentista_nome: string | null;
  status: string;
  entregue_em: string | null;
  valor_estimado: number | null;
  valor_final: number | null;
  cobranca_id: string | null;
  /** OS sem custo (refação, garantia, cortesia): entra no fechamento com R$ 0. */
  sem_custo?: boolean;
  moeda?: string | null;
  /** Valor recalculado pela tabela ATUAL do dentista (só OS ainda não cobradas; null = não deu para calcular tudo). */
  valor_tabela?: number | null;
}

export interface ConfigFiscal {
  regime: string;
  anexo: "I" | "II" | "III" | "V";
  aliquota_manual: number | null;
}

export interface Historico {
  mes: string; // AAAA-MM-01
  receita: number;
}

export const CATEGORIAS_ENTRADA = ["Fechamento mensal", "Serviços (OS)", "Outras receitas"];
export const CATEGORIAS_SAIDA = [
  "Terceirizados",
  "Materiais e insumos",
  "Aluguel",
  "Energia / água",
  "Internet / telefone",
  "Softwares / assinaturas",
  "Contador",
  "Impostos (DAS)",
  "Pró-labore",
  "Salários e encargos",
  "Equipamentos / parcelas",
  "Manutenção",
  "Frete / motoboy",
  "Marketing",
  "Taxas bancárias / cartão",
  "Outras despesas",
];
export const FORMAS_PAGAMENTO = ["Pix", "Dinheiro", "Cartão de crédito", "Cartão de débito", "Boleto", "Transferência"];

// Já cobrada: o valor cobrado. Ainda não: o preço da tabela atual do dentista (se der para calcular),
// senão o valor estimado no dia em que a OS foi criada.
// (valor_final de uma cobrança cancelada não vale mais: a OS volta a usar a tabela.)
export const valorOS = (o: OSFin) =>
  o.cobranca_id
    ? Number(o.valor_final ?? o.valor_estimado ?? 0)
    : o.sem_custo
      ? 0
      : Number(o.valor_tabela ?? o.valor_estimado ?? 0);

// ---------- datas ----------
export const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const hoje = () => isoLocal(new Date());
export const mesDe = (iso: string) => iso.slice(0, 7); // AAAA-MM
export function somaMeses(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
export function nomeMes(mes: string, curto = false) {
  const [a, m] = mes.split("-").map(Number);
  const s = new Date(a, m - 1, 1).toLocaleDateString("pt-BR", { month: curto ? "short" : "long", year: "numeric" });
  return s.replace(".", "").replace(/^./, (c) => c.toUpperCase());
}
export function diaNoMes(mes: string, dia: number) {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(a, m, 0).getDate();
  return `${mes}-${String(Math.min(Math.max(dia, 1), ultimo)).padStart(2, "0")}`;
}
export const dataCurta = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "—");

export type Situacao = "pago" | "aberto" | "vencido";
export interface Pagamento {
  data: string; // AAAA-MM-DD
  valor: number;
  forma?: string | null;
}

/** Quanto já entrou deste lançamento (parciais; ou o valor todo se foi marcado pago de uma vez). */
export function recebidoDe(l: Lancamento): number {
  const parc = (l.pagamentos ?? []).reduce((s, p) => s + Number(p.valor || 0), 0);
  if (l.pago_em) return Math.max(parc, Number(l.valor || 0));
  return parc;
}

/** O que ainda falta receber/pagar. */
export const saldoDe = (l: Lancamento) => (l.pago_em ? 0 : Math.max(0, Math.round((Number(l.valor || 0) - recebidoDe(l)) * 100) / 100));

/** Entradas de caixa de um lançamento em cada data: parciais + o restante no dia em que foi quitado. */
export function movimentosDe(l: Lancamento): { data: string; valor: number }[] {
  const parc = (l.pagamentos ?? []).map((p) => ({ data: p.data, valor: Number(p.valor || 0) }));
  if (!l.pago_em) return parc;
  const resto = Math.round((Number(l.valor || 0) - parc.reduce((s, p) => s + p.valor, 0)) * 100) / 100;
  return resto > 0.004 ? [...parc, { data: l.pago_em, valor: resto }] : parc;
}

export function situacao(l: Lancamento, ref = hoje()): Situacao {
  if (l.pago_em) return "pago";
  if (l.vencimento && l.vencimento < ref) return "vencido";
  return "aberto";
}

// ---------- Simples Nacional (LC 123/2006, tabelas da LC 155/2016, em vigor desde 2018) ----------
// [limite superior da faixa (RBT12), alíquota nominal, parcela a deduzir]
type Faixa = [number, number, number];
export const TABELAS_SIMPLES: Record<ConfigFiscal["anexo"], { nome: string; faixas: Faixa[] }> = {
  I: { nome: "Anexo I — Comércio", faixas: [[180000, 4, 0], [360000, 7.3, 5940], [720000, 9.5, 13860], [1800000, 10.7, 22500], [3600000, 14.3, 87300], [4800000, 19, 378000]] },
  II: { nome: "Anexo II — Indústria", faixas: [[180000, 4.5, 0], [360000, 7.8, 5940], [720000, 10, 13860], [1800000, 11.2, 22500], [3600000, 14.7, 85500], [4800000, 30, 720000]] },
  III: { nome: "Anexo III — Serviços", faixas: [[180000, 6, 0], [360000, 11.2, 9360], [720000, 13.5, 17640], [1800000, 16, 35640], [3600000, 21, 125640], [4800000, 33, 648000]] },
  V: { nome: "Anexo V — Serviços (Fator R abaixo de 28%)", faixas: [[180000, 15.5, 0], [360000, 18, 4500], [720000, 19.5, 9900], [1800000, 20.5, 17100], [3600000, 23, 62100], [4800000, 30.5, 540000]] },
};
export const SUBLIMITE = 3600000;
export const TETO_SIMPLES = 4800000;

export function calcSimples(anexo: ConfigFiscal["anexo"], rbt12: number) {
  const faixas = TABELAS_SIMPLES[anexo].faixas;
  const idx = faixas.findIndex(([lim]) => rbt12 <= lim);
  const i = idx === -1 ? faixas.length - 1 : idx;
  const [, nominal, deduzir] = faixas[i];
  const efetiva = rbt12 > 0 ? ((rbt12 * nominal) / 100 - deduzir) / rbt12 * 100 : nominal;
  return { faixa: i + 1, nominal, deduzir, efetiva: Math.max(0, efetiva) };
}
