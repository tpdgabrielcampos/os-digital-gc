-- OS "sem custo" (refação, garantia, cortesia): entra no fechamento com R$ 0.
alter table pedidos add column if not exists sem_custo boolean not null default false;
