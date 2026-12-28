-- Réseau de parrainage (MLM), grades et badges.
-- Aucune commission ni paiement n'est calculé : le réseau est informatif.

create table private.member_network (
  user_id uuid primary key references public.member_profiles (user_id) on delete cascade,
  sponsor_id uuid references public.member_profiles (user_id) on delete set null,
  joined_at timestamptz not null default now(),
  check (sponsor_id is null or sponsor_id <> user_id)
);

create index member_network_sponsor_idx on private.member_network (sponsor_id);

alter table private.member_network enable row level security;
revoke all on private.member_network from public, anon, authenticated;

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
    where p.humanet_id = sponsor_code and u.email_confirmed_at is not null;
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

create function private.network_snapshot(member_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with recursive downline as (
    select n.user_id, n.sponsor_id, 1 as generation, array[member_id, n.user_id] as path
    from private.member_network as n
    where n.sponsor_id = member_id
    union all
    select n.user_id, n.sponsor_id, d.generation + 1, d.path || n.user_id
    from private.member_network as n
    join downline as d on n.sponsor_id = d.user_id
    where d.generation < 9 and not (n.user_id = any(d.path))
  )
  select jsonb_build_object(
    'referralCode', p.humanet_id,
    'sponsor', (
      select jsonb_build_object(
        'humanetId', sp.humanet_id,
        'firstName', sp.first_name,
        'lastName', sp.last_name
      )
      from private.member_network as me
      join public.member_profiles as sp on sp.user_id = me.sponsor_id
      where me.user_id = member_id
    ),
    'generations', (
      select jsonb_agg(jsonb_build_object(
        'generation', g.n,
        'count', coalesce(c.total, 0),
        'members', coalesce(c.members, '[]'::jsonb)
      ) order by g.n)
      from generate_series(1, 9) as g(n)
      left join lateral (
        select count(*)::int as total,
          jsonb_agg(jsonb_build_object(
            'humanetId', mp.humanet_id,
            'firstName', mp.first_name,
            'lastName', mp.last_name
          ) order by d.generation, mp.humanet_id) as members
        from downline as d
        join public.member_profiles as mp on mp.user_id = d.user_id
        where d.generation = g.n
      ) as c on true
    ),
    'total', (select count(*)::int from downline)
  )
  from public.member_profiles as p
  where p.user_id = member_id;
$$;

revoke all on function private.network_snapshot(uuid) from public, anon, authenticated;

create function private.member_grade_and_badges(member_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  has_application boolean;
  application_status text;
  stage_count integer;
  project_count integer;
  downline_count integer;
  direct_count integer;
  has_save boolean;
  has_scidi boolean;
  has_copro boolean;
  badges text[] := array['bienvenue'];
  grade text;
begin
  select exists (
    select 1 from public.pdhf_applications where user_id = member_id
  ), (
    select status from public.pdhf_applications where user_id = member_id
  ) into has_application, application_status;

  select count(*)::integer into stage_count
  from private.workspace_stages where user_id = member_id;

  select count(*)::integer into project_count
  from private.workspace_projects where owner_id = member_id;

  has_save := exists (select 1 from private.workspace_access where user_id = member_id and portal = 'save');
  has_scidi := exists (select 1 from private.workspace_access where user_id = member_id and portal = 'sci-di');
  has_copro := exists (select 1 from private.workspace_access where user_id = member_id and portal = 'copro-ai');

  with recursive downline as (
    select n.user_id, 1 as generation, array[member_id, n.user_id] as path
    from private.member_network as n
    where n.sponsor_id = member_id
    union all
    select n.user_id, d.generation + 1, d.path || n.user_id
    from private.member_network as n
    join downline as d on n.sponsor_id = d.user_id
    where d.generation < 9 and not (n.user_id = any(d.path))
  )
  select count(*)::integer, count(*) filter (where generation = 1)::integer
  into downline_count, direct_count
  from downline;

  if has_application then badges := array_append(badges, 'candidature'); end if;
  if application_status = 'acceptee' then badges := array_append(badges, 'admis'); end if;
  if direct_count >= 1 then badges := array_append(badges, 'parrain'); end if;
  if downline_count >= 3 then badges := array_append(badges, 'batisseur'); end if;
  if has_save then badges := array_append(badges, 'formateur'); end if;
  if has_scidi then badges := array_append(badges, 'scientifique'); end if;
  if has_copro then badges := array_append(badges, 'entrepreneur'); end if;
  if project_count >= 1 then badges := array_append(badges, 'projet'); end if;
  if stage_count >= 1 then badges := array_append(badges, 'parcours'); end if;
  if stage_count >= 4 then badges := array_append(badges, 'mentor'); end if;
  if stage_count >= 8 then badges := array_append(badges, 'expert'); end if;

  if application_status = 'acceptee' then
    grade := case
      when stage_count >= 8 then 'ambassadeur'
      when stage_count >= 3 then 'membre'
      else 'participant'
    end;
  else
    grade := 'candidat';
  end if;

  return jsonb_build_object(
    'grade', grade,
    'badges', to_jsonb(badges)
  );
end;
$$;

revoke all on function private.member_grade_and_badges(uuid) from public, anon, authenticated;

create function public.portal_network_snapshot(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
begin
  if member_id is null or not public.portal_user_can_apply() then
    raise exception 'Network access is not authorized' using errcode = '42501';
  end if;
  perform private.consume_portal_proof(
    proof_payload, proof_signature, 'network-read', member_id::text, member_id
  );
  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';
  return private.network_snapshot(member_id) || private.member_grade_and_badges(member_id);
end;
$$;

revoke all on function public.portal_network_snapshot(text, text) from public, anon;
grant execute on function public.portal_network_snapshot(text, text) to authenticated;
