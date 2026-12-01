"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Botao, I, PageHeader, Panel, StatCard, Vazio } from "@/components/gc/ui";
import { TIPOS_COMPONENTE, itemVazio, nomeItem, type ItemEstoque, type ItemNovo } from "@/lib/estoque";
import { numeroOS } from "@/lib/gc";

// Estoque de componentes (ti-bases, análogos, parafusos).
// Entrada: foto (o Claude lê os rótulos) ou manual → escolhe o dono (laboratório ou dentista).
// Saída: "Usar" dá baixa ligada à OS em que o componente foi usado.

interface DentistaMin {
  id: string;
  nome: string;
  clinica: string | null;
}
interface OSMin {
  id: string;
  numero: number | null;
  paciente_nome: string;
  dentista_id: string | null;
}
interface Movimento {
  id: string;
  tipo: "entrada" | "saida" | "ajuste";
  quantidade: number;
  observacao: string | null;
  criado_em: string;
  pedidos?: { numero: number | null; paciente_nome: string } | null;
}

const LAB = "lab";

async function api(corpo: Record<string, unknown>) {
  const r = await fetch("/api/admin/estoque", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.ok) throw new Error(j?.erro || "Não consegui salvar. Tente de novo.");
  return j;
}

/** Foto do celular → JPEG menor (até 1800 px) em base64. */
async function prepararFoto(f: File): Promise<{ tipo: string; dados: string }> {
  const paraBase64 = (blob: Blob) =>
    new Promise<string>((ok, falha) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(",")[1] ?? "");
      r.onerror = () => falha(new Error("Não consegui ler a foto."));
      r.readAsDataURL(blob);
    });
  try {
    const bmp = await createImageBitmap(f);
    const esc = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * esc);
    c.height = Math.round(bmp.height * esc);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.85));
    if (!blob) throw new Error();
    return { tipo: "image/jpeg", dados: await paraBase64(blob) };
  } catch {
    if (f.size > 4 * 1024 * 1024) throw new Error("Foto muito grande. Tente tirar de novo.");
    return { tipo: f.type === "image/png" ? "image/png" : "image/jpeg", dados: await paraBase64(f) };
  }
}

const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

export default function Estoque({
  itens: iniciais,
  dentistas,
  ordens,
  erroBanco,
}: {
  itens: ItemEstoque[];
  dentistas: DentistaMin[];
  ordens: OSMin[];
  erroBanco?: string | null;
}) {
  const router = useRouter();
  const [itens, setItens] = useState(iniciais);
  useEffect(() => setItens(iniciais), [iniciais]);
  const nomeDentista = useMemo(() => Object.fromEntries(dentistas.map((d) => [d.id, d.nome || d.clinica || "Dentista"])), [dentistas]);
  const dono = (id: string | null) => (id ? nomeDentista[id] ?? "Dentista" : "Laboratório");

  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [filtro, setFiltro] = useState<string>("todos");
  const [busca, setBusca] = useState("");

  // ----- entrada (foto ou manual) -----
  const inputFoto = useRef<HTMLInputElement>(null);
  const [entrada, setEntrada] = useState<null | {
    previa: string | null;
    foto: string | null;
    itens: ItemNovo[];
    dono: string; // "" (não escolhido) | "lab" | id do dentista
    lendo: boolean;
    nota: string;
  }>(null);
  const [salvando, setSalvando] = useState(false);

  // App no celular: botão "Foto" da barra de baixo.
  const [pedirFoto, setPedirFoto] = useState(false);
  useEffect(() => {
    const abrir = () => inputFoto.current?.click();
    window.addEventListener("gc-foto-estoque", abrir);
    const url = new URL(window.location.href);
    if (url.searchParams.get("foto") === "1") {
      setPedirFoto(true);
      url.searchParams.delete("foto");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
    return () => window.removeEventListener("gc-foto-estoque", abrir);
  }, []);

  async function lerFoto(f: File | undefined) {
    setPedirFoto(false);
    if (!f) return;
    setAviso(null);
    const previa = URL.createObjectURL(f);
    setEntrada({ previa, foto: null, itens: [], dono: entrada?.dono ?? "", lendo: true, nota: "" });
    try {
      const corpo = await prepararFoto(f);
      const r = await fetch("/api/admin/estoque/foto", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.ok) throw new Error(j?.erro || "Não consegui ler a foto.");
      const lidos: ItemNovo[] = j.itens?.length ? j.itens : [itemVazio()];
      const nota = [
        j.itens?.length ? `Encontrei ${j.itens.length} ${j.itens.length > 1 ? "tipos de peça" : "tipo de peça"}. Confira antes de lançar.` : "Não reconheci componentes na foto — preencha à mão.",
        j.confianca === "baixa" ? "Leitura com pouca certeza." : "",
        j.observacao || "",
      ]
        .filter(Boolean)
        .join(" ");
      setEntrada((e) => (e ? { ...e, foto: j.foto ?? null, itens: lidos, lendo: false, nota } : e));
    } catch (err) {
      setEntrada((e) => (e ? { ...e, itens: e.itens.length ? e.itens : [itemVazio()], lendo: false, nota: `${(err as Error).message} Você pode preencher à mão.` } : e));
    }
  }

  const mudarItem = (i: number, d: Partial<ItemNovo>) =>
    setEntrada((e) => (e ? { ...e, itens: e.itens.map((x, k) => (k === i ? { ...x, ...d } : x)) } : e));

  async function lancar() {
    if (!entrada) return;
    if (!entrada.dono) return setAviso({ ok: false, texto: "Escolha de quem é: laboratório ou qual dentista." });
    const validos = entrada.itens.filter((i) => i.quantidade > 0 && (i.tipo || i.marca));
    if (!validos.length) return setAviso({ ok: false, texto: "Preencha pelo menos um item com quantidade." });
    setSalvando(true);
    try {
      const j = await api({ acao: "entrada", itens: validos, dentista_id: entrada.dono === LAB ? null : entrada.dono, foto: entrada.foto });
      const total = validos.reduce((s, i) => s + i.quantidade, 0);
      setAviso({ ok: true, texto: `✓ ${total} ${total > 1 ? "peças lançadas" : "peça lançada"} no estoque de ${entrada.dono === LAB ? "Laboratório" : dono(entrada.dono)}${j.somados ? ` (${j.somados} somada${j.somados > 1 ? "s" : ""} a itens que já existiam)` : ""}.` });
      if (entrada.previa) URL.revokeObjectURL(entrada.previa);
      setFiltro(entrada.dono === LAB ? LAB : entrada.dono);
      setEntrada(null);
      router.refresh();
    } catch (err) {
      setAviso({ ok: false, texto: (err as Error).message });
    } finally {
      setSalvando(false);
    }
  }

  // ----- baixa / edição / histórico -----
  const [baixa, setBaixa] = useState<null | { item: ItemEstoque; qtd: number; pedido: string; obs: string }>(null);
  const [edicao, setEdicao] = useState<null | (ItemNovo & { id: string; dono: string })>(null);
  const [historico, setHistorico] = useState<Record<string, Movimento[] | "carregando">>({});

  async function confirmarBaixa() {
    if (!baixa) return;
    setSalvando(true);
    try {
      await api({ acao: "saida", id: baixa.item.id, quantidade: baixa.qtd, pedido_id: baixa.pedido || null, observacao: baixa.obs });
      const os = ordens.find((o) => o.id === baixa.pedido);
      setAviso({ ok: true, texto: `✓ Baixa de ${baixa.qtd} × ${nomeItem(baixa.item)}${os ? ` na ${numeroOS(os.numero)} (${os.paciente_nome})` : ""}.` });
      setHistorico((h) => {
        const n = { ...h };
        delete n[baixa.item.id];
        return n;
      });
      setBaixa(null);
      router.refresh();
    } catch (err) {
      setAviso({ ok: false, texto: (err as Error).message });
    } finally {
      setSalvando(false);
    }
  }

  async function salvarEdicao(excluir = false) {
    if (!edicao) return;
    if (excluir && !window.confirm(`Excluir "${nomeItem(edicao)}" do estoque? O histórico dele também some.`)) return;
    setSalvando(true);
    try {
      if (excluir) await api({ acao: "excluir", id: edicao.id });
      else await api({ acao: "editar", id: edicao.id, dados: { ...edicao, dentista_id: edicao.dono === LAB ? null : edicao.dono } });
      setAviso({ ok: true, texto: excluir ? "Item excluído." : "✓ Item atualizado." });
      setEdicao(null);
      router.refresh();
    } catch (err) {
      setAviso({ ok: false, texto: (err as Error).message });
    } finally {
      setSalvando(false);
    }
  }

  async function verHistorico(id: string) {
    if (historico[id]) return setHistorico((h) => {
      const n = { ...h };
      delete n[id];
      return n;
    });
    setHistorico((h) => ({ ...h, [id]: "carregando" }));
    try {
      const j = await api({ acao: "historico", id });
      setHistorico((h) => ({ ...h, [id]: j.movimentos as Movimento[] }));
    } catch {
      setHistorico((h) => ({ ...h, [id]: [] }));
    }
  }

  // ----- lista -----
  const donosComItens = useMemo(() => Array.from(new Set(itens.filter((i) => i.dentista_id).map((i) => i.dentista_id as string))), [itens]);
  const q = busca.trim().toLowerCase();
  const visiveis = itens.filter(
    (i) =>
      (filtro === "todos" || (filtro === LAB ? !i.dentista_id : i.dentista_id === filtro)) &&
      (!q || `${nomeItem(i)} ${i.descricao} ${dono(i.dentista_id)}`.toLowerCase().includes(q))
  );
  const grupos = useMemo(() => {
    const m = new Map<string, ItemEstoque[]>();
    for (const i of visiveis) {
      const k = i.dentista_id ?? LAB;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(i);
    }
    return Array.from(m.entries()).sort(([a], [b]) => (a === LAB ? -1 : b === LAB ? 1 : dono(a).localeCompare(dono(b))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visiveis.map((i) => i.id + i.quantidade).join()]);

  const totalLab = itens.filter((i) => !i.dentista_id).reduce((s, i) => s + i.quantidade, 0);
  const totalDent = itens.filter((i) => i.dentista_id).reduce((s, i) => s + i.quantidade, 0);
  const zerados = itens.filter((i) => i.quantidade === 0).length;

  const seletorDono = (valor: string, mudar: (v: string) => void) => (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => mudar(LAB)}
        className={`rounded-xl border px-4 py-2.5 text-sm font-semibold ${valor === LAB ? "border-pink-300/70 bg-pink-400/15 text-white" : "border-white/10 text-zinc-300 hover:bg-white/5"}`}
      >
        🏭 Laboratório
      </button>
      <select
        className={`gc-input !w-auto min-w-[220px] ${valor && valor !== LAB ? "!border-pink-300/70" : ""}`}
        value={valor && valor !== LAB ? valor : ""}
        onChange={(e) => mudar(e.target.value)}
      >
        <option value="">Dentista…</option>
        {dentistas.map((d) => (
          <option key={d.id} value={d.id}>
            {d.nome || "Sem nome"}
            {d.clinica ? ` — ${d.clinica}` : ""}
          </option>
        ))}
      </select>
    </div>
  );

  const campo = "gc-input !py-2 text-sm";

  return (
    <>
      {pedirFoto && !entrada && (
        <button
          type="button"
          onClick={() => inputFoto.current?.click()}
          className="gc-barra flex flex-col items-center gap-2 rounded-2xl px-6 py-10 text-white shadow-lg shadow-pink-500/20"
        >
          <span className="text-5xl">📷</span>
          <span className="text-lg font-bold">Toque para tirar a foto</span>
          <span className="text-sm text-white/80">Fotografe as embalagens com as etiquetas visíveis</span>
        </button>
      )}

      <PageHeader
        eyebrow="Estoque"
        title="Componentes"
        subtitle="Ti-bases, análogos e parafusos do laboratório e os que os dentistas deixam aqui. Tire uma foto das embalagens que eu leio e lanço; depois é só dizer de quem é."
        actions={
          <>
            <Botao onClick={() => inputFoto.current?.click()}>📷 Fotografar componentes</Botao>
            <Botao variante="secundario" onClick={() => setEntrada({ previa: null, foto: null, itens: [itemVazio()], dono: "", lendo: false, nota: "" })}>
              {I.mais} Lançar à mão
            </Botao>
          </>
        }
      />
      <input
        ref={inputFoto}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          lerFoto(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {erroBanco && <p className="rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-200">{erroBanco}</p>}
      {aviso && <p className={`rounded-xl px-4 py-3 text-sm ${aviso.ok ? "bg-emerald-500/10 text-emerald-200" : "bg-rose-500/10 text-rose-200"}`}>{aviso.texto}</p>}

      {entrada && (
        <Panel eyebrow="Entrada no estoque" title={entrada.lendo ? "Lendo a foto…" : "Confira e lance"}>
          <div className="flex flex-col gap-5 md:flex-row">
            {entrada.previa && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={entrada.previa} alt="Foto dos componentes" className="max-h-64 w-full rounded-xl object-contain md:w-64" />
            )}
            <div className="min-w-0 flex-1">
              {entrada.lendo ? (
                <p className="animate-pulse text-sm text-zinc-300">Identificando marca, conexão, plataforma e quantidade…</p>
              ) : (
                <>
                  {entrada.nota && <p className="mb-3 text-sm text-zinc-300">{entrada.nota}</p>}
                  <div className="flex flex-col gap-3">
                    {entrada.itens.map((it, k) => (
                      <div key={k} className="grid grid-cols-2 gap-2 rounded-xl bg-white/[0.03] p-3 sm:grid-cols-[1.1fr_1fr_1fr_0.8fr_0.8fr_70px_28px]">
                        <input className={campo} list="tipos-componente" value={it.tipo} onChange={(e) => mudarItem(k, { tipo: e.target.value })} placeholder="Tipo" aria-label="Tipo" />
                        <input className={campo} value={it.marca} onChange={(e) => mudarItem(k, { marca: e.target.value })} placeholder="Marca" aria-label="Marca" />
                        <input className={campo} value={it.conexao} onChange={(e) => mudarItem(k, { conexao: e.target.value })} placeholder="Conexão (HE, CM, GM…)" aria-label="Conexão" />
                        <input className={campo} value={it.plataforma} onChange={(e) => mudarItem(k, { plataforma: e.target.value })} placeholder="Plataforma / Ø" aria-label="Plataforma" />
                        <input className={campo} value={it.altura} onChange={(e) => mudarItem(k, { altura: e.target.value })} placeholder="Altura" aria-label="Altura" />
                        <input className={campo} type="number" min={0} value={it.quantidade} onChange={(e) => mudarItem(k, { quantidade: Math.max(0, Number(e.target.value) || 0) })} aria-label="Quantidade" />
                        <button type="button" onClick={() => setEntrada((e) => (e ? { ...e, itens: e.itens.filter((_, x) => x !== k) } : e))} className="text-lg text-zinc-500 hover:text-rose-300" title="Tirar">
                          ×
                        </button>
                        <input className={`${campo} col-span-2 sm:col-span-7`} value={it.descricao} onChange={(e) => mudarItem(k, { descricao: e.target.value })} placeholder="Código / observação (opcional)" aria-label="Descrição" />
                      </div>
                    ))}
                  </div>
                  <button type="button" onClick={() => setEntrada((e) => (e ? { ...e, itens: [...e.itens, itemVazio()] } : e))} className="mt-2 text-sm text-pink-300 hover:underline">
                    + adicionar outro item
                  </button>

                  <p className="mb-2 mt-5 text-sm font-semibold text-white">De quem é?</p>
                  {seletorDono(entrada.dono, (v) => setEntrada((e) => (e ? { ...e, dono: v } : e)))}

                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <Botao onClick={lancar} disabled={salvando}>{salvando ? "Lançando…" : "Lançar no estoque"}</Botao>
                    <button type="button" onClick={() => inputFoto.current?.click()} className="text-sm text-zinc-300 hover:text-white">
                      📷 Outra foto
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (entrada.previa) URL.revokeObjectURL(entrada.previa);
                        setEntrada(null);
                      }}
                      className="text-sm text-zinc-400 hover:text-white"
                    >
                      Cancelar
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </Panel>
      )}
      <datalist id="tipos-componente">
        {TIPOS_COMPONENTE.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard tom="violeta" icone={I.caixa} rotulo="Do laboratório" valor={totalLab} detalhe="peças em estoque" />
        <StatCard tom="ciano" icone={I.pessoas} rotulo="Dos dentistas" valor={totalDent} detalhe={`${donosComItens.length} ${donosComItens.length === 1 ? "dentista" : "dentistas"} com peças aqui`} />
        <StatCard tom="ambar" icone={I.relogio} rotulo="Zerados" valor={zerados} detalhe="itens sem unidade (repor ou pedir)" />
      </div>

      <Panel eyebrow="Estoque" title="Componentes guardados" badge={`${visiveis.length} ${visiveis.length === 1 ? "item" : "itens"}`}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {[["todos", "Todos"], [LAB, "Laboratório"], ...donosComItens.map((id) => [id, dono(id)])].map(([v, r]) => (
            <button key={v} type="button" onClick={() => setFiltro(v)} className={`gc-chip ${filtro === v ? "!bg-pink-400/20 !text-white" : ""}`}>
              {r}
            </button>
          ))}
          <input className="gc-input !w-auto min-w-[200px] flex-1 !py-2 text-sm sm:ml-auto sm:flex-none" placeholder="Buscar (marca, conexão, Ø…)" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>

        {grupos.length === 0 ? (
          <Vazio>{itens.length ? "Nada encontrado com esse filtro." : "Estoque vazio. Toque em “Fotografar componentes” para lançar os primeiros."}</Vazio>
        ) : (
          <div className="flex flex-col gap-6">
            {grupos.map(([k, lista]) => (
              <div key={k}>
                <p className="mb-2 text-sm font-semibold text-zinc-300">
                  {k === LAB ? "🏭 Laboratório" : `🦷 ${dono(k)}`} <span className="font-normal text-zinc-500">· {lista.reduce((s, i) => s + i.quantidade, 0)} peças</span>
                </p>
                <div className="flex flex-col gap-2">
                  {lista.map((i) => {
                    const h = historico[i.id];
                    return (
                      <div key={i.id} className="rounded-xl bg-white/[0.03] px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className={`flex h-9 min-w-[2.25rem] items-center justify-center rounded-lg px-2 text-sm font-bold ${i.quantidade === 0 ? "bg-rose-500/15 text-rose-300" : "bg-white/10 text-white"}`}>
                            {i.quantidade}
                          </span>
                          <span className="min-w-0 flex-1 basis-[calc(100%-3.5rem)] sm:basis-auto">
                            <span className="block text-sm font-semibold text-white sm:truncate">{nomeItem(i)}</span>
                            {i.descricao && <span className="block truncate text-xs text-zinc-400">{i.descricao}</span>}
                          </span>
                          <span className="ml-auto flex items-center gap-3">
                          {i.foto && (
                            <a href={`/api/admin/estoque?foto=${encodeURIComponent(i.foto)}`} target="_blank" rel="noreferrer" className="text-xs text-sky-300 hover:underline" title="Ver foto">
                              📷
                            </a>
                          )}
                          <button type="button" onClick={() => verHistorico(i.id)} className="text-xs text-zinc-400 hover:text-white">
                            Histórico
                          </button>
                          <button type="button" onClick={() => setEdicao({ ...i, dono: i.dentista_id ?? LAB })} className="text-xs text-zinc-400 hover:text-white">
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={i.quantidade === 0}
                            onClick={() => setBaixa({ item: i, qtd: 1, pedido: "", obs: "" })}
                            className="rounded-lg bg-pink-500/80 px-3 py-1.5 text-xs font-bold text-white hover:bg-pink-500 disabled:opacity-30"
                          >
                            Usar
                          </button>
                          </span>
                        </div>
                        {h && (
                          <div className="mt-2 border-t border-white/5 pt-2 text-xs text-zinc-400">
                            {h === "carregando" ? (
                              "Carregando…"
                            ) : h.length === 0 ? (
                              "Sem movimentos."
                            ) : (
                              <ul className="flex flex-col gap-1">
                                {h.map((m) => (
                                  <li key={m.id}>
                                    <span className="text-zinc-500">{dataHora(m.criado_em)}</span> ·{" "}
                                    {m.tipo === "entrada" ? (
                                      <span className="text-emerald-300">+{m.quantidade} entrada</span>
                                    ) : m.tipo === "saida" ? (
                                      <span className="text-pink-300">−{m.quantidade} usado</span>
                                    ) : (
                                      <span className="text-amber-300">ajuste para {m.quantidade}</span>
                                    )}
                                    {m.pedidos && ` na ${numeroOS(m.pedidos.numero)} (${m.pedidos.paciente_nome})`}
                                    {m.observacao && m.tipo !== "ajuste" ? ` — ${m.observacao}` : ""}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {baixa && (
        <Janela titulo={`Usar: ${nomeItem(baixa.item)}`} subtitulo={`Estoque de ${dono(baixa.item.dentista_id)} · ${baixa.item.quantidade} disponível(is)`} fechar={() => setBaixa(null)}>
          <label className="flex flex-col gap-1.5 text-sm text-zinc-300">
            Quantidade
            <div className="flex items-center gap-2">
              <button type="button" className="gc-btn gc-btn-secundario !px-3 !py-1.5" onClick={() => setBaixa({ ...baixa, qtd: Math.max(1, baixa.qtd - 1) })}>−</button>
              <span className="w-10 text-center text-lg font-bold text-white">{baixa.qtd}</span>
              <button type="button" className="gc-btn gc-btn-secundario !px-3 !py-1.5" onClick={() => setBaixa({ ...baixa, qtd: Math.min(baixa.item.quantidade, baixa.qtd + 1) })}>+</button>
            </div>
          </label>
          <label className="mt-4 flex flex-col gap-1.5 text-sm text-zinc-300">
            Usado na OS
            <select className="gc-input" value={baixa.pedido} onChange={(e) => setBaixa({ ...baixa, pedido: e.target.value })}>
              <option value="">— sem OS —</option>
              {[...ordens]
                .sort((a, b) => Number(b.dentista_id === baixa.item.dentista_id) - Number(a.dentista_id === baixa.item.dentista_id))
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {numeroOS(o.numero)} · {o.paciente_nome}
                    {o.dentista_id && o.dentista_id !== baixa.item.dentista_id ? ` (${dono(o.dentista_id)})` : ""}
                  </option>
                ))}
            </select>
            {baixa.item.dentista_id && <span className="text-xs text-zinc-500">As OS de {dono(baixa.item.dentista_id)} aparecem primeiro.</span>}
          </label>
          <label className="mt-4 flex flex-col gap-1.5 text-sm text-zinc-300">
            Observação (opcional)
            <input className="gc-input" value={baixa.obs} onChange={(e) => setBaixa({ ...baixa, obs: e.target.value })} placeholder="Ex.: dente 36" />
          </label>
          <div className="mt-6 flex items-center gap-3">
            <Botao onClick={confirmarBaixa} disabled={salvando}>{salvando ? "Salvando…" : "Dar baixa"}</Botao>
            <button type="button" onClick={() => setBaixa(null)} className="text-sm text-zinc-400 hover:text-white">Cancelar</button>
          </div>
        </Janela>
      )}

      {edicao && (
        <Janela titulo="Editar componente" subtitulo="Mudou a contagem? Ajuste a quantidade — fica registrado no histórico." fechar={() => setEdicao(null)}>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ["tipo", "Tipo"],
                ["marca", "Marca"],
                ["conexao", "Conexão"],
                ["plataforma", "Plataforma / Ø"],
                ["altura", "Altura"],
              ] as const
            ).map(([k, r]) => (
              <label key={k} className="flex flex-col gap-1 text-xs text-zinc-400">
                {r}
                <input className={campo} list={k === "tipo" ? "tipos-componente" : undefined} value={edicao[k]} onChange={(e) => setEdicao({ ...edicao, [k]: e.target.value })} />
              </label>
            ))}
            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              Quantidade
              <input className={campo} type="number" min={0} value={edicao.quantidade} onChange={(e) => setEdicao({ ...edicao, quantidade: Math.max(0, Number(e.target.value) || 0) })} />
            </label>
            <label className="col-span-2 flex flex-col gap-1 text-xs text-zinc-400">
              Código / observação
              <input className={campo} value={edicao.descricao} onChange={(e) => setEdicao({ ...edicao, descricao: e.target.value })} />
            </label>
          </div>
          <p className="mb-2 mt-4 text-sm font-semibold text-white">De quem é?</p>
          {seletorDono(edicao.dono, (v) => setEdicao({ ...edicao, dono: v || LAB }))}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Botao onClick={() => salvarEdicao()} disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</Botao>
            <button type="button" onClick={() => setEdicao(null)} className="text-sm text-zinc-400 hover:text-white">Cancelar</button>
            <button type="button" onClick={() => salvarEdicao(true)} className="ml-auto text-sm text-rose-400 hover:underline">Excluir</button>
          </div>
        </Janela>
      )}
    </>
  );
}

function Janela({ titulo, subtitulo, fechar, children }: { titulo: string; subtitulo?: string; fechar: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4" onClick={fechar}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/10 bg-[#0c0c0f] p-5 text-zinc-200 shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-white">{titulo}</h3>
            {subtitulo && <p className="text-xs text-zinc-400">{subtitulo}</p>}
          </div>
          <button type="button" onClick={fechar} className="text-xl leading-none text-zinc-500 hover:text-white" aria-label="Fechar">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
