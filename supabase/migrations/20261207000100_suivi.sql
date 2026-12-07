-- =====================================================================
--  Wird — sauvegarde du suivi quotidien (compte facultatif).
--  Chaque utilisateur ne voit et n'écrit que ses propres lignes (RLS).
--  Les données sont pensées pour se fusionner sans conflit entre appareils :
--   - essais : ajout seulement (l'identifiant vient de l'appareil) ;
--   - temps_lecture : une ligne par appareil et par jour, qui ne fait que grandir ;
--   - objectifs : un seul jeu, la modification la plus récente gagne.
-- =====================================================================

create table public.essais (
  utilisateur uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  jour date not null,
  quand timestamptz not null,
  lecture text not null check (lecture in ('hafs', 'warsh')),
  sourate smallint not null check (sourate between 1 and 114),
  du smallint not null check (du between 1 and 286),
  au smallint not null check (au between 1 and 286 and au >= du),
  score smallint not null check (score between 0 and 100),
  fautes jsonb not null default '[]'::jsonb
    check (jsonb_typeof(fautes) = 'array' and jsonb_array_length(fautes) <= 40 and pg_column_size(fautes) <= 8000),
  maj_le timestamptz not null default now(),
  primary key (utilisateur, id)
);
create index essais_maj on public.essais (utilisateur, maj_le);

create table public.temps_lecture (
  utilisateur uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 120),
  appareil text not null check (length(appareil) between 1 and 64),
  jour date not null,
  secondes integer not null check (secondes between 0 and 172800),
  maj_le timestamptz not null default now(),
  primary key (utilisateur, id)
);
create index temps_lecture_maj on public.temps_lecture (utilisateur, maj_le);

create table public.objectifs (
  utilisateur uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  minutes smallint not null check (minutes between 0 and 240),
  versets smallint not null check (versets between 0 and 600),
  recitations smallint not null check (recitations between 0 and 50),
  modifie_le timestamptz not null,
  maj_le timestamptz not null default now()
);

-- ---------- Fusion côté base : jamais de recul -----------------------
-- Un essai ne change pas ; le temps ne fait que grandir ; des objectifs plus anciens ne remplacent pas
-- des plus récents (deux appareils qui envoient dans le désordre).
create function public.fusion_essai() returns trigger language plpgsql set search_path = '' as $$
begin
  return old; -- un essai déjà gardé ne change plus
end $$;

create function public.fusion_temps() returns trigger language plpgsql set search_path = '' as $$
begin
  new.secondes := greatest(old.secondes, new.secondes);
  new.appareil := old.appareil;
  new.jour := old.jour;
  new.maj_le := now();
  return new;
end $$;

create function public.fusion_objectifs() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.modifie_le < old.modifie_le then
    return old;
  end if;
  new.maj_le := now();
  return new;
end $$;

create function public.horodater() returns trigger language plpgsql set search_path = '' as $$
begin
  new.maj_le := now();
  return new;
end $$;

create trigger essais_fusion before update on public.essais for each row execute function public.fusion_essai();
create trigger essais_horodatage before insert on public.essais for each row execute function public.horodater();
create trigger temps_fusion before update on public.temps_lecture for each row execute function public.fusion_temps();
create trigger temps_horodatage before insert on public.temps_lecture for each row execute function public.horodater();
create trigger objectifs_fusion before update on public.objectifs for each row execute function public.fusion_objectifs();
create trigger objectifs_horodatage before insert on public.objectifs for each row execute function public.horodater();

-- ---------- Règles d'accès -------------------------------------------
alter table public.essais enable row level security;
alter table public.temps_lecture enable row level security;
alter table public.objectifs enable row level security;

create policy "essais : les miens" on public.essais for all to authenticated
  using (utilisateur = (select auth.uid())) with check (utilisateur = (select auth.uid()));
create policy "temps : les miens" on public.temps_lecture for all to authenticated
  using (utilisateur = (select auth.uid())) with check (utilisateur = (select auth.uid()));
create policy "objectifs : les miens" on public.objectifs for all to authenticated
  using (utilisateur = (select auth.uid())) with check (utilisateur = (select auth.uid()));

revoke all on public.essais, public.temps_lecture, public.objectifs from anon;
grant select, insert, update, delete on public.essais, public.temps_lecture, public.objectifs to authenticated;

-- ---------- Suppression du compte (exigée par les stores) ------------
-- L'utilisateur supprime lui-même son compte : ses données partent avec (on delete cascade).
create function public.supprimer_mon_compte() returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'non connecté';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.supprimer_mon_compte() from public, anon;
grant execute on function public.supprimer_mon_compte() to authenticated;
