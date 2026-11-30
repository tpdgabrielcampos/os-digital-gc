// Texto do "trabalho realizado" para relatórios: "PSD – Coroa – Zircônia (dentes 14, 15) + …"
// vira uma lista legível: ["Coroa – Zircônia sobre dente · dentes 14, 15", …].

import { rotuloDoTrabalhoDeArcada, unidadeDoServico } from "@/lib/catalogo";

const SEP = " – ";

function caminhoLegivel(t: string) {
  const partes = t.split(SEP).map((x) => x.trim()).filter(Boolean);
  if (partes[0] === "PSI") return `${partes.slice(1).join(SEP)} sobre implante`;
  if (partes[0] === "PSD") return `${partes.slice(1).join(SEP)} sobre dente`;
  return partes.join(SEP);
}

export function trabalhosLegiveis(tipo: string, dentes?: string[] | null): string[] {
  const partes = (tipo || "").split(/ \+ (?!coroa)/).map((x) => x.trim()).filter(Boolean);
  return partes.map((parte) => {
    let t = parte;
    const extras: string[] = [];
    for (;;) {
      const m = t.match(/\s*\(([^()]*)\)\s*$/);
      if (!m) break;
      extras.unshift(/^retrabalho$/i.test(m[1]) ? "retrabalho" : m[1]);
      t = t.slice(0, m.index).trim();
    }
    // Uma OS com um trabalho só guarda os dentes na coluna "dentes".
    if (partes.length === 1 && !extras.some((e) => /dente|arcada/i.test(e)) && dentes?.length) {
      extras.unshift(`${dentes.length > 1 ? "dentes" : "dente"} ${dentes.join(", ")}`);
    }
    // Trabalho por arcada (protocolo, placa, prótese total…): "arcada superior" em vez da lista de dentes.
    const caminho = t.split(SEP).map((x) => x.trim());
    if (unidadeDoServico(caminho) !== "elemento") {
      for (let i = 0; i < extras.length; i++) {
        const m = extras[i].match(/^dentes?\s+([\d,\s]+)$/i);
        if (m) extras[i] = rotuloDoTrabalhoDeArcada(caminho, m[1].split(/[,\s]+/).filter(Boolean));
      }
    }
    return [caminhoLegivel(t), ...extras].join(" · ");
  });
}
