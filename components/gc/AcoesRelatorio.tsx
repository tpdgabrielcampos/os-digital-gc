"use client";

// Botões do relatório de fechamento (somem na impressão).
export default function AcoesRelatorio({ whatsapp, texto }: { whatsapp: string | null; texto: string }) {
  const fone = (whatsapp ?? "").replace(/\D/g, "");
  const destino = fone.length >= 10 ? (fone.startsWith("55") ? fone : "55" + fone) : "";
  return (
    <div className="no-print mb-6 flex flex-wrap items-center gap-3">
      <button onClick={() => window.print()} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-700">
        🖨️ Imprimir / salvar PDF
      </button>
      <a
        href={`https://wa.me/${destino}?text=${encodeURIComponent(texto)}`}
        target="_blank"
        rel="noreferrer"
        className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
      >
        Enviar resumo no WhatsApp
      </a>
      <a href="/dashboard/financeiro" className="text-sm text-slate-500 hover:text-slate-900">
        ← Voltar ao financeiro
      </a>
      <span className="w-full text-xs text-slate-500">
        Para mandar o PDF: “Imprimir / salvar PDF” → destino “Salvar como PDF” → anexe o arquivo no WhatsApp ou e-mail.
      </span>
    </div>
  );
}
