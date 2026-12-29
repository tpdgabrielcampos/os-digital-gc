"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Botão de excluir cliente (dentista) na lista de Dentistas.
export default function ExcluirDentista({ id, nome, qtdOS }: { id: string; nome: string; qtdOS: number }) {
  const router = useRouter();
  const [apagando, setApagando] = useState(false);

  async function excluir() {
    const ok = window.confirm(
      `Excluir o cliente "${nome}"?\n\nA conta dele no portal é apagada e ele não consegue mais entrar.` +
        (qtdOS ? `\nAs ${qtdOS} OS dele continuam no histórico, com o nome gravado, mas ficam sem ligação com a conta.` : "") +
        "\n\nIsso não pode ser desfeito."
    );
    if (!ok) return;
    setApagando(true);
    try {
      const r = await fetch(`/api/admin/dentistas?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.ok) throw new Error(j?.erro || "Não consegui excluir. Tente de novo.");
      router.refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Não consegui excluir. Tente de novo.");
      setApagando(false);
    }
  }

  return (
    <button
      onClick={excluir}
      disabled={apagando}
      className="rounded-lg border border-rose-400/30 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"
      title="Excluir este cliente"
    >
      {apagando ? "Excluindo…" : "🗑️ Excluir"}
    </button>
  );
}
