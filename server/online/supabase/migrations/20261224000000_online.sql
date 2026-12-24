-- Modo online (só entre amigos).
-- As tabelas ficam no esquema `jogo`, que a API não enxerga. O app só conversa com as funções do fim do arquivo, e cada
-- uma confere quem está chamando (auth.uid()). Ninguém entra sem convite; amigos veem só o cartão de torcedor.
create schema jogo;
revoke all on schema jogo from public;

create table jogo.membros (
  id uuid primary key references auth.users on delete cascade,
  codigo text not null unique check (codigo ~ '^[A-HJ-NP-Z2-9]{8}$'),
  desde timestamptz not null default now()
);
-- convite do primeiro jogador (o dono do grupo): vale uma vez só
create table jogo.convite_inicial (codigo text primary key check (codigo ~ '^[A-HJ-NP-Z2-9]{8}$'));

create table jogo.cartoes (
  id uuid primary key references jogo.membros on delete cascade,
  nome text not null check (length(nome) between 1 and 40),
  dados jsonb not null default '{}' check (pg_column_size(dados) < 2000),
  em timestamptz not null default now()
);
create table jogo.amizades (
  a uuid not null references jogo.membros on delete cascade,
  b uuid not null references jogo.membros on delete cascade,
  desde timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index on jogo.amizades (b);
create table jogo.saves (
  dono uuid not null references jogo.membros on delete cascade,
  lugar smallint not null check (lugar between 0 and 9),
  rev integer not null,
  info jsonb not null check (pg_column_size(info) < 2000),
  dados bytea not null check (octet_length(dados) between 1 and 3600000),
  em timestamptz not null default now(),
  primary key (dono, lugar)
);
create table jogo.duelos (
  id uuid primary key default gen_random_uuid(),
  de uuid not null references jogo.membros on delete cascade,
  para uuid not null references jogo.membros on delete cascade,
  casa text not null check (length(casa) between 1 and 40),
  fora text not null check (length(fora) between 1 and 40),
  semente bigint not null,
  confere bigint not null,
  -- quanto dura, em ms: respostas que chegam depois do fim não valem, senão cada aparelho veria um resultado
  dura integer not null check (dura between 60000 and 600000),
  situacao text not null default 'convite' check (situacao in ('convite', 'marcado', 'recusado', 'cancelado')),
  criado timestamptz not null default now(),
  inicio timestamptz
);
create index on jogo.duelos (de);
create index on jogo.duelos (para);
create table jogo.respostas (
  duelo uuid not null references jogo.duelos on delete cascade,
  quem uuid not null references jogo.membros on delete cascade,
  passo text not null check (length(passo) between 1 and 20),
  opcao smallint not null check (opcao between 0 and 99),
  ms integer not null check (ms between 0 and 60000),
  primary key (duelo, quem, passo)
);
create index on jogo.respostas (quem);
alter table jogo.membros enable row level security;
alter table jogo.convite_inicial enable row level security;
alter table jogo.cartoes enable row level security;
alter table jogo.amizades enable row level security;
alter table jogo.saves enable row level security;
alter table jogo.duelos enable row level security;
alter table jogo.respostas enable row level security;

-- ---------- Ajudantes (não são chamados pelo app) ----------
create function jogo.ms(t timestamptz) returns bigint language sql stable set search_path = '' as $$ select (extract(epoch from t) * 1000)::bigint $$;

/* Quem está chamando; recusa quem não entrou no grupo. */
create function jogo.eu() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v uuid := auth.uid();
begin
  if v is null or not exists (select 1 from jogo.membros where id = v) then raise exception 'fora' using errcode = '42501'; end if;
  return v;
end $$;

create function jogo.sao_amigos(x uuid, y uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from jogo.amizades where a = least(x, y) and b = greatest(x, y)) $$;

create function jogo.codigo_novo() returns text language plpgsql volatile set search_path = '' as $$
declare
  letras constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  sorte bytea; c text;
begin
  loop
    sorte := extensions.gen_random_bytes(8);
    select string_agg(substr(letras, get_byte(sorte, i) % 32 + 1, 1), '') into c from generate_series(0, 7) i;
    exit when not exists (select 1 from jogo.membros where codigo = c);
  end loop;
  return c;
end $$;

create function jogo.cartao(quem uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select dados || jsonb_build_object('name', nome, 'at', jogo.ms(em)) from jogo.cartoes where id = quem $$;

create function jogo.duelo_json(d jogo.duelos) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', d.id, 'host', d.de, 'guest', d.para, 'home', d.casa, 'away', d.fora, 'seed', d.semente, 'check', d.confere,
    'hostName', (select nome from jogo.cartoes where id = d.de), 'guestName', (select nome from jogo.cartoes where id = d.para),
    'status', d.situacao, 'createdAt', jogo.ms(d.criado), 'startAt', jogo.ms(d.inicio)) $$;

-- ---------- Conta e grupo ----------
/* Só a função criar-conta usa: confere o convite antes de abrir a conta. */
create function public.convite_vale(codigo text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from jogo.membros m where m.codigo = $1) or exists (select 1 from jogo.convite_inicial i where i.codigo = $1) $$;

/* Meu código de convite, ou nulo se ainda não entrei no grupo. */
create function public.meu_codigo() returns text language sql stable security definer set search_path = '' as $$
  select codigo from jogo.membros where id = auth.uid() $$;

/* Entra no grupo com o convite de um amigo (os dois já viram amigos). Devolve o código da pessoa. */
create function public.entrar(nome text, convite text) returns text language plpgsql security definer set search_path = '' as $$
declare v uuid := auth.uid(); amigo uuid; c text;
begin
  if v is null then raise exception 'fora' using errcode = '42501'; end if;
  select codigo into c from jogo.membros where id = v;
  if c is not null then return c; end if;
  select id into amigo from jogo.membros where codigo = convite;
  if amigo is null then
    delete from jogo.convite_inicial i where i.codigo = convite;
    if not found then raise exception 'convite'; end if;
  end if;
  c := jogo.codigo_novo();
  insert into jogo.membros (id, codigo) values (v, c);
  insert into jogo.cartoes (id, nome) values (v, left(trim(entrar.nome), 40));
  if amigo is not null then insert into jogo.amizades (a, b) values (least(v, amigo), greatest(v, amigo)); end if;
  return c;
end $$;

/* Troca o convite: o antigo para de valer. Quem já é amigo continua. */
create function public.trocar_codigo() returns text language plpgsql security definer set search_path = '' as $$
declare v uuid := jogo.eu(); c text := jogo.codigo_novo();
begin
  update jogo.membros set codigo = c where id = v;
  return c;
end $$;

/* Apaga a conta e, em cascata, tudo o que é da pessoa. */
create function public.apagar_conta() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'fora' using errcode = '42501'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- ---------- Amigos ----------
create function public.adicionar_amigo(convite text) returns text language plpgsql security definer set search_path = '' as $$
declare v uuid := jogo.eu(); amigo uuid;
begin
  select id into amigo from jogo.membros where codigo = convite;
  if amigo is null then raise exception 'convite'; end if;
  if amigo = v then raise exception 'proprio'; end if;
  insert into jogo.amizades (a, b) values (least(v, amigo), greatest(v, amigo)) on conflict do nothing;
  return (select nome from jogo.cartoes where id = amigo);
end $$;

/* Desfaz a amizade e troca o meu código, senão a pessoa voltaria com o antigo. Devolve o código novo. */
create function public.desfazer_amizade(amigo uuid) returns text language plpgsql security definer set search_path = '' as $$
declare v uuid := jogo.eu();
begin
  delete from jogo.amizades where a = least(v, amigo) and b = greatest(v, amigo);
  delete from jogo.duelos where (de = v and para = amigo) or (de = amigo and para = v);
  return public.trocar_codigo();
end $$;

create function public.meus_amigos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := jogo.eu();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('uid', x.id, 'profile', jogo.cartao(x.id)) order by x.desde), '[]')
    from (select case when a = v then b else a end as id, desde from jogo.amizades where v in (a, b)) x);
end $$;

create function public.meu_cartao() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin return jogo.cartao(jogo.eu()); end $$;

/* Publica o cartão. Só passam os campos conhecidos, e os números têm de ser números. */
create function public.publicar_cartao(nome text, clube text, cidade text, temporada integer, agora bigint, jogo_id text, numeros jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := jogo.eu(); n jsonb;
begin
  if length(clube) > 40 or length(cidade) > 40 or length(jogo_id) > 40 then raise exception 'dados'; end if;
  select coalesce(jsonb_object_agg(key, value), '{}') into n from jsonb_each(numeros)
    where key in ('jogos', 'estadios', 'classicos', 'finais', 'titulos', 'cidades', 'paises', 'km', 'conquistas', 'xp', 'temporadas')
      and case when jsonb_typeof(value) = 'number' then value::numeric between 0 and 1e15 else false end;
  update jogo.cartoes c set nome = publicar_cartao.nome, em = now(),
    dados = jsonb_build_object('clubId', clube, 'cityId', cidade, 'season', temporada, 'gameNow', agora, 'gameId', jogo_id, 'stats', n)
    where c.id = v;
end $$;

-- ---------- Jogos na nuvem ----------
create function public.meus_jogos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := jogo.eu();
begin
  return (select coalesce(jsonb_agg(info || jsonb_build_object('slot', lugar::text, 'rev', rev, 'size', octet_length(dados), 'at', jogo.ms(em)) order by em desc), '[]')
    from jogo.saves where dono = v);
end $$;

/* Grava só se `conhecida` ainda for a versão da nuvem (0 = lugar vazio): aparelho atrasado nunca apaga o mais novo. */
create function public.guardar_jogo(lugar integer, conhecida integer, info jsonb, dados text) returns integer
language plpgsql security definer set search_path = '' as $$
declare v uuid := jogo.eu();
begin
  if conhecida = 0 then
    insert into jogo.saves (dono, lugar, rev, info, dados) values (v, guardar_jogo.lugar, 1, guardar_jogo.info, decode(guardar_jogo.dados, 'base64')) on conflict do nothing;
  else
    update jogo.saves s set rev = conhecida + 1, info = guardar_jogo.info, dados = decode(guardar_jogo.dados, 'base64'), em = now()
      where s.dono = v and s.lugar = guardar_jogo.lugar and s.rev = conhecida;
  end if;
  if not found then raise exception 'conflito'; end if;
  return conhecida + 1;
end $$;

create function public.baixar_jogo(lugar integer, versao integer) returns text language plpgsql stable security definer set search_path = '' as $$
declare v uuid := jogo.eu(); d text;
begin
  select encode(s.dados, 'base64') into d from jogo.saves s where s.dono = v and s.lugar = baixar_jogo.lugar and s.rev = versao;
  if d is null then raise exception 'conflito'; end if;
  return d;
end $$;

create function public.apagar_jogo(lugar integer) returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := jogo.eu();
begin delete from jogo.saves s where s.dono = v and s.lugar = apagar_jogo.lugar; end $$;

-- ---------- Duelo ao vivo ----------
create function public.hora_do_servidor() returns bigint language sql volatile set search_path = '' as $$ select (extract(epoch from clock_timestamp()) * 1000)::bigint $$;

/* Chama um amigo. Se ele acabou de me chamar também, vale o convite dele e a partida já fica marcada. */
create function public.chamar_duelo(amigo uuid, casa text, fora text, semente bigint, confere bigint, dura integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := jogo.eu(); d jogo.duelos;
begin
  if not jogo.sao_amigos(v, amigo) then raise exception 'fora' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(v, amigo)::text || greatest(v, amigo)::text, 0));
  delete from jogo.duelos where de = v and (situacao <> 'marcado' or criado < now() - interval '1 hour');
  update jogo.duelos x set situacao = 'marcado', inicio = now() + interval '8 seconds'
    where x.de = amigo and x.para = v and x.situacao = 'convite' and x.criado > now() - interval '2 minutes'
    returning * into d;
  if d.id is null then
    insert into jogo.duelos (de, para, casa, fora, semente, confere, dura)
      values (v, amigo, chamar_duelo.casa, chamar_duelo.fora, chamar_duelo.semente, chamar_duelo.confere, chamar_duelo.dura) returning * into d;
  end if;
  return jogo.duelo_json(d);
end $$;

create function public.meus_duelos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := jogo.eu();
begin
  return (select coalesce(jsonb_agg(jogo.duelo_json(d) order by d.criado desc), '[]')
    from jogo.duelos d where v in (d.de, d.para) and d.criado > now() - interval '15 minutes');
end $$;

/* Aceita ou recusa. Aceitar marca o início para daqui a 8 segundos, no relógio do servidor. */
create function public.responder_duelo(duelo uuid, aceita boolean) returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := jogo.eu();
begin
  update jogo.duelos set situacao = case when aceita then 'marcado' else 'recusado' end, inicio = case when aceita then now() + interval '8 seconds' end
    where id = duelo and para = v and situacao = 'convite' and (not aceita or criado > now() - interval '2 minutes 10 seconds');
  if aceita and not found then raise exception 'passou'; end if;
end $$;

create function public.cancelar_duelo(duelo uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := jogo.eu();
begin update jogo.duelos set situacao = 'cancelado' where id = duelo and de = v and situacao = 'convite'; end $$;

/* Só a primeira resposta de cada pergunta vale. */
create function public.responder_passo(duelo uuid, passo text, opcao integer, ms integer) returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := jogo.eu();
begin
  if not exists (select 1 from jogo.duelos d where d.id = duelo and v in (d.de, d.para) and d.situacao = 'marcado' and now() between d.inicio and d.inicio + (d.dura + 2000) * interval '1 millisecond') then
    raise exception 'passou';
  end if;
  insert into jogo.respostas (duelo, quem, passo, opcao, ms) values (responder_passo.duelo, v, responder_passo.passo, responder_passo.opcao, responder_passo.ms) on conflict do nothing;
end $$;

create function public.respostas_do_duelo(duelo uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := jogo.eu();
begin
  if not exists (select 1 from jogo.duelos d where d.id = duelo and v in (d.de, d.para)) then raise exception 'fora' using errcode = '42501'; end if;
  return (select coalesce(jsonb_object_agg(q.quem, q.r), '{}') from (
    select r.quem, jsonb_object_agg(r.passo, jsonb_build_object('pick', r.opcao, 'ms', r.ms)) as r from jogo.respostas r where r.duelo = respostas_do_duelo.duelo group by r.quem) q);
end $$;

-- ---------- Quem pode chamar o quê ----------
revoke all on all functions in schema jogo from public, anon, authenticated;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (
    'convite_vale', 'meu_codigo', 'entrar', 'trocar_codigo', 'apagar_conta', 'adicionar_amigo', 'desfazer_amizade', 'meus_amigos', 'meu_cartao', 'publicar_cartao',
    'meus_jogos', 'guardar_jogo', 'baixar_jogo', 'apagar_jogo', 'hora_do_servidor', 'chamar_duelo', 'meus_duelos', 'responder_duelo', 'cancelar_duelo', 'responder_passo', 'respostas_do_duelo')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if f::text not like '%convite_vale%' then execute format('grant execute on function %s to authenticated', f); end if;
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
