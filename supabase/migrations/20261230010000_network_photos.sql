-- Photos de profil visibles dans le réseau, la pyramide, la généalogie et l’administration.
-- Ajout aussi de l’enregistrement d’une photo de profil par un administrateur autorisé (members.manage).

create or replace function private.network_snapshot(member_id uuid)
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
    'photoKey', p.photo_key,
    'sponsor', (
      select jsonb_build_object(
        'humanetId', sp.humanet_id,
        'firstName', sp.first_name,
        'lastName', sp.last_name,
        'photoKey', sp.photo_key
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
            'lastName', mp.last_name,
            'photoKey', mp.photo_key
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
    'photoKey', p.photo_key,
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
    'photoKey', p.photo_key,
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
      'photoKey', my_profile.photo_key,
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
    'photoKey', p.photo_key,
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

create or replace function public.portal_admin_profile_photo_set(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  admin_id uuid := auth.uid();
  payload jsonb;
  session_hash text;
  v_member uuid;
  v_key text;
  v_mime text;
  v_name text;
  previous_key text;
begin
  if admin_id is null or not public.portal_user_is_verified() then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  if proof_payload is null or octet_length(proof_payload) > 8192 then
    raise exception 'Admin action is not authorized' using errcode = '42501';
  end if;
  payload := proof_payload::jsonb;
  if payload ->> 'operation' is distinct from 'admin-profile-photo-set' then
    raise exception 'Admin action is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, 'admin-profile-photo-set', admin_id::text, admin_id);
  session_hash := payload ->> 'sessionHash';
  perform 1 from private.admin_require_session(admin_id, session_hash, 'members.manage') as r;
  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';

  v_member := (payload ->> 'userId')::uuid;
  v_key := payload ->> 'storageKey';
  v_mime := payload ->> 'mime';
  v_name := btrim(coalesce(payload ->> 'originalName', ''));

  if v_key is null or v_key !~ '^[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$' then
    raise exception 'La photo de profil est invalide.' using errcode = '22023';
  end if;
  if v_mime is null or v_mime not in ('image/jpeg', 'image/png', 'image/webp') then
    raise exception 'Format de photo non autorisé. Utilisez une image JPEG, PNG ou WebP.' using errcode = '22023';
  end if;
  if (v_key like '%.png' and v_mime <> 'image/png')
    or (v_key like '%.webp' and v_mime <> 'image/webp')
    or ((v_key like '%.jpg' or v_key like '%.jpeg') and v_mime <> 'image/jpeg') then
    raise exception 'La photo de profil est invalide.' using errcode = '22023';
  end if;
  if length(v_name) not between 1 and 255 or v_name ~ '[[:cntrl:]]' then
    raise exception 'Le nom du fichier est invalide.' using errcode = '22023';
  end if;

  select photo_key into previous_key
  from public.member_profiles where user_id = v_member for update;
  if not found then
    raise exception 'Membre introuvable.' using errcode = '22023';
  end if;

  update public.member_profiles set photo_key = v_key where user_id = v_member;

  insert into private.member_profile_history (user_id, actor_id, changed_fields, previous_values, new_values)
  values (
    v_member, admin_id, array['photo'],
    jsonb_build_object('photoKey', previous_key),
    jsonb_build_object('photoKey', v_key)
  );
  perform private.admin_log(admin_id, 'member-profile-photo', 'member', v_member::text, 'success',
    jsonb_build_object('replaced', previous_key is not null));

  return jsonb_build_object('message', 'Photo de profil enregistrée.', 'updatedAt', now());
end;
$$;

revoke all on function public.portal_admin_profile_photo_set(text, text) from public;
grant execute on function public.portal_admin_profile_photo_set(text, text) to authenticated;
