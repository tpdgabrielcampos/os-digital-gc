import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { adminAutorizado } from "@/lib/adminAuth";

// Marca/desmarca uma OS como "sem custo" (refação, garantia, cortesia).
// A OS continua no histórico, mas entra no fechamento com R$ 0. O valor original fica guardado.
export async function POST(req: NextRequest) {
  if (!adminAutorizado(req)) return NextResponse.json({ ok: false, erro: "Não autorizado" }, { status: 401 });
  const b = await req.json().catch(() => null);
  if (typeof b?.pedidoId !== "string" || typeof b?.semCusto !== "boolean")
    return NextResponse.json({ ok: false, erro: "requisição inválida" }, { status: 400 });

  const { data: p } = await supabaseAdmin.from("pedidos").select("id, cobranca_id").eq("id", b.pedidoId).single();
  if (!p) return NextResponse.json({ ok: false, erro: "OS não encontrada." }, { status: 404 });
  if (p.cobranca_id)
    return NextResponse.json(
      { ok: false, erro: "Esta OS já entrou numa cobrança. Cancele a cobrança no Financeiro e gere de novo para mudar o valor." },
      { status: 409 }
    );

  const { error } = await supabaseAdmin.from("pedidos").update({ sem_custo: b.semCusto }).eq("id", b.pedidoId);
  if (error) {
    const falta = /sem_custo/.test(error.message);
    return NextResponse.json(
      { ok: false, erro: falta ? "Falta criar o campo 'sem custo' no banco (SQL supabase/migration_sem_custo.sql)." : "Não consegui salvar. Tente de novo." },
      { status: 500 }
    );
  }
  return NextResponse.json({ ok: true });
}
