import { supabaseAdmin } from "@/lib/supabaseAdmin";
import AdminShell from "@/components/gc/AdminShell";
import Financeiro from "@/components/gc/Financeiro";
import type { ConfigFiscal, DentistaFin, Historico, Lancamento, OSFin } from "@/lib/financeiro";
import { marcacoesDaOS } from "@/lib/editarOS";
import { agruparMarcacoes } from "@/lib/odontograma";
import { orcamento } from "@/lib/precos";

export const dynamic = "force-dynamic";

export default async function FinanceiroPage() {
  const [lanc, dent, ped, cfg, hist, tabelas, precos] = await Promise.all([
    supabaseAdmin.from("fin_lancamentos").select("*").order("competencia", { ascending: false }).limit(10000),
    supabaseAdmin.from("dentistas").select("*").order("nome"),
    supabaseAdmin
      .from("pedidos")
      .select("id, numero, paciente_nome, tipo_trabalho, dentes, dentista_id, dentista_nome, status, status_updated_at, valor_estimado, valor_final, cobranca_id, sem_custo, moeda")
      .order("created_at", { ascending: false })
      .limit(5000),
    supabaseAdmin.from("fin_config").select("*").eq("id", 1).maybeSingle(),
    supabaseAdmin.from("fin_historico").select("*").order("mes"),
    supabaseAdmin.from("tabelas_preco").select("id, nome, moeda"),
    supabaseAdmin.from("precos").select("tabela_id, servico, valor"),
  ]);

  // Preços por tabela, e a tabela de cada dentista: as OS ainda não cobradas são
  // recalculadas pela tabela ATUAL (se a tabela mudou depois da OS, vale a nova).
  const precosPorTabela = new Map<string, Record<string, number>>();
  for (const p of precos.data ?? []) {
    if (!precosPorTabela.has(p.tabela_id)) precosPorTabela.set(p.tabela_id, {});
    precosPorTabela.get(p.tabela_id)![p.servico] = Number(p.valor);
  }
  const nomeTabela = new Map((tabelas.data ?? []).map((t) => [t.id, t.nome as string]));
  const moedaTabela = new Map((tabelas.data ?? []).map((t) => [t.id, ((t as { moeda?: string }).moeda ?? "BRL") as string]));
  const tabelaDoDentista = new Map((dent.data ?? []).map((d) => [d.id, (d.tabela_id as string | null) ?? null]));
  function valorPelaTabela(p: { tipo_trabalho: string | null; dentes: string[] | null; dentista_id: string | null }) {
    const tab = p.dentista_id ? tabelaDoDentista.get(p.dentista_id) : null;
    const tabela = tab ? precosPorTabela.get(tab) : undefined;
    if (!tabela || !p.tipo_trabalho) return null;
    try {
      const { marcacoes, arcadas } = marcacoesDaOS(p.tipo_trabalho, p.dentes ?? []);
      const grupos = [...agruparMarcacoes(marcacoes), ...arcadas];
      if (!grupos.length) return null;
      const orc = orcamento(grupos, tabela);
      return orc.semPreco ? null : Math.round(orc.total * 100) / 100;
    } catch {
      return null;
    }
  }

  const faltaBanco = !!lanc.error && /fin_lancamentos|does not exist|schema cache/i.test(lanc.error.message);

  const dentistas: DentistaFin[] = (dent.data ?? []).map((d) => ({
    id: d.id,
    nome: d.nome || d.email || "Sem nome",
    clinica: d.clinica ?? null,
    whatsapp: d.whatsapp ?? null,
    forma_cobranca: d.forma_cobranca === "por_os" ? "por_os" : "mensal",
    dia_vencimento: Number(d.dia_vencimento) || 10,
    tabela: d.tabela_id ? nomeTabela.get(d.tabela_id) ?? null : null,
    moeda: d.tabela_id ? moedaTabela.get(d.tabela_id) ?? "BRL" : "BRL",
  }));

  const os: OSFin[] = (ped.data ?? []).map((p) => ({
    id: p.id,
    numero: p.numero,
    paciente_nome: p.paciente_nome,
    tipo_trabalho: p.tipo_trabalho,
    dentista_id: p.dentista_id,
    dentista_nome: p.dentista_nome,
    status: p.status,
    entregue_em: p.status === "entregue" ? p.status_updated_at : null,
    valor_estimado: p.valor_estimado != null ? Number(p.valor_estimado) : null,
    valor_final: (p as { valor_final?: number | null }).valor_final != null ? Number((p as { valor_final?: number }).valor_final) : null,
    cobranca_id: (p as { cobranca_id?: string | null }).cobranca_id ?? null,
    sem_custo: !!(p as { sem_custo?: boolean | null }).sem_custo,
    moeda: (p as { moeda?: string | null }).moeda ?? "BRL",
    valor_tabela: (p as { cobranca_id?: string | null }).cobranca_id ? null : valorPelaTabela(p),
  }));

  const config: ConfigFiscal = {
    regime: cfg.data?.regime ?? "simples",
    anexo: (cfg.data?.anexo as ConfigFiscal["anexo"]) ?? "III",
    aliquota_manual: cfg.data?.aliquota_manual != null ? Number(cfg.data.aliquota_manual) : null,
  };

  return (
    <AdminShell ativo="/dashboard/financeiro" largo>
      <Financeiro
        faltaBanco={faltaBanco}
        lancamentos={((lanc.data ?? []) as Lancamento[]).map((l) => ({ ...l, valor: Number(l.valor) }))}
        dentistas={dentistas}
        os={os}
        config={config}
        historico={((hist.data ?? []) as Historico[]).map((h) => ({ mes: h.mes, receita: Number(h.receita) }))}
      />
    </AdminShell>
  );
}
