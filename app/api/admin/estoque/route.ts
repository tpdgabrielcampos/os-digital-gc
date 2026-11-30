import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { adminAutorizado } from "@/lib/adminAuth";
import { mesmaPeca, type ItemEstoque, type ItemNovo } from "@/lib/estoque";

// Estoque de componentes: lançar entrada (foto ou manual), dar baixa ligada a uma OS,
// ajustar quantidade, editar e excluir. Só o painel do laboratório.

export const dynamic = "force-dynamic";

const negado = () => NextResponse.json({ ok: false, erro: "Não autorizado" }, { status: 401 });
const erro = (msg: string, status = 400) => NextResponse.json({ ok: false, erro: msg }, { status });
const txt = (v: unknown, max = 80) => String(v ?? "").trim().slice(0, max);
const inteiro = (v: unknown) => Math.max(0, Math.round(Number(v) || 0));

function limpar(i: Partial<ItemNovo>): ItemNovo {
  return {
    tipo: txt(i.tipo, 40) || "Ti-base",
    marca: txt(i.marca),
    conexao: txt(i.conexao),
    plataforma: txt(i.plataforma, 40),
    altura: txt(i.altura, 40),
    descricao: txt(i.descricao, 200),
    quantidade: inteiro(i.quantidade),
  };
}

const tabelaFalta = (m?: string) => /estoque_(itens|movimentos)/.test(m ?? "") && /does not exist|not find|schema cache/i.test(m ?? "");
const msgTabela = "O estoque ainda não foi criado no banco: rode o SQL supabase/migration_estoque.sql no Supabase.";

async function registrar(item_id: string, tipo: "entrada" | "saida" | "ajuste", quantidade: number, pedido_id: string | null = null, observacao: string | null = null) {
  await supabaseAdmin.from("estoque_movimentos").insert({ item_id, tipo, quantidade, pedido_id, observacao });
}

export async function POST(req: NextRequest) {
  if (!adminAutorizado(req)) return negado();
  const b = await req.json().catch(() => null);
  const acao = String(b?.acao ?? "");

  try {
    if (acao === "entrada") {
      // Lança vários itens de uma vez (da foto ou manual). Peça igual do mesmo dono soma na quantidade.
      const dentista_id: string | null = b?.dentista_id ? String(b.dentista_id) : null;
      const foto: string | null = b?.foto ? String(b.foto) : null;
      const itens = (Array.isArray(b?.itens) ? b.itens : []).map(limpar).filter((i: ItemNovo) => i.quantidade > 0);
      if (!itens.length) return erro("Nenhum item com quantidade para lançar.");
      let q = supabaseAdmin.from("estoque_itens").select("*");
      q = dentista_id ? q.eq("dentista_id", dentista_id) : q.is("dentista_id", null);
      const { data: existentes, error: e1 } = await q;
      if (e1) return erro(tabelaFalta(e1.message) ? msgTabela : e1.message, 500);
      let somados = 0;
      let novos = 0;
      for (const i of itens) {
        const ja = (existentes as ItemEstoque[]).find((x) => mesmaPeca(x, i));
        if (ja) {
          const nova = ja.quantidade + i.quantidade;
          const { error } = await supabaseAdmin
            .from("estoque_itens")
            .update({ quantidade: nova, atualizado_em: new Date().toISOString(), ...(foto && !ja.foto ? { foto } : {}) })
            .eq("id", ja.id);
          if (error) return erro(error.message, 500);
          ja.quantidade = nova;
          await registrar(ja.id, "entrada", i.quantidade);
          somados++;
        } else {
          const { data, error } = await supabaseAdmin
            .from("estoque_itens")
            .insert({ ...i, dentista_id, foto })
            .select("*")
            .single();
          if (error || !data) return erro(error?.message ?? "Não consegui salvar.", 500);
          (existentes as ItemEstoque[]).push(data as ItemEstoque);
          await registrar(data.id, "entrada", i.quantidade);
          novos++;
        }
      }
      return NextResponse.json({ ok: true, novos, somados });
    }

    if (acao === "saida") {
      // Baixa: usou o componente num caso.
      const id = String(b?.id ?? "");
      const qtd = Math.max(1, inteiro(b?.quantidade));
      const pedido_id: string | null = b?.pedido_id ? String(b.pedido_id) : null;
      const { data: item } = await supabaseAdmin.from("estoque_itens").select("quantidade").eq("id", id).single();
      if (!item) return erro("Item não encontrado.", 404);
      if (item.quantidade < qtd) return erro(`Só tem ${item.quantidade} no estoque.`);
      const { error } = await supabaseAdmin
        .from("estoque_itens")
        .update({ quantidade: item.quantidade - qtd, atualizado_em: new Date().toISOString() })
        .eq("id", id);
      if (error) return erro(error.message, 500);
      await registrar(id, "saida", qtd, pedido_id, txt(b?.observacao, 200) || null);
      return NextResponse.json({ ok: true });
    }

    if (acao === "editar") {
      // Corrige dados do item e/ou a quantidade (contagem).
      const id = String(b?.id ?? "");
      const dados = limpar(b?.dados ?? {});
      const dentista_id: string | null = b?.dados?.dentista_id ? String(b.dados.dentista_id) : null;
      const { data: antes } = await supabaseAdmin.from("estoque_itens").select("quantidade").eq("id", id).single();
      if (!antes) return erro("Item não encontrado.", 404);
      const { error } = await supabaseAdmin
        .from("estoque_itens")
        .update({ ...dados, dentista_id, atualizado_em: new Date().toISOString() })
        .eq("id", id);
      if (error) return erro(error.message, 500);
      if (antes.quantidade !== dados.quantidade) await registrar(id, "ajuste", dados.quantidade, null, `contagem: ${antes.quantidade} → ${dados.quantidade}`);
      return NextResponse.json({ ok: true });
    }

    if (acao === "excluir") {
      const { error } = await supabaseAdmin.from("estoque_itens").delete().eq("id", String(b?.id ?? ""));
      if (error) return erro(error.message, 500);
      return NextResponse.json({ ok: true });
    }

    if (acao === "historico") {
      const { data, error } = await supabaseAdmin
        .from("estoque_movimentos")
        .select("*, pedidos(numero, paciente_nome)")
        .eq("item_id", String(b?.id ?? ""))
        .order("criado_em", { ascending: false })
        .limit(50);
      if (error) return erro(error.message, 500);
      return NextResponse.json({ ok: true, movimentos: data ?? [] });
    }

    return erro("ação inválida");
  } catch (e) {
    console.error("[estoque]", e);
    return erro("Falha ao salvar no estoque.", 500);
  }
}

// Abre a foto de um item (link temporário).
export async function GET(req: NextRequest) {
  if (!adminAutorizado(req)) return negado();
  const caminho = req.nextUrl.searchParams.get("foto") ?? "";
  if (!caminho || caminho.includes("..")) return erro("foto inválida");
  const { data } = await supabaseAdmin.storage.from("estoque").createSignedUrl(caminho, 300);
  if (!data?.signedUrl) return erro("Foto não encontrada", 404);
  return NextResponse.redirect(data.signedUrl);
}
