-- Estoque de componentes (ti-bases, análogos, parafusos protéticos).
-- Cada item é do laboratório (dentista_id nulo) ou de um dentista que deixou o componente no lab.
create table if not exists estoque_itens (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,                 -- Ti-base | Análogo | Parafuso protético | outro
  marca text not null default '',     -- fabricante (Neodent, Straumann, S.I.N., Conexão…)
  conexao text not null default '',   -- HE, HI, Cone Morse, GM, Mini Pilar…
  plataforma text not null default '',-- diâmetro / plataforma (ex.: 4.1, 3.5, NP/RP)
  altura text not null default '',    -- altura de cinta / altura (ex.: 1.5 mm)
  descricao text not null default '', -- código/observação livre
  dentista_id uuid references dentistas(id) on delete set null,
  quantidade integer not null default 0 check (quantidade >= 0),
  foto text,                          -- caminho no bucket "estoque"
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists estoque_itens_dentista on estoque_itens (dentista_id);

create table if not exists estoque_movimentos (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references estoque_itens(id) on delete cascade,
  tipo text not null check (tipo in ('entrada', 'saida', 'ajuste')),
  quantidade integer not null,        -- sempre positivo; "ajuste" guarda a nova quantidade
  pedido_id uuid references pedidos(id) on delete set null,
  observacao text,
  criado_em timestamptz not null default now()
);
create index if not exists estoque_mov_item on estoque_movimentos (item_id, criado_em desc);
create index if not exists estoque_mov_pedido on estoque_movimentos (pedido_id);

-- Só o servidor (service role) acessa.
alter table estoque_itens enable row level security;
alter table estoque_movimentos enable row level security;

-- Fotos dos componentes (privado).
insert into storage.buckets (id, name, public, file_size_limit)
values ('estoque', 'estoque', false, 10485760)
on conflict (id) do nothing;
