-- 04/12/2026 · Gerenciador mais rápido (os números não mudam: as mesmas linhas, só lidas de forma mais barata)

-- 1) Vista "hot": a mesma lista de entidades (4859 = 4859, conferido), mas lê ads_daily UMA vez em vez de três.
--    3,9 s -> 0,1 s. security_invoker: passa a respeitar o RLS de ads_entities (antes a vista corria como
--    postgres e a chave pública conseguia lê-la sem login).
create or replace view public.ads_entities_hot with (security_invoker = true) as
with r as (
  select distinct x as id
  from public.ads_daily d, unnest(array[d.ad_id, d.adset_id, d.campaign_id]) x
  where d.day >= current_date - 90 and x is not null)
select e.id, e.level, e.account_id, e.campaign_id, e.adset_id, e.name, e.status, e.effective_status, e.objective,
       e.optimization_goal, e.daily_budget, e.lifetime_budget, e.bid_strategy, e.created_time, e.start_time, e.stop_time,
       e.thumb, e.updated_at, e.post
from public.ads_entities e
where e.effective_status = any (array['ACTIVE','IN_PROCESS','WITH_ISSUES','PENDING_REVIEW','PREAPPROVED','PENDING_BILLING_INFO'])
   or e.created_time >= now() - interval '30 days'
   or e.id in (select id from r);
revoke all on public.ads_entities_hot from anon;
grant select on public.ads_entities_hot to authenticated;

-- 2) Todas as entidades num só pedido e sem miniatura (as miniaturas eram 11 dos 16 MB).
--    A página pede as miniaturas que faltam só para as linhas que mostra.
create or replace function public.ads_ents_all()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  -- ordenado por id, como o carregamento antigo (a ordem decide o "primeiro conjunto" de campanhas sem entrega)
  return (select coalesce(jsonb_agg(to_jsonb(e) - 'thumb' order by e.id), '[]'::jsonb) from ads_entities e);
end $$;
revoke all on function public.ads_ents_all() from public, anon;
grant execute on function public.ads_ents_all() to authenticated;

-- 3) Período num só pedido (antes: páginas de 1000 linhas e cada página recalculava o período inteiro).
--    Mesma função ads_period por baixo: valores iguais.
create or replace function public.ads_period_json(s date, u date, acc text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) from public.ads_period(s, u, acc) p);
end $$;
revoke all on function public.ads_period_json(date, date, text) from public, anon;
grant execute on function public.ads_period_json(date, date, text) to authenticated;

-- 4) RLS: is_admin() calculado uma vez por pedido, não uma vez por linha (como já está nas outras tabelas).
alter policy ads_reach_admin on public.ads_reach using ((select public.is_admin()));
alter policy ads_reach_req_admin on public.ads_reach_req using ((select public.is_admin()));
alter policy ads_check_admin on public.ads_check using ((select public.is_admin()));
