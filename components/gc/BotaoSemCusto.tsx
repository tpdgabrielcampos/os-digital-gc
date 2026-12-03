"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Zera (ou volta) o valor de uma OS: refação, garantia, cortesia.
export default function BotaoSemCusto({ pedidoId, semCusto, cobrada }: { pedidoId: string; semCusto: boolean; cobrada: boolean }) {
  const router = useRouter();
  const [salvando, setSalvando] = useState(false);

  async function alternar() {
    if (cobrada) {
      alert("Esta OS já entrou numa cobrança. Cancele a cobrança no Financeiro e gere de novo para mudar o valor.");
      return;
    }
    const ok = window.confirm(
      semCusto
        ? "Voltar a cobrar esta OS? Ela volta a entrar no fechamento com o valor normal."
        : "Zerar o custo desta OS? Ela continua no histórico, mas entra no fechamento com R$ 0 (refação, garantia, cortesia). Dá para desfazer depois."
    );
    if (!ok) return;
    setSalvando(true);
    try {
      const r = await fetch("/api/admin/sem-custo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pedidoId, semCusto: !semCusto }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.ok) throw new Error(j?.erro || "Não consegui salvar. Tente de novo.");
      router.refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Não consegui salvar. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <button
      onClick={alternar}
      disabled={salvando}
      className={`gc-btn gc-btn-secundario disabled:opacity-50 ${semCusto ? "!border-emerald-400/40 !text-emerald-300" : "!border-amber-400/40 !text-amber-300"}`}
    >
      {salvando ? "Salvando…" : semCusto ? "↩︎ Voltar a cobrar" : "🆓 Zerar custo"}
    </button>
  );
}
