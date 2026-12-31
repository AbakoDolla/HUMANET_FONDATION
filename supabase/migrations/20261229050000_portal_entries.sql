-- Espaces membres des portails HUMANET : écrits IDR, dossiers FRT, demandes AW+.
-- Données privées, limitées au propriétaire authentifié et vérifié. RPC signées HMAC.

create table if not exists private.portal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.member_profiles (user_id) on delete cascade,
  portal text not null check (portal in ('idr', 'frt', 'aw-plus')),
  entry_type text not null check (entry_type in (
    'essai', 'manifeste', 'charte', 'texte-fondateur',
    'mediation', 'ethique', 'solidarite',
    'projet-habitat', 'urbanisme', 'infrastructure', 'autre'
  )),
  title text not null check (length(title) between 1 and 160),
  body text not null check (length(body) between 1 and 8000),
  status text not null default 'brouillon' check (status in ('brouillon', 'soumis', 'en_examen', 'clos')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (portal = 'idr' and entry_type in ('essai', 'manifeste', 'charte', 'texte-fondateur', 'autre'))
    or (portal = 'frt' and entry_type in ('mediation', 'ethique', 'solidarite', 'autre'))
    or (portal = 'aw-plus' and entry_type in ('projet-habitat', 'urbanisme', 'infrastructure', 'autre'))
  )
);

create index if not exists portal_entries_user_idx on private.portal_entries (user_id, portal, updated_at desc);

revoke all on private.portal_entries from public, anon, authenticated;

create or replace function public.portal_entries_snapshot(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
begin
  if member_id is null or not public.portal_user_is_verified()
    or exists (select 1 from public.member_profiles where user_id = member_id and suspended_at is not null) then
    raise exception 'Portal access is not authorized' using errcode = '42501';
  end if;

  perform private.consume_portal_proof(proof_payload, proof_signature, 'portal-entries-read', member_id::text, member_id);

  return jsonb_build_object(
    'generatedAt', now(),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'portal', e.portal, 'entryType', e.entry_type,
        'title', e.title, 'body', e.body, 'status', e.status,
        'createdAt', e.created_at, 'updatedAt', e.updated_at
      ) order by e.updated_at desc, e.id)
      from private.portal_entries as e
      where e.user_id = member_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.portal_entries_snapshot(text, text) from public;
grant execute on function public.portal_entries_snapshot(text, text) to authenticated;

create or replace function public.portal_entries_command(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  command text;
  entry_id uuid;
  v_portal text;
  v_type text;
  v_title text;
  v_body text;
begin
  if member_id is null or not public.portal_user_can_apply()
    or exists (select 1 from public.member_profiles where user_id = member_id and suspended_at is not null) then
    raise exception 'Portal access is not authorized' using errcode = '42501';
  end if;

  payload := private.consume_portal_proof(proof_payload, proof_signature, 'portal-entries-write', member_id::text, member_id);
  command := coalesce(payload ->> 'kind', '');

  if command = 'entry-create' then
    v_portal := coalesce(payload ->> 'portal', '');
    v_type := coalesce(payload ->> 'entryType', '');
    v_title := btrim(coalesce(payload ->> 'title', ''));
    v_body := btrim(coalesce(payload ->> 'body', ''));

    if v_portal not in ('idr', 'frt', 'aw-plus') then
      raise exception 'Le portail est invalide.' using errcode = '22023';
    end if;
    if not (
      (v_portal = 'idr' and v_type in ('essai', 'manifeste', 'charte', 'texte-fondateur', 'autre'))
      or (v_portal = 'frt' and v_type in ('mediation', 'ethique', 'solidarite', 'autre'))
      or (v_portal = 'aw-plus' and v_type in ('projet-habitat', 'urbanisme', 'infrastructure', 'autre'))
    ) then
      raise exception 'Le type de document est invalide.' using errcode = '22023';
    end if;
    if length(v_title) not between 1 and 160 or v_title ~ '[[:cntrl:]]' then
      raise exception 'Le titre est invalide.' using errcode = '22023';
    end if;
    if length(v_body) not between 1 and 8000
      or translate(v_body, E'\n\r\t', '') ~ '[[:cntrl:]]' then
      raise exception 'Le contenu est invalide.' using errcode = '22023';
    end if;

    insert into private.portal_entries (user_id, portal, entry_type, title, body)
    values (member_id, v_portal, v_type, v_title, v_body)
    returning id into entry_id;

    return jsonb_build_object('id', entry_id, 'message', 'Le brouillon a été enregistré.');

  elsif command = 'entry-update' then
    entry_id := (payload ->> 'id')::uuid;
    v_title := btrim(coalesce(payload ->> 'title', ''));
    v_body := btrim(coalesce(payload ->> 'body', ''));

    if length(v_title) not between 1 and 160 or v_title ~ '[[:cntrl:]]' then
      raise exception 'Le titre est invalide.' using errcode = '22023';
    end if;
    if length(v_body) not between 1 and 8000
      or translate(v_body, E'\n\r\t', '') ~ '[[:cntrl:]]' then
      raise exception 'Le contenu est invalide.' using errcode = '22023';
    end if;

    update private.portal_entries
    set title = v_title, body = v_body, updated_at = now()
    where id = entry_id and user_id = member_id and status = 'brouillon';
    if not found then
      raise exception 'Ce brouillon n’est plus modifiable.' using errcode = '22023';
    end if;

    return jsonb_build_object('id', entry_id, 'message', 'Le brouillon a été mis à jour.');

  elsif command = 'entry-submit' then
    entry_id := (payload ->> 'id')::uuid;

    update private.portal_entries
    set status = 'soumis', updated_at = now()
    where id = entry_id and user_id = member_id and status = 'brouillon';
    if not found then
      raise exception 'Ce document ne peut plus être soumis.' using errcode = '22023';
    end if;

    return jsonb_build_object('id', entry_id, 'message', 'Le document a été soumis.');

  elsif command = 'entry-delete' then
    entry_id := (payload ->> 'id')::uuid;

    delete from private.portal_entries
    where id = entry_id and user_id = member_id and status = 'brouillon';
    if not found then
      raise exception 'Ce brouillon ne peut plus être supprimé.' using errcode = '22023';
    end if;

    return jsonb_build_object('message', 'Le brouillon a été supprimé.');

  else
    raise exception 'Action inconnue.' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.portal_entries_command(text, text) from public;
grant execute on function public.portal_entries_command(text, text) to authenticated;
