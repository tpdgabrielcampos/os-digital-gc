"use client";

import { useEffect, useState } from "react";
import PortalShell, { useDentista } from "@/components/gc/PortalShell";
import FormularioOS, { type EdicaoOS } from "@/components/gc/FormularioOS";
import { Vazio } from "@/components/gc/ui";
import { supabaseBrowser } from "@/lib/supabaseClient";
import { marcacoesDaOS } from "@/lib/editarOS";
import { useT } from "@/lib/i18n";

// Portal do dentista: editar a OS enquanto o laboratório ainda não começou (etapa "Recebido").
export default function EditarOSDentistaPage({ params }: { params: { id: string } }) {
  return (
    <PortalShell ativo="/portal">
      <EditarOS id={params.id} />
    </PortalShell>
  );
}

function EditarOS({ id }: { id: string }) {
  const { sessao, dentista, nomeTabela } = useDentista();
  const { tr } = useT();
  const [edicao, setEdicao] = useState<EdicaoOS | null | "bloqueada" | undefined>(undefined);

  useEffect(() => {
    supabaseBrowser
      .from("pedidos")
      .select("*")
      .eq("id", id)
      .eq("dentista_id", dentista.id)
      .maybeSingle()
      .then(({ data: p }) => {
        if (!p) return setEdicao(null);
        if (p.status !== "recebido") return setEdicao("bloqueada");
        const { marcacoes, retrabalho, arcadas } = marcacoesDaOS(p.tipo_trabalho, p.dentes);
        setEdicao({
          pedidoId: p.id,
          numero: p.numero ?? null,
          paciente: p.paciente_nome ?? "",
          prazo: p.prazo_desejado ?? "",
          urgente: !!p.urgente,
          aguardando: !!p.aguardando_arquivos,
          cor: p.cor_restauracao ?? "",
          observacoes: p.observacoes ?? "",
          marcacoes,
          arcadas,
          retrabalho,
        });
      });
  }, [id, dentista.id]);

  if (edicao === undefined) return <Vazio>{tr("Carregando…")}</Vazio>;
  if (edicao === null)
    return (
      <Vazio>
        {tr("Não encontrei essa OS.")} <a href="/portal" className="text-pink-300 underline">{tr("Voltar para Minhas OS")}</a>
      </Vazio>
    );
  if (edicao === "bloqueada")
    return (
      <Vazio>
        {tr("O laboratório já começou este caso, então a OS não pode mais ser editada por aqui. Para mudar algo, fale com o laboratório.")}{" "}
        <a href={`/portal/os/${id}`} className="text-pink-300 underline">{tr("Voltar para a OS")}</a>
      </Vazio>
    );
  return <FormularioOS modo="dentista" dentista={dentista} nomeTabela={nomeTabela} token={sessao.access_token} edicao={edicao} />;
}
