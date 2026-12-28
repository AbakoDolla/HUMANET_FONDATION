-- Permettre la création d'utilisateurs hors du parcours d'inscription du site
-- (tableau de bord Supabase, administration) sans bloquer la création du compte.
-- Seule une inscription signée par le serveur crée un profil membre.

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
