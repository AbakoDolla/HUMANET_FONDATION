create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

do $$
begin
  if not exists (
    select 1 from pg_extension as e
    join pg_namespace as n on n.oid = e.extnamespace
    where e.extname = 'pgcrypto' and n.nspname = 'extensions'
  ) then
    raise exception 'pgcrypto must be installed in the extensions schema';
  end if;
end;
$$;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.portal_settings (
  singleton boolean primary key default true check (singleton),
  is_open boolean not null default false,
  terms_url text,
  privacy_url text,
  terms_version text,
  privacy_version text,
  signing_secret bytea,
  check (
    not is_open or (
      terms_url is not null and terms_url ~ '^https://[^[:space:]]+$'
      and privacy_url is not null and privacy_url ~ '^https://[^[:space:]]+$'
      and length(btrim(terms_version)) between 1 and 80
      and length(btrim(privacy_version)) between 1 and 80
      and terms_version is not null and privacy_version is not null
      and signing_secret is not null and octet_length(signing_secret) = 32
    )
  )
);

insert into private.portal_settings (singleton) values (true);

create table public.member_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  humanet_id text not null unique default ('HUM-' || upper(replace(gen_random_uuid()::text, '-', ''))),
  first_name text not null check (first_name = btrim(first_name) and length(first_name) between 1 and 80 and first_name !~ '[[:cntrl:]]'),
  last_name text not null check (last_name = btrim(last_name) and length(last_name) between 1 and 80 and last_name !~ '[[:cntrl:]]'),
  birth_date date not null check (birth_date >= date '1900-01-01' and birth_date <= current_date),
  country text not null check (country = btrim(country) and length(country) between 2 and 100 and country !~ '[[:cntrl:]]'),
  city text not null check (city = btrim(city) and length(city) between 1 and 100 and city !~ '[[:cntrl:]]'),
  phone text not null check (
    phone = btrim(phone) and length(phone) <= 25
    and phone ~ '^\+?[0-9 ()-]+$'
    and length(regexp_replace(phone, '[^0-9]', '', 'g')) between 7 and 15
  ),
  terms_version text not null,
  privacy_version text not null,
  consented_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.pdhf_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.member_profiles (user_id) on delete cascade,
  status text not null default 'soumise' check (status in ('soumise', 'en_cours', 'acceptee', 'refusee')),
  submitted_at timestamptz not null default now()
);

create table private.member_consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.member_profiles (user_id) on delete cascade,
  terms_version text not null,
  privacy_version text not null,
  accepted_at timestamptz not null default now()
);

create table private.portal_proof_uses (
  signature text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  used_at timestamptz not null default now()
);

create table private.application_status_history (
  id bigint generated always as identity primary key,
  application_id uuid not null references public.pdhf_applications (id) on delete cascade,
  user_id uuid not null,
  previous_status text,
  new_status text not null,
  changed_by uuid,
  database_role text not null,
  changed_at timestamptz not null default now()
);

alter table public.member_profiles enable row level security;
alter table public.pdhf_applications enable row level security;
revoke all on public.member_profiles, public.pdhf_applications from public, anon, authenticated;

create function public.portal_configuration(server_proof text)
returns table (
  is_open boolean,
  server_key_valid boolean,
  terms_url text,
  privacy_url text,
  terms_version text,
  privacy_version text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.is_open,
    coalesce(
      server_proof = encode(extensions.hmac(
        convert_to('humanet-portal-configuration-v1', 'UTF8'), s.signing_secret, 'sha256'
      ), 'hex'),
      false
    ),
    s.terms_url, s.privacy_url, s.terms_version, s.privacy_version
  from private.portal_settings as s
  where s.singleton;
$$;

revoke all on function public.portal_configuration(text) from public;
grant execute on function public.portal_configuration(text) to anon, authenticated;

create function private.consume_portal_proof(
  proof_payload text, proof_signature text, expected_operation text,
  expected_identity text, proof_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  settings private.portal_settings%rowtype;
  payload jsonb;
  expected bytea;
  provided bytea;
  difference integer := 0;
  index integer;
  issued_at bigint;
begin
  select * into settings from private.portal_settings where singleton;
  if settings.is_open is distinct from true or octet_length(settings.signing_secret) is distinct from 32
    or proof_payload is null or octet_length(proof_payload) > 8192
    or proof_signature is null or proof_signature !~ '^[0-9a-f]{64}$'
    or expected_identity is null or proof_user_id is null then
    raise exception 'Portal request is not authorized';
  end if;

  expected := extensions.hmac(convert_to(proof_payload, 'UTF8'), settings.signing_secret, 'sha256');
  provided := decode(proof_signature, 'hex');
  for index in 0..31 loop
    difference := difference | (get_byte(expected, index) # get_byte(provided, index));
  end loop;
  if difference <> 0 then
    raise exception 'Portal request is not authorized';
  end if;

  payload := proof_payload::jsonb;
  if jsonb_typeof(payload) is distinct from 'object'
    or payload ->> 'operation' is distinct from expected_operation
    or payload ->> 'identity' is distinct from expected_identity
    or jsonb_typeof(payload -> 'issuedAt') is distinct from 'number'
    or jsonb_typeof(payload -> 'nonce') is distinct from 'string'
    or (payload ->> 'issuedAt') !~ '^[0-9]{10}$'
    or (payload ->> 'nonce') !~ '^[0-9a-f]{32}$' then
    raise exception 'Portal request is not authorized';
  end if;
  issued_at := (payload ->> 'issuedAt')::bigint;
  if issued_at < extract(epoch from now())::bigint - 300
    or issued_at > extract(epoch from now())::bigint + 60 then
    raise exception 'Portal request has expired';
  end if;

  insert into private.portal_proof_uses (signature, user_id)
  values (proof_signature, proof_user_id);
  return payload;
end;
$$;

revoke all on function private.consume_portal_proof(text, text, text, text, uuid) from public;

create function public.portal_user_is_verified()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users as u
    where u.id = auth.uid() and u.email_confirmed_at is not null
  );
$$;

revoke all on function public.portal_user_is_verified() from public;
grant execute on function public.portal_user_is_verified() to authenticated;

create function public.portal_user_can_apply()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.member_profiles as p
    cross join private.portal_settings as s
    where p.user_id = auth.uid()
      and s.singleton and s.is_open
      and p.terms_version = s.terms_version
      and p.privacy_version = s.privacy_version
      and public.portal_user_is_verified()
  );
$$;

revoke all on function public.portal_user_can_apply() from public;
grant execute on function public.portal_user_can_apply() to authenticated;

grant select on public.member_profiles, public.pdhf_applications to authenticated;

create policy "Members can read their own profile"
on public.member_profiles for select to authenticated
using (user_id = auth.uid() and public.portal_user_is_verified());

create policy "Members can read their own application"
on public.pdhf_applications for select to authenticated
using (user_id = auth.uid() and public.portal_user_is_verified());

create function public.portal_accept_terms(proof_payload text, proof_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  settings private.portal_settings%rowtype;
  payload jsonb;
begin
  select * into settings from private.portal_settings where singleton;
  if auth.uid() is null or not public.portal_user_is_verified() then
    raise exception 'Current conditions must be accepted';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, 'consent', auth.uid()::text, auth.uid());
  if payload -> 'acceptedTerms' is distinct from 'true'::jsonb
    or payload ->> 'termsVersion' is distinct from settings.terms_version
    or payload ->> 'privacyVersion' is distinct from settings.privacy_version then
    raise exception 'Current conditions must be accepted';
  end if;

  update public.member_profiles
  set terms_version = settings.terms_version,
      privacy_version = settings.privacy_version,
      consented_at = now()
  where user_id = auth.uid();
  if not found then
    raise exception 'Member profile not found';
  end if;

  insert into private.member_consents (user_id, terms_version, privacy_version)
  values (auth.uid(), settings.terms_version, settings.privacy_version);
end;
$$;

revoke all on function public.portal_accept_terms(text, text) from public;
grant execute on function public.portal_accept_terms(text, text) to authenticated;

create function public.portal_submit_application(proof_payload text, proof_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.portal_user_can_apply() then
    raise exception 'Application is not authorized';
  end if;
  perform private.consume_portal_proof(proof_payload, proof_signature, 'application', auth.uid()::text, auth.uid());
  insert into public.pdhf_applications (user_id) values (auth.uid());
end;
$$;

revoke all on function public.portal_submit_application(text, text) from public;
grant execute on function public.portal_submit_application(text, text) to authenticated;

create function private.create_member_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  settings private.portal_settings%rowtype;
  metadata jsonb;
  field_name text;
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
  return new;
end;
$$;

revoke all on function private.create_member_profile() from public;

create trigger humanet_create_member_profile
after insert on auth.users
for each row execute function private.create_member_profile();

create function private.record_application_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into private.application_status_history (
      application_id, user_id, previous_status, new_status, changed_by, database_role
    ) values (new.id, new.user_id, null, new.status, auth.uid(), session_user);
  elsif old.status is distinct from new.status then
    insert into private.application_status_history (
      application_id, user_id, previous_status, new_status, changed_by, database_role
    ) values (new.id, new.user_id, old.status, new.status, auth.uid(), session_user);
  end if;
  return new;
end;
$$;

revoke all on function private.record_application_status() from public;

create trigger humanet_record_application_status
after insert or update of status on public.pdhf_applications
for each row execute function private.record_application_status();
