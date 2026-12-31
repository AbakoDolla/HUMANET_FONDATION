-- Modification du profil membre : RPC signée, champs limités, journal d'audit privé.
-- L'adresse e-mail, le matricule HUMANET, le grade et les accès ne sont pas modifiables ici.

create table if not exists private.member_profile_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.member_profiles (user_id) on delete cascade,
  actor_id uuid not null,
  changed_fields text[] not null default '{}',
  previous_values jsonb not null default '{}'::jsonb,
  new_values jsonb not null default '{}'::jsonb,
  changed_at timestamptz not null default now()
);

revoke all on private.member_profile_history from public, anon, authenticated;

create or replace function public.portal_profile_update(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  v_first_name text;
  v_last_name text;
  v_birth_date date;
  v_country text;
  v_city text;
  v_phone text;
  previous public.member_profiles%rowtype;
  changed_fields text[] := '{}';
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Member access is not authorized' using errcode = '42501';
  end if;

  payload := private.consume_portal_proof(
    proof_payload, proof_signature, 'member-profile-update', member_id::text, member_id
  );

  v_first_name := btrim(coalesce(payload ->> 'firstName', ''));
  v_last_name := btrim(coalesce(payload ->> 'lastName', ''));
  v_country := btrim(coalesce(payload ->> 'country', ''));
  v_city := btrim(coalesce(payload ->> 'city', ''));
  v_phone := btrim(coalesce(payload ->> 'phone', ''));

  if length(v_first_name) not between 1 and 80 or v_first_name ~ '[[:cntrl:]]' then
    raise exception 'Le prénom est invalide.' using errcode = '22023';
  end if;
  if length(v_last_name) not between 1 and 80 or v_last_name ~ '[[:cntrl:]]' then
    raise exception 'Le nom est invalide.' using errcode = '22023';
  end if;
  if length(v_country) not between 2 and 100 or v_country ~ '[[:cntrl:]]' then
    raise exception 'Le pays est invalide.' using errcode = '22023';
  end if;
  if length(v_city) not between 1 and 100 or v_city ~ '[[:cntrl:]]' then
    raise exception 'La ville est invalide.' using errcode = '22023';
  end if;
  if length(v_phone) > 25 or v_phone !~ '^\+?[0-9 ()-]+$'
    or length(regexp_replace(v_phone, '[^0-9]', '', 'g')) not between 7 and 15 then
    raise exception 'Le numéro de téléphone est invalide.' using errcode = '22023';
  end if;

  begin
    v_birth_date := (payload ->> 'birthDate')::date;
  exception when others then
    raise exception 'La date de naissance est invalide.' using errcode = '22023';
  end;
  if v_birth_date < date '1900-01-01' or v_birth_date > current_date then
    raise exception 'La date de naissance est invalide.' using errcode = '22023';
  end if;

  select * into previous from public.member_profiles where user_id = member_id for update;
  if previous.user_id is null then
    raise exception 'Member profile not found' using errcode = 'P0002';
  end if;

  if previous.first_name is distinct from v_first_name then changed_fields := array_append(changed_fields, 'firstName'); end if;
  if previous.last_name is distinct from v_last_name then changed_fields := array_append(changed_fields, 'lastName'); end if;
  if previous.birth_date is distinct from v_birth_date then changed_fields := array_append(changed_fields, 'birthDate'); end if;
  if previous.country is distinct from v_country then changed_fields := array_append(changed_fields, 'country'); end if;
  if previous.city is distinct from v_city then changed_fields := array_append(changed_fields, 'city'); end if;
  if previous.phone is distinct from v_phone then changed_fields := array_append(changed_fields, 'phone'); end if;

  update public.member_profiles
  set first_name = v_first_name,
      last_name = v_last_name,
      birth_date = v_birth_date,
      country = v_country,
      city = v_city,
      phone = v_phone
  where user_id = member_id;

  if array_length(changed_fields, 1) is not null then
    insert into private.member_profile_history (user_id, actor_id, changed_fields, previous_values, new_values)
    values (
      member_id,
      member_id,
      changed_fields,
      jsonb_build_object(
        'firstName', previous.first_name, 'lastName', previous.last_name, 'birthDate', previous.birth_date,
        'country', previous.country, 'city', previous.city, 'phone', previous.phone
      ),
      jsonb_build_object(
        'firstName', v_first_name, 'lastName', v_last_name, 'birthDate', v_birth_date,
        'country', v_country, 'city', v_city, 'phone', v_phone
      )
    );
  end if;

  return jsonb_build_object('updatedAt', now(), 'changedFields', to_jsonb(changed_fields));
end;
$$;

revoke all on function public.portal_profile_update(text, text) from public;
grant execute on function public.portal_profile_update(text, text) to authenticated;
