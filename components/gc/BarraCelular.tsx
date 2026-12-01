"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { I } from "@/components/gc/ui";

// Barra de baixo no celular (app do laboratório): atalhos grandes para o dedo
// e o botão central da câmera, que abre a foto do estoque de qualquer tela.

const camera = (
  <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
    <circle cx="12" cy="13.5" r="3.5" />
  </svg>
);

const ITENS = [
  { href: "/dashboard", rotulo: "Início", icone: I.casa },
  { href: "/dashboard/ordens", rotulo: "Ordens", icone: I.pasta },
  null, // câmera
  { href: "/dashboard/quadro", rotulo: "Quadro", icone: I.grafico },
  { href: "/dashboard/estoque", rotulo: "Estoque", icone: I.caixa },
];

export default function BarraCelular() {
  const caminho = usePathname();
  const router = useRouter();

  function foto() {
    // Já no estoque: abre a câmera na hora (mesmo toque do usuário).
    if (caminho === "/dashboard/estoque") window.dispatchEvent(new Event("gc-foto-estoque"));
    else router.push("/dashboard/estoque?foto=1");
  }

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-black/90 backdrop-blur lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto grid max-w-md grid-cols-5 items-end px-2">
        {ITENS.map((m, i) =>
          m ? (
            <Link
              key={m.href}
              href={m.href}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium ${caminho === m.href ? "text-pink-300" : "text-slate-400"}`}
            >
              <span className="[&>svg]:h-6 [&>svg]:w-6">{m.icone}</span>
              {m.rotulo}
            </Link>
          ) : (
            <button
              key={i}
              type="button"
              onClick={foto}
              aria-label="Foto do estoque"
              className="flex flex-col items-center gap-0.5 pb-2 text-[11px] font-semibold text-white"
            >
              <span className="gc-barra -mt-5 flex h-14 w-14 items-center justify-center rounded-full shadow-lg shadow-pink-500/30 ring-4 ring-black">
                {camera}
              </span>
              Foto
            </button>
          )
        )}
      </div>
    </nav>
  );
}
