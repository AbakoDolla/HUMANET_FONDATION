-- HUMANET NETWORK GENEALOGY
-- Réutilise private.member_network (relation de parrainage existante).
-- Ajoute le statut, la vérification, l'historique, la protection anti-cycle
-- et les lectures dédiées membre / administration.
-- Aucune commission, aucun grade et aucun paiement ne sont calculés ici.

alter table private.member_network
  add column if not exists status text not null default 'active',
  add column if not exists verified_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

update private.member_network
set verified_at = coalesce(verified_at, joined_at),
    updated_at = coalesce(updated_at, joined_at)
where verified_at is null or updated_at is null;

alter table private.member_network
  alter column verified_at set default now(),
  alter column updated_at set default now();
alter table private.member_network
  alter column verified_at set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'member_network_status_check'
  ) then
    alter table private.member_network
      add constraint member_network_status_check check (status in ('active', 'revoked'));
  end if;
end;
$$;

-- Historique des relations de parrainage (création et corrections administratives).
create table if not exists private.network_sponsorship_history (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.member_profiles (user_id) on delete cascade,
  previous_sponsor_id uuid references public.member_profiles (user_id) on delete set null,
  new_sponsor_id uuid references public.member_profiles (user_id) on delete set null,
  action text not null check (action in ('created', 'corrected')),
  changed_by uuid references public.member_profiles (user_id) on delete set null,
  reason text,
  created_at timestamptz not null default now(),
  check (reason is null or length(btrim(reason)) between 1 and 500)
);

create index if not exists network_history_member_idx
  on private.network_sponsorship_history (member_id, created_at desc);
create index if not exists network_history_created_idx
  on private.network_sponsorship_history (created_at desc);

alter table private.network_sponsorship_history enable row level security;
revoke all on private.network_sponsorship_history from public, anon, authenticated;

-- Empêcher l'auto-parrainage et toute boucle dans la chaîne.
create or replace function private.member_network_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  cursor_id uuid;
  steps int := 0;
begin
  if new.sponsor_id is not null then
    if new.sponsor_id = new.user_id then
      raise exception 'Self sponsorship is not allowed' using errcode = '23514';
    end if;
    if not exists (select 1 from public.member_profiles where user_id = new.sponsor_id) then
      raise exception 'Sponsor account does not exist' using errcode = '23514';
    end if;
    cursor_id := new.sponsor_id;
    while cursor_id is not null loop
      if cursor_id = new.user_id then
        raise exception 'Circular sponsorship is not allowed' using errcode = '23514';
      end if;
      steps := steps + 1;
      if steps > 10000 then
        raise exception 'Network depth limit exceeded' using errcode = '23514';
      end if;
      select mn.sponsor_id into cursor_id
      from private.member_network as mn
      where mn.user_id = cursor_id;
    end loop;
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

revoke all on function private.member_network_guard() from public;

drop trigger if exists member_network_guard_trigger on private.member_network;
create trigger member_network_guard_trigger
before insert or update of sponsor_id on private.member_network
for each row execute function private.member_network_guard();

-- Journaliser chaque création et chaque correction de relation.
create or replace function private.member_network_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid;
  reason_text text;
begin
  if tg_op = 'INSERT' then
    insert into private.network_sponsorship_history
      (member_id, previous_sponsor_id, new_sponsor_id, action, changed_by, reason)
    values (new.user_id, null, new.sponsor_id, 'created', null, null);
    return new;
  end if;

  if old.sponsor_id is distinct from new.sponsor_id then
    begin
      actor := nullif(current_setting('humanet.network_actor', true), '')::uuid;
    exception when others then
      actor := null;
    end;
    reason_text := nullif(btrim(coalesce(current_setting('humanet.network_reason', true), '')), '');
    if reason_text is not null then
      reason_text := left(reason_text, 500);
    end if;
    insert into private.network_sponsorship_history
      (member_id, previous_sponsor_id, new_sponsor_id, action, changed_by, reason)
    values (new.user_id, old.sponsor_id, new.sponsor_id, 'corrected', actor, reason_text);
  end if;
  return new;
end;
$$;

revoke all on function private.member_network_history() from public;

drop trigger if exists member_network_history_trigger on private.member_network;
create trigger member_network_history_trigger
after insert or update of sponsor_id on private.member_network
for each row execute function private.member_network_history();

-- Enregistrer l'historique initial des relations déjà présentes.
insert into private.network_sponsorship_history
  (member_id, previous_sponsor_id, new_sponsor_id, action, created_at)
select mn.user_id, null, mn.sponsor_id, 'created', mn.joined_at
from private.member_network as mn
where not exists (
  select 1 from private.network_sponsorship_history as h where h.member_id = mn.user_id
);

-- Le parrain d'inscription doit être un compte confirmé et non suspendu.
create or replace function private.create_member_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  settings private.portal_settings%rowtype;
  metadata jsonb;
  field_name text;
  sponsor_code text;
  sponsor_id uuid;
begin
  if new.raw_user_meta_data ->> 'registrationPayload' is null
    and new.raw_user_meta_data ->> 'registrationSignature' is null then
    return new;
  end if;

  select * into settings from private.portal_settings where singleton;
  if settings.is_open is distinct from true or new.email is null
    or new.email_confirmed_at is not null then
    raise exception 'Member registration is not available';
  end if;

  metadata := private.consume_portal_proof(
    new.raw_user_meta_data ->> 'registrationPayload',
    new.raw_user_meta_data ->> 'registrationSignature',
    'signup', lower(new.email), new.id
  );
  foreach field_name in array array[
    'firstName', 'lastName', 'birthDate', 'country', 'city', 'phone',
    'termsVersion', 'privacyVersion'
  ] loop
    if jsonb_typeof(metadata -> field_name) is distinct from 'string' then
      raise exception 'Incomplete member registration';
    end if;
  end loop;

  if metadata -> 'acceptedTerms' is distinct from 'true'::jsonb
    or metadata ->> 'termsVersion' is distinct from settings.terms_version
    or metadata ->> 'privacyVersion' is distinct from settings.privacy_version
    or (metadata ->> 'birthDate') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'Invalid member registration or consent';
  end if;

  sponsor_code := nullif(btrim(coalesce(metadata ->> 'sponsorCode', '')), '');
  if sponsor_code is not null then
    sponsor_code := upper(sponsor_code);
    if sponsor_code !~ '^HUM-[A-F0-9]{32}$' then
      raise exception 'Invalid sponsor code';
    end if;
    select p.user_id into sponsor_id
    from public.member_profiles as p
    join auth.users as u on u.id = p.user_id
    where p.humanet_id = sponsor_code
      and u.email_confirmed_at is not null
      and p.suspended_at is null;
    if sponsor_id is null or sponsor_id = new.id then
      raise exception 'Invalid sponsor code';
    end if;
  end if;

  insert into public.member_profiles (
    user_id, first_name, last_name, birth_date, country, city, phone,
    terms_version, privacy_version
  ) values (
    new.id, btrim(metadata ->> 'firstName'), btrim(metadata ->> 'lastName'),
    (metadata ->> 'birthDate')::date, btrim(metadata ->> 'country'),
    btrim(metadata ->> 'city'), btrim(metadata ->> 'phone'),
    settings.terms_version, settings.privacy_version
  );
  insert into private.member_consents (user_id, terms_version, privacy_version)
  values (new.id, settings.terms_version, settings.privacy_version);
  insert into private.member_network (user_id, sponsor_id)
  values (new.id, sponsor_id);
  return new;
end;
$$;

revoke all on function private.create_member_profile() from public;

-- Permission spécifique pour corriger une relation de parrainage.
create or replace function private.admin_permissions_for(role_name text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case role_name
    when 'super_admin' then array[
      'dashboard.view', 'members.view', 'members.manage', 'applications.view', 'applications.manage',
      'pdhf.view', 'pdhf.manage', 'network.view', 'network.manage', 'ecosystem.view', 'ecosystem.manage',
      'formations.view', 'formations.manage', 'projects.view', 'projects.manage',
      'finance.view', 'finance.manage', 'ai.view', 'reports.view', 'reports.export',
      'security.view', 'security.manage', 'admins.view', 'admins.manage',
      'settings.view', 'audit.view'
    ]
    when 'admin_general' then array[
      'dashboard.view', 'members.view', 'members.manage', 'applications.view', 'applications.manage',
      'pdhf.view', 'pdhf.manage', 'network.view', 'network.manage', 'ecosystem.view', 'ecosystem.manage',
      'formations.view', 'formations.manage', 'projects.view', 'projects.manage',
      'finance.view', 'ai.view', 'reports.view', 'reports.export',
      'security.view', 'admins.view', 'settings.view', 'audit.view'
    ]
    when 'admin_pdhf' then array[
      'dashboard.view', 'members.view', 'applications.view', 'applications.manage',
      'pdhf.view', 'pdhf.manage', 'network.view', 'ecosystem.view', 'reports.view', 'reports.export'
    ]
    when 'admin_finance' then array[
      'dashboard.view', 'finance.view', 'finance.manage', 'reports.view', 'reports.export', 'audit.view'
    ]
    when 'manager_members' then array[
      'dashboard.view', 'members.view', 'members.manage', 'applications.view', 'pdhf.view',
      'network.view', 'ecosystem.view', 'reports.view'
    ]
    when 'manager_formations' then array[
      'dashboard.view', 'members.view', 'pdhf.view', 'ecosystem.view',
      'formations.view', 'formations.manage', 'reports.view'
    ]
    when 'manager_projects' then array[
      'dashboard.view', 'members.view', 'pdhf.view', 'ecosystem.view',
      'projects.view', 'projects.manage', 'reports.view'
    ]
    when 'manager_portal' then array[
      'dashboard.view', 'members.view', 'ecosystem.view', 'ecosystem.manage',
      'formations.view', 'formations.manage', 'projects.view', 'reports.view'
    ]
    when 'support' then array[
      'dashboard.view', 'members.view', 'applications.view', 'pdhf.view', 'reports.view'
    ]
    else array[]::text[]
  end;
$$;

revoke all on function private.admin_permissions_for(text) from public;

-- Lecture de la généalogie personnelle.
-- Seules les données réseau explicitement utiles sont exposées :
-- nom, matricule, niveau, relation, date d'inscription, statut du compte.
-- Aucun téléphone, e-mail d'un tiers, document ou information financière.
create or replace function public.portal_genealogy_snapshot(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  my_profile public.member_profiles%rowtype;
  my_email text;
  ancestor_count int := 0;
  ancestors_json jsonb := '[]'::jsonb;
  downline_json jsonb := '[]'::jsonb;
  sponsor_json jsonb;
  direct_count int := 0;
  indirect_count int := 0;
  total_downline int := 0;
begin
  if member_id is null or not public.portal_user_can_apply() then
    raise exception 'Network access is not authorized' using errcode = '42501';
  end if;
  perform private.consume_portal_proof(
    proof_payload, proof_signature, 'genealogy-read', member_id::text, member_id
  );
  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';

  select * into my_profile from public.member_profiles where user_id = member_id;
  if not found then
    raise exception 'Network access is not authorized' using errcode = '42501';
  end if;
  select u.email into my_email from auth.users as u where u.id = member_id;

  with recursive chain as (
    select mn.sponsor_id as ancestor_id, 1 as distance, array[member_id, mn.sponsor_id] as path
    from private.member_network as mn
    where mn.user_id = member_id and mn.sponsor_id is not null and mn.status = 'active'
    union all
    select mn.sponsor_id, c.distance + 1, c.path || mn.sponsor_id
    from chain as c
    join private.member_network as mn
      on mn.user_id = c.ancestor_id and mn.status = 'active'
    where mn.sponsor_id is not null
      and not (mn.sponsor_id = any(c.path))
  )
  select count(*)::int into ancestor_count from chain;

  with recursive chain as (
    select mn.sponsor_id as ancestor_id, 1 as distance, array[member_id, mn.sponsor_id] as path
    from private.member_network as mn
    where mn.user_id = member_id and mn.sponsor_id is not null and mn.status = 'active'
    union all
    select mn.sponsor_id, c.distance + 1, c.path || mn.sponsor_id
    from chain as c
    join private.member_network as mn
      on mn.user_id = c.ancestor_id and mn.status = 'active'
    where mn.sponsor_id is not null
      and not (mn.sponsor_id = any(c.path))
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'userId', p.user_id,
    'humanetId', p.humanet_id,
    'firstName', p.first_name,
    'lastName', p.last_name,
    'photoUrl', null,
    'joinedAt', p.created_at,
    'accountStatus', case when p.suspended_at is not null then 'suspended' else 'active' end,
    'positionLevel', ancestor_count - c.distance + 1,
    'isRoot', (ancestor_count - c.distance + 1) = 1,
    'relation', case
      when c.distance = 1 then 'Parrain direct'
      when ancestor_count - c.distance + 1 = 1 then 'Racine de la branche'
      when c.distance = 2 then 'Parrain intermédiaire'
      else 'Parrain supérieur'
    end
  ) order by c.distance desc), '[]'::jsonb) into ancestors_json
  from chain as c
  join public.member_profiles as p on p.user_id = c.ancestor_id;

  if jsonb_array_length(ancestors_json) > 0 then
    sponsor_json := ancestors_json -> (jsonb_array_length(ancestors_json) - 1);
  else
    sponsor_json := null;
  end if;

  with recursive downline as (
    select mn.user_id, mn.sponsor_id, 1 as depth, array[member_id, mn.user_id] as path
    from private.member_network as mn
    where mn.sponsor_id = member_id and mn.status = 'active'
    union all
    select mn.user_id, mn.sponsor_id, d.depth + 1, d.path || mn.user_id
    from downline as d
    join private.member_network as mn
      on mn.sponsor_id = d.user_id and mn.status = 'active'
    where not (mn.user_id = any(d.path))
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'userId', p.user_id,
    'sponsorUserId', d.sponsor_id,
    'humanetId', p.humanet_id,
    'firstName', p.first_name,
    'lastName', p.last_name,
    'photoUrl', null,
    'joinedAt', p.created_at,
    'accountStatus', case when p.suspended_at is not null then 'suspended' else 'active' end,
    'depth', d.depth,
    'positionLevel', ancestor_count + 1 + d.depth
  ) order by d.depth, p.created_at, p.humanet_id), '[]'::jsonb) into downline_json
  from downline as d
  join public.member_profiles as p on p.user_id = d.user_id;

  select
    count(*) filter (where (e ->> 'depth')::int = 1)::int,
    count(*) filter (where (e ->> 'depth')::int > 1)::int
  into direct_count, indirect_count
  from jsonb_array_elements(downline_json) as e;
  total_downline := direct_count + indirect_count;

  return jsonb_build_object(
    'generatedAt', now(),
    'profile', jsonb_build_object(
      'userId', my_profile.user_id,
      'humanetId', my_profile.humanet_id,
      'firstName', my_profile.first_name,
      'lastName', my_profile.last_name,
      'email', my_email,
      'joinedAt', my_profile.created_at,
      'accountStatus', case when my_profile.suspended_at is not null then 'suspended' else 'active' end,
      'positionLevel', ancestor_count + 1,
      'isRoot', ancestor_count = 0
    ),
    'sponsor', sponsor_json,
    'ancestors', ancestors_json,
    'downline', downline_json,
    'directCount', direct_count,
    'indirectCount', indirect_count,
    'totalDownline', total_downline
  );
end;
$$;

revoke all on function public.portal_genealogy_snapshot(text, text) from public, anon;
grant execute on function public.portal_genealogy_snapshot(text, text) to authenticated;

-- Administration : lecture complète du réseau (membres, relations, historique).
create or replace function public.portal_admin_network_snapshot(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  session_hash text;
  admin_perms text[];
  can_manage boolean := false;
  members_json jsonb := '[]'::jsonb;
  history_json jsonb := '[]'::jsonb;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(
    proof_payload, proof_signature, 'admin-network-snapshot', member_id::text, member_id
  );
  session_hash := payload ->> 'sessionHash';
  select r.permissions into admin_perms
  from private.admin_require_session(member_id, session_hash, 'network.view') as r;
  can_manage := 'network.manage' = any(admin_perms);
  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';

  select coalesce(jsonb_agg(jsonb_build_object(
    'userId', p.user_id,
    'humanetId', p.humanet_id,
    'firstName', p.first_name,
    'lastName', p.last_name,
    'joinedAt', p.created_at,
    'networkJoinedAt', coalesce(mn.joined_at, p.created_at),
    'verifiedAt', mn.verified_at,
    'accountStatus', case when p.suspended_at is not null then 'suspended' else 'active' end,
    'relationStatus', coalesce(mn.status, 'active'),
    'sponsorUserId', mn.sponsor_id
  ) order by p.created_at, p.humanet_id), '[]'::jsonb) into members_json
  from public.member_profiles as p
  left join private.member_network as mn on mn.user_id = p.user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', h.id,
    'memberId', h.member_id,
    'memberName', mp.first_name || ' ' || mp.last_name,
    'memberHumanetId', mp.humanet_id,
    'previousSponsorId', h.previous_sponsor_id,
    'previousSponsorName', case when prev.user_id is not null then prev.first_name || ' ' || prev.last_name else null end,
    'newSponsorId', h.new_sponsor_id,
    'newSponsorName', case when nxt.user_id is not null then nxt.first_name || ' ' || nxt.last_name else null end,
    'action', h.action,
    'changedById', h.changed_by,
    'changedByName', case when actor.user_id is not null then actor.first_name || ' ' || actor.last_name else null end,
    'reason', h.reason,
    'createdAt', h.created_at
  ) order by h.created_at desc, h.id desc), '[]'::jsonb) into history_json
  from (
    select * from private.network_sponsorship_history
    order by created_at desc, id desc
    limit 200
  ) as h
  join public.member_profiles as mp on mp.user_id = h.member_id
  left join public.member_profiles as prev on prev.user_id = h.previous_sponsor_id
  left join public.member_profiles as nxt on nxt.user_id = h.new_sponsor_id
  left join public.member_profiles as actor on actor.user_id = h.changed_by;

  return jsonb_build_object(
    'generatedAt', now(),
    'canManage', can_manage,
    'members', members_json,
    'history', history_json
  );
end;
$$;

revoke all on function public.portal_admin_network_snapshot(text, text) from public;
grant execute on function public.portal_admin_network_snapshot(text, text) to authenticated;

-- Administration : correction d'une relation, uniquement avec network.manage,
-- avec motif obligatoire et journal d'audit.
create or replace function public.portal_admin_network_correct(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  command text;
  session_hash text;
  target_id uuid;
  new_sponsor_id uuid;
  previous_sponsor_id uuid;
  relation_exists boolean := false;
  sponsor_suspended timestamptz;
  reason_text text;
  cursor_id uuid;
  steps int := 0;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  if proof_payload is null or octet_length(proof_payload) > 8192 then
    raise exception 'Admin action is not authorized' using errcode = '42501';
  end if;
  payload := proof_payload::jsonb;
  command := payload ->> 'operation';
  if command is distinct from 'admin-network-sponsor-correct' then
    raise exception 'Admin action is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, command, member_id::text, member_id);
  session_hash := payload ->> 'sessionHash';
  perform private.admin_require_session(member_id, session_hash, 'network.manage');

  if payload ->> 'memberId' is null or payload ->> 'memberId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Membre invalide.' using errcode = '22023';
  end if;
  target_id := (payload ->> 'memberId')::uuid;
  if payload -> 'sponsorId' is null or jsonb_typeof(payload -> 'sponsorId') = 'null' then
    new_sponsor_id := null;
  else
    if (payload ->> 'sponsorId') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Parrain invalide.' using errcode = '22023';
    end if;
    new_sponsor_id := (payload ->> 'sponsorId')::uuid;
  end if;
  reason_text := left(btrim(coalesce(payload ->> 'reason', '')), 500);
  if length(reason_text) < 3 then
    raise exception 'Indiquez un motif de correction (3 caractères minimum).' using errcode = '22023';
  end if;

  if not exists (select 1 from public.member_profiles where user_id = target_id) then
    raise exception 'Membre introuvable.' using errcode = '22023';
  end if;
  if target_id = new_sponsor_id then
    raise exception 'Un membre ne peut pas être son propre parrain.' using errcode = '22023';
  end if;

  if new_sponsor_id is not null then
    select suspended_at into sponsor_suspended
    from public.member_profiles where user_id = new_sponsor_id;
    if not found then
      raise exception 'Le parrain sélectionné est introuvable.' using errcode = '22023';
    end if;
    if sponsor_suspended is not null then
      raise exception 'Le parrain sélectionné est suspendu.' using errcode = '22023';
    end if;
    cursor_id := new_sponsor_id;
    while cursor_id is not null loop
      if cursor_id = target_id then
        raise exception 'Cette correction créerait une relation circulaire.' using errcode = '22023';
      end if;
      steps := steps + 1;
      if steps > 10000 then
        raise exception 'Profondeur du réseau invalide.' using errcode = '22023';
      end if;
      select mn.sponsor_id into cursor_id
      from private.member_network as mn
      where mn.user_id = cursor_id;
    end loop;
  end if;

  select mn.sponsor_id into previous_sponsor_id
  from private.member_network as mn
  where mn.user_id = target_id
  for update;
  relation_exists := found;

  if relation_exists and previous_sponsor_id is not distinct from new_sponsor_id then
    raise exception 'Le parrain sélectionné est déjà le parrain actuel.' using errcode = '22023';
  end if;

  perform set_config('humanet.network_actor', member_id::text, true);
  perform set_config('humanet.network_reason', reason_text, true);

  if relation_exists then
    update private.member_network
    set sponsor_id = new_sponsor_id,
        status = 'active',
        verified_at = now(),
        updated_at = now()
    where user_id = target_id;
  else
    insert into private.member_network (user_id, sponsor_id)
    values (target_id, new_sponsor_id);
  end if;

  perform private.admin_log(
    member_id,
    'admin-network-sponsor-correct',
    'network',
    target_id::text,
    'success',
    jsonb_build_object(
      'operation', 'admin-network-sponsor-correct',
      'previousSponsorId', previous_sponsor_id,
      'newSponsorId', new_sponsor_id,
      'reason', reason_text
    )
  );
  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';

  return jsonb_build_object('message', 'La relation de parrainage a été corrigée et journalisée.');
end;
$$;

revoke all on function public.portal_admin_network_correct(text, text) from public;
grant execute on function public.portal_admin_network_correct(text, text) to authenticated;
