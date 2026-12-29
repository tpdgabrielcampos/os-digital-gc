import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { numeroOS } from "@/lib/gc";
import { dinheiro } from "@/lib/moeda";
import { trabalhosLegiveis } from "@/lib/relatorio";
import AcoesRelatorio from "@/components/gc/AcoesRelatorio";

// Relatório de fechamento (uma cobrança): todas as OS com paciente, trabalho realizado e valor.
// Página clara, pronta para imprimir ou salvar em PDF e mandar ao dentista.

export const dynamic = "force-dynamic";

const data = (v?: string | null) => (v ? v.slice(0, 10).split("-").reverse().join("/") : "—");
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export default async function RelatorioFechamento({ params }: { params: { id: string } }) {
  const { data: lanc } = await supabaseAdmin.from("fin_lancamentos").select("*").eq("id", params.id).maybeSingle();
  if (!lanc) notFound();
  const [{ data: dent }, { data: oss }] = await Promise.all([
    lanc.dentista_id ? supabaseAdmin.from("dentistas").select("nome, clinica, whatsapp, email").eq("id", lanc.dentista_id).maybeSingle() : Promise.resolve({ data: null }),
    supabaseAdmin
      .from("pedidos")
      .select("id, numero, paciente_nome, tipo_trabalho, dentes, cor_restauracao, status_updated_at, created_at, valor_final, valor_estimado")
      .eq("cobranca_id", params.id)
      .order("numero"),
  ]);
  const lista = (oss ?? []).map((o) => ({
    ...o,
    valor: Number(o.valor_final ?? o.valor_estimado ?? 0),
    trabalhos: trabalhosLegiveis(o.tipo_trabalho, o.dentes),
  }));
  const total = Number(lanc.valor);
  // Valores na moeda da cobrança (Real, Dólar ou Peso chileno).
  const brl = (v: number) => dinheiro(v, (lanc as { moeda?: string }).moeda);
  const mensal = lanc.categoria === "Fechamento mensal";
  const comp = String(lanc.competencia ?? "");
  const periodo = mensal && comp ? `${MESES[Number(comp.slice(5, 7)) - 1]} de ${comp.slice(0, 4)}` : null;
  const nomeDent = dent?.nome || "Dentista";
  const primeiro = nomeDent.split(" ").filter((p: string) => !/^dra?\.?$/i.test(p))[0] || nomeDent;

  const texto = [
    `Olá, ${primeiro}! Segue o ${mensal ? `fechamento de ${periodo}` : "relatório de cobrança"} do laboratório Gabriel Campos:`,
    "",
    ...lista.map((o) => `• ${numeroOS(o.numero)} — ${o.paciente_nome}\n   ${o.trabalhos.join("\n   ")}\n   ${brl(o.valor)}`),
    "",
    `Total: ${brl(total)} (${lista.length} ${lista.length === 1 ? "caso" : "casos"})`,
    `Vencimento: ${data(lanc.vencimento)}${lanc.pago_em ? ` — recebido em ${data(lanc.pago_em)}, obrigado!` : ""}`,
    "",
    "Qualquer dúvida, estou à disposição.",
  ].join("\n");

  return (
    <main className="relatorio mx-auto max-w-[820px] bg-white px-6 py-8 text-slate-900 sm:px-10">
      <style>{`@media print { .no-print { display: none !important } body { background: #fff !important } .relatorio { padding: 0 !important; max-width: none !important } @page { size: A4; margin: 14mm } tr { break-inside: avoid } }`}</style>
      <AcoesRelatorio whatsapp={dent?.whatsapp ?? null} texto={texto} />

      <header className="flex items-start justify-between gap-6 border-b-2 border-slate-900 pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Laboratório de Prótese Dentária</p>
          <h1 className="mt-1 text-2xl font-bold">{mensal ? "Relatório de fechamento" : "Relatório de cobrança"}</h1>
          {periodo && <p className="text-lg text-slate-700">{periodo.charAt(0).toUpperCase() + periodo.slice(1)}</p>}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-gabriel-campos.png" alt="Gabriel Campos" className="h-24 w-auto" />
      </header>

      <section className="mt-5 grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
        <p><span className="block text-xs uppercase tracking-wide text-slate-500">Dentista</span><strong>{nomeDent}</strong></p>
        <p><span className="block text-xs uppercase tracking-wide text-slate-500">Clínica</span>{dent?.clinica || "—"}</p>
        <p><span className="block text-xs uppercase tracking-wide text-slate-500">Emitido em</span>{data(new Date().toISOString())}</p>
        <p><span className="block text-xs uppercase tracking-wide text-slate-500">Vencimento</span><strong>{data(lanc.vencimento)}</strong>{lanc.pago_em ? ` · recebido em ${data(lanc.pago_em)}` : ""}</p>
      </section>

      <table className="mt-6 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-slate-300 text-left text-xs uppercase tracking-wide text-slate-500">
            <th className="py-2 pr-3">OS</th>
            <th className="py-2 pr-3">Entrega</th>
            <th className="py-2 pr-3">Paciente</th>
            <th className="py-2 pr-3">Trabalho realizado</th>
            <th className="py-2 text-right">Valor</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((o) => (
            <tr key={o.id} className="border-b border-slate-200 align-top">
              <td className="whitespace-nowrap py-2.5 pr-3 font-semibold">{numeroOS(o.numero)}</td>
              <td className="whitespace-nowrap py-2.5 pr-3 text-slate-600">{data(o.status_updated_at)}</td>
              <td className="py-2.5 pr-3 font-medium">{o.paciente_nome}</td>
              <td className="py-2.5 pr-3">
                {o.trabalhos.map((t, i) => (
                  <span key={i} className="block">{t}</span>
                ))}
                {o.cor_restauracao && <span className="block text-xs text-slate-500">Cor {o.cor_restauracao}</span>}
              </td>
              <td className="whitespace-nowrap py-2.5 text-right font-semibold">{brl(o.valor)}</td>
            </tr>
          ))}
          {lista.length === 0 && (
            <tr>
              <td colSpan={5} className="py-4 text-center text-slate-500">{lanc.observacoes || lanc.descricao}</td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4} className="pt-4 text-right text-sm text-slate-600">
              Total ({lista.length} {lista.length === 1 ? "caso" : "casos"})
            </td>
            <td className="whitespace-nowrap pt-4 text-right text-xl font-bold">{brl(total)}</td>
          </tr>
        </tfoot>
      </table>

      <footer className="mt-10 border-t border-slate-200 pt-4 text-xs text-slate-500">
        Gabriel Campos — Laboratório de Prótese Dentária · OS digital GC
      </footer>
    </main>
  );
}
