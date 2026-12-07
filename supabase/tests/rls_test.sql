-- =====================================================================
--  Tests des règles d'accès (RLS) et des règles de fusion.
--  Lancés en CI sur la base Supabase locale : `npm run db:test`.
--  Tout se passe dans une transaction annulée à la fin : aucune trace.
--  Le moindre échec lève une exception → code de sortie non nul.
-- =====================================================================
begin;

-- ---------- Outils de test -------------------------------------------
create function pg_temp.en_tant_que(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function pg_temp.anonyme() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
end $$;

create function pg_temp.console() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end $$;

create function pg_temp.attendu(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'ÉCHEC : %', msg; end if;
  raise notice 'ok — %', msg;
end $$;

create function pg_temp.doit_echouer(q text, msg text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    raise notice 'ok — % (refusé : %)', msg, sqlerrm;
    return;
  end;
  raise exception 'ÉCHEC : % (accepté alors qu''il devait être refusé)', msg;
end $$;

grant execute on function pg_temp.en_tant_que(uuid), pg_temp.anonyme(), pg_temp.console(),
  pg_temp.attendu(boolean, text), pg_temp.doit_echouer(text, text) to authenticated, anon;

-- ---------- Jeu de données -------------------------------------------
insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-00000000000a', 'amina@test.local'),
  ('b0000000-0000-0000-0000-00000000000b', 'bilal@test.local');

-- ---------- Chacun ses données ---------------------------------------
select pg_temp.en_tant_que('a0000000-0000-0000-0000-00000000000a');
insert into public.essais (id, jour, quand, lecture, sourate, du, au, score, fautes) values
  ('11111111-0000-0000-0000-000000000001', '2026-12-07', '2026-12-07T10:00:00Z', 'hafs', 1, 1, 7, 92,
   '[{"verset":2,"mot":"ٱلْحَمْدُ","regle":"madd"}]');
insert into public.temps_lecture (id, appareil, jour, secondes) values ('app-a:2026-12-07', 'app-a', '2026-12-07', 300);
insert into public.objectifs (minutes, versets, recitations, modifie_le) values (15, 10, 1, '2026-12-07T09:00:00Z');
select pg_temp.attendu((select count(*) from public.essais) = 1, 'Amina voit son essai');

select pg_temp.en_tant_que('b0000000-0000-0000-0000-00000000000b');
select pg_temp.attendu((select count(*) from public.essais) = 0, 'Bilal ne voit pas les essais d''Amina');
select pg_temp.attendu((select count(*) from public.temps_lecture) = 0, 'Bilal ne voit pas le temps d''Amina');
select pg_temp.attendu((select count(*) from public.objectifs) = 0, 'Bilal ne voit pas les objectifs d''Amina');
select pg_temp.doit_echouer(
  $q$insert into public.essais (utilisateur, id, jour, quand, lecture, sourate, du, au, score)
     values ('a0000000-0000-0000-0000-00000000000a', gen_random_uuid(), '2026-12-07', now(), 'hafs', 1, 1, 1, 50)$q$,
  'Bilal ne peut pas écrire au nom d''Amina');
update public.essais set score = 0;
delete from public.temps_lecture;
select pg_temp.console();
select pg_temp.attendu(
  (select score from public.essais where id = '11111111-0000-0000-0000-000000000001') = 92
  and (select count(*) from public.temps_lecture) = 1,
  'Bilal ne peut ni modifier ni effacer les données d''Amina');

-- Même identifiant d'essai chez deux utilisateurs : aucune interférence.
select pg_temp.en_tant_que('b0000000-0000-0000-0000-00000000000b');
insert into public.essais (id, jour, quand, lecture, sourate, du, au, score) values
  ('11111111-0000-0000-0000-000000000001', '2026-12-07', now(), 'warsh', 2, 1, 3, 40);
select pg_temp.console();
select pg_temp.attendu((select count(*) from public.essais) = 2, 'un même identifiant d''essai reste propre à chacun');

-- ---------- Anonyme : rien -------------------------------------------
select pg_temp.anonyme();
select pg_temp.doit_echouer('select count(*) from public.essais', 'un visiteur sans compte ne lit rien');
select pg_temp.doit_echouer('select public.supprimer_mon_compte()', 'un visiteur ne peut pas supprimer de compte');
select pg_temp.console();

-- ---------- Fusion ---------------------------------------------------
select pg_temp.en_tant_que('a0000000-0000-0000-0000-00000000000a');
-- Un appareil renvoie une valeur plus petite (envoi dans le désordre) : le temps ne recule pas.
insert into public.temps_lecture (id, appareil, jour, secondes) values ('app-a:2026-12-07', 'app-a', '2026-12-07', 120)
  on conflict (utilisateur, id) do update set secondes = excluded.secondes;
select pg_temp.attendu((select secondes from public.temps_lecture) = 300, 'le temps ne recule jamais');
insert into public.temps_lecture (id, appareil, jour, secondes) values ('app-a:2026-12-07', 'app-a', '2026-12-07', 420)
  on conflict (utilisateur, id) do update set secondes = excluded.secondes;
select pg_temp.attendu((select secondes from public.temps_lecture) = 420, 'le temps grandit');

-- Des objectifs plus anciens ne remplacent pas des plus récents.
insert into public.objectifs (minutes, versets, recitations, modifie_le) values (5, 0, 0, '2026-12-06T09:00:00Z')
  on conflict (utilisateur) do update set minutes = excluded.minutes, modifie_le = excluded.modifie_le;
select pg_temp.attendu((select minutes from public.objectifs) = 15, 'des objectifs plus anciens sont ignorés');
insert into public.objectifs (minutes, versets, recitations, modifie_le) values (20, 0, 0, '2026-12-08T09:00:00Z')
  on conflict (utilisateur) do update set minutes = excluded.minutes, modifie_le = excluded.modifie_le;
select pg_temp.attendu((select minutes from public.objectifs) = 20, 'des objectifs plus récents remplacent');

-- Un essai déjà gardé ne change plus (renvoi après une coupure réseau).
insert into public.essais (id, jour, quand, lecture, sourate, du, au, score) values
  ('11111111-0000-0000-0000-000000000001', '2026-12-07', now(), 'hafs', 1, 1, 7, 10)
  on conflict (utilisateur, id) do update set score = excluded.score;
select pg_temp.attendu((select score from public.essais) = 92, 'un essai renvoyé ne change pas');

-- ---------- Contraintes ----------------------------------------------
select pg_temp.doit_echouer(
  $q$insert into public.essais (id, jour, quand, lecture, sourate, du, au, score)
     values (gen_random_uuid(), '2026-12-07', now(), 'hafs', 115, 1, 1, 50)$q$, 'sourate inconnue refusée');
select pg_temp.doit_echouer(
  $q$insert into public.essais (id, jour, quand, lecture, sourate, du, au, score)
     values (gen_random_uuid(), '2026-12-07', now(), 'hafs', 1, 5, 2, 50)$q$, 'passage à l''envers refusé');
select pg_temp.doit_echouer(
  $q$insert into public.objectifs (minutes, versets, recitations, modifie_le) values (1000, 0, 0, now())
     on conflict (utilisateur) do update set minutes = excluded.minutes, modifie_le = excluded.modifie_le$q$,
  'objectif démesuré refusé');

-- ---------- Suppression du compte ------------------------------------
select public.supprimer_mon_compte();
select pg_temp.console();
select pg_temp.attendu(not exists (select 1 from auth.users where id = 'a0000000-0000-0000-0000-00000000000a'),
  'Amina a supprimé son compte');
select pg_temp.attendu(
  not exists (select 1 from public.essais where utilisateur = 'a0000000-0000-0000-0000-00000000000a')
  and not exists (select 1 from public.temps_lecture where utilisateur = 'a0000000-0000-0000-0000-00000000000a')
  and not exists (select 1 from public.objectifs where utilisateur = 'a0000000-0000-0000-0000-00000000000a'),
  'ses données sont parties avec lui');
select pg_temp.attendu(exists (select 1 from auth.users where id = 'b0000000-0000-0000-0000-00000000000b'),
  'le compte de Bilal est intact');

rollback;
