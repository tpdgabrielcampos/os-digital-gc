import { supabaseAdmin } from "@/lib/supabaseAdmin";
import AdminShell from "@/components/gc/AdminShell";
import Estoque from "@/components/gc/Estoque";
import type { ItemEstoque } from "@/lib/estoque";

export const dynamic = "force-dynamic";

export default async function EstoquePage() {
  const [itens, dentistas, ordens] = await Promise.all([
    supabaseAdmin.from("estoque_itens").select("*").order("tipo").order("marca").order("plataforma"),
    supabaseAdmin.from("dentistas").select("id, nome, clinica").order("nome"),
    supabaseAdmin.from("pedidos").select("id, numero, paciente_nome, dentista_id").order("created_at", { ascending: false }).limit(300),
  ]);
  const erroBanco = itens.error
    ? /does not exist|not find|schema cache/i.test(itens.error.message)
      ? "O estoque ainda não foi criado no banco: rode o SQL supabase/migration_estoque.sql no Supabase."
      : `Não consegui ler o estoque: ${itens.error.message}`
    : null;
  return (
    <AdminShell ativo="/dashboard/estoque">
      <Estoque itens={(itens.data ?? []) as ItemEstoque[]} dentistas={dentistas.data ?? []} ordens={ordens.data ?? []} erroBanco={erroBanco} />
    </AdminShell>
  );
}
