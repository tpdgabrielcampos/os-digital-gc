import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { adminAutorizado } from "@/lib/adminAuth";
import { TIPOS_COMPONENTE } from "@/lib/estoque";

// Foto de componentes (embalagens, etiquetas, peças) → lista de itens para o estoque.
// 1) guarda a foto no bucket "estoque"; 2) o Claude identifica tipo, marca, conexão,
// plataforma, altura e quantidade; 3) a tela mostra para o Gabriel conferir e escolher o dono.

export const maxDuration = 60;
const BUCKET = "estoque";
const TIPOS = ["image/jpeg", "image/png", "image/webp"];

const INSTRUCOES = `Você ajuda um laboratório de prótese dentária no Brasil a controlar o estoque de componentes protéticos de implante.
Na foto há embalagens, etiquetas, blisters ou as próprias peças: ti-bases (interface/base de titânio), análogos de implante e parafusos protéticos.
Leia rótulos, códigos e etiquetas com atenção. Conte quantas unidades de cada peça aparecem (embalagens iguais = some as unidades).
Responda SÓ com um JSON, sem texto antes ou depois:
{"itens": [{"tipo": "", "marca": "", "conexao": "", "plataforma": "", "altura": "", "descricao": "", "quantidade": 1}], "confianca": "alta|media|baixa", "observacao": ""}
Regras:
- "tipo": exatamente um destes: ${TIPOS_COMPONENTE.join(" | ")}. Se for outra peça (scanbody, transferente, mini pilar…), use o nome dela.
- "marca": fabricante (ex.: Neodent, Straumann, S.I.N., Conexão, Implacil, Nobel, Singular, Titaniumfix…).
- "conexao": tipo de conexão/sistema (ex.: HE, HI, Cone Morse, GM, CM, Mini Pilar, Tissue Level, BLX…).
- "plataforma": diâmetro/plataforma como está no rótulo (ex.: 4.1, 3.5, 4.5, NP, RP, WP).
- "altura": altura de cinta/altura do componente se houver (ex.: 1.5 mm); senão "".
- "descricao": código/referência do fabricante e detalhe útil (ex.: "ref. 118.xxx, rotacional"), até 80 caracteres.
- Não invente: campo que não dá para ler fica "". Se a foto não mostrar componentes, devolva itens vazio e explique em "observacao".`;

function primeiroJson(t: string) {
  const i = t.indexOf("{");
  const f = t.lastIndexOf("}");
  if (i < 0 || f <= i) return null;
  try {
    return JSON.parse(t.slice(i, f + 1));
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  if (!adminAutorizado(req)) return NextResponse.json({ ok: false, erro: "Não autorizado" }, { status: 401 });
  const chave = process.env.ANTHROPIC_API_KEY;
  if (!chave) return NextResponse.json({ ok: false, erro: "Falta a chave ANTHROPIC_API_KEY no Vercel." }, { status: 503 });

  const b = await req.json().catch(() => null);
  const tipo = String(b?.tipo ?? "");
  const dados = String(b?.dados ?? "");
  if (!TIPOS.includes(tipo) || !dados) return NextResponse.json({ ok: false, erro: "Envie uma foto (JPG/PNG)." }, { status: 400 });
  const bytes = Buffer.from(dados, "base64");
  if (bytes.length > 4.2 * 1024 * 1024) return NextResponse.json({ ok: false, erro: "Foto muito grande (máx. 4 MB)." }, { status: 413 });

  // 1) guarda a foto (se o bucket ainda não existir, cria)
  const caminho = `${new Date().toISOString().slice(0, 7)}/${Date.now()}.jpg`;
  let foto: string | null = caminho;
  let up = await supabaseAdmin.storage.from(BUCKET).upload(caminho, bytes, { contentType: tipo });
  if (up.error && /not found|bucket/i.test(up.error.message)) {
    await supabaseAdmin.storage.createBucket(BUCKET, { public: false }).catch(() => null);
    up = await supabaseAdmin.storage.from(BUCKET).upload(caminho, bytes, { contentType: tipo });
  }
  if (up.error) {
    console.error("[estoque/foto] storage", up.error.message);
    foto = null;
  }

  // 2) lê com o Claude
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": chave, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL_NOTAS || process.env.ANTHROPIC_MODEL || "claude-haiku-5-5",
        max_tokens: 1500,
        system: INSTRUCOES,
        messages: [
          {
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: tipo, data: dados } },
              { type: "text", text: "Identifique os componentes desta foto e devolva o JSON." },
            ],
          },
        ],
      }),
    });
    const j = await r.json();
    if (!r.ok) {
      console.error("[estoque/foto] anthropic", r.status, JSON.stringify(j).slice(0, 300));
      return NextResponse.json({ ok: false, erro: "Não consegui ler a foto agora. Tente de novo.", foto }, { status: 502 });
    }
    const texto = (j.content ?? []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("");
    const s = primeiroJson(texto);
    if (!s) return NextResponse.json({ ok: false, erro: "Não entendi a foto. Tente mais de perto, com o rótulo visível.", foto }, { status: 502 });
    const t = (v: unknown, max = 80) => String(v ?? "").trim().slice(0, max);
    const itens = (Array.isArray(s.itens) ? s.itens : []).slice(0, 30).map((i: Record<string, unknown>) => ({
      tipo: t(i.tipo, 40) || "Ti-base",
      marca: t(i.marca),
      conexao: t(i.conexao),
      plataforma: t(i.plataforma, 40),
      altura: t(i.altura, 40),
      descricao: t(i.descricao, 120),
      quantidade: Math.min(Math.max(Math.round(Number(i.quantidade) || 1), 1), 999),
    }));
    return NextResponse.json({
      ok: true,
      foto,
      itens,
      confianca: ["alta", "media", "baixa"].includes(s.confianca) ? s.confianca : "media",
      observacao: t(s.observacao, 300),
    });
  } catch (e) {
    console.error("[estoque/foto]", e);
    return NextResponse.json({ ok: false, erro: "Falha de conexão ao ler a foto.", foto }, { status: 502 });
  }
}
