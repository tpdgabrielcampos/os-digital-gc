// Estoque de componentes protéticos (painel do laboratório).

export const TIPOS_COMPONENTE = ["Ti-base", "Análogo", "Parafuso protético"] as const;

export interface ItemEstoque {
  id: string;
  tipo: string;
  marca: string;
  conexao: string;
  plataforma: string;
  altura: string;
  descricao: string;
  dentista_id: string | null;
  quantidade: number;
  foto: string | null;
  criado_em: string;
  atualizado_em: string;
}

export interface MovimentoEstoque {
  id: string;
  item_id: string;
  tipo: "entrada" | "saida" | "ajuste";
  quantidade: number;
  pedido_id: string | null;
  observacao: string | null;
  criado_em: string;
}

/** Item lido da foto (ou digitado), antes de entrar no estoque. */
export interface ItemNovo {
  tipo: string;
  marca: string;
  conexao: string;
  plataforma: string;
  altura: string;
  descricao: string;
  quantidade: number;
}

export const itemVazio = (): ItemNovo => ({ tipo: "Ti-base", marca: "", conexao: "", plataforma: "", altura: "", descricao: "", quantidade: 1 });

/** Nome curto do componente: "Ti-base Neodent GM 4.5 · alt. 1.5". */
export function nomeItem(i: Pick<ItemNovo, "tipo" | "marca" | "conexao" | "plataforma" | "altura">) {
  const base = [i.tipo, i.marca, i.conexao, i.plataforma].map((x) => x.trim()).filter(Boolean).join(" ");
  return i.altura.trim() ? `${base} · alt. ${i.altura.trim()}` : base;
}

const n = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
/** Mesma peça (para somar na entrada em vez de duplicar). */
export const mesmaPeca = (a: ItemNovo, b: ItemNovo) =>
  (["tipo", "marca", "conexao", "plataforma", "altura"] as const).every((k) => n(a[k]) === n(b[k]));
