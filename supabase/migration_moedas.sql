-- Tabelas de preço em Real, Dólar e Peso chileno.
alter table tabelas_preco add column if not exists moeda text not null default 'BRL';
alter table pedidos add column if not exists moeda text not null default 'BRL';
alter table fin_lancamentos add column if not exists moeda text not null default 'BRL';
do $$ begin
  alter table tabelas_preco add constraint tabelas_preco_moeda_check check (moeda in ('BRL','USD','CLP'));
exception when duplicate_object then null; end $$;

-- Recebimentos parciais (cliente que deposita aos poucos durante o mês).
alter table fin_lancamentos add column if not exists pagamentos jsonb not null default '[]'::jsonb;
