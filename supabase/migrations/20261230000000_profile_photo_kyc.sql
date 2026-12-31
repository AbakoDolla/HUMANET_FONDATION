-- Photo de profil obligatoire demandée à chaque membre (ajout dans les paramètres)
-- et vérification d'identité : carte d'identité ou passeport, photo faciale,
-- contrôlée par un administrateur autorisé. Les fichiers restent dans le stockage
-- privé ; la base ne conserve que la clé et le statut.

alter table public.member_profiles
  add column if not exists photo_key text;

alter table public.member_profiles
  drop constraint if exists member_profiles_photo_key_check;

alter table public.member_profiles
  add constraint member_profiles_photo_key_check
  check (photo_key is null or photo_key ~ '^[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$');

create table if not exists private.member_verifications (
  user_id uuid primary key references public.member_profiles (user_id) on delete cascade,
  status text not null default 'non_depose'
    check (status in ('non_depose', 'en_attente', 'valide', 'refuse')),
  document_type text check (document_type in ('cni', 'passeport')),
  document_key text,
  document_mime text,
  document_name text,
  selfie_key text,
  selfie_mime text,
  selfie_name text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references public.member_profiles (user_id) on delete set null,
  review_note text,
  updated_at timestamptz not null default now(),
  check (
    (document_key is null and document_mime is null)
    or (document_key ~ '^[a-f0-9-]{36}\.(pdf|jpg|jpeg|png|webp)$'
      and document_mime in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
      and document_type is not null)
  ),
  check (
    (selfie_key is null and selfie_mime is null)
    or (selfie_key ~ '^[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$'
      and selfie_mime in ('image/jpeg', 'image/png', 'image/webp'))
  )
);

alter table private.member_verifications enable row level security;
revoke all on private.member_verifications from public, anon, authenticated;

-- Enregistrer ou remplacer la photo de profil.
create or replace function public.portal_profile_photo_set(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  v_key text;
  v_mime text;
  v_name text;
  previous_key text;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Member access is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, 'profile-photo-set', member_id::text, member_id);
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
  from public.member_profiles where user_id = member_id for update;
  if not found then
    raise exception 'Member profile not found' using errcode = 'P0002';
  end if;

  update public.member_profiles set photo_key = v_key where user_id = member_id;

  insert into private.member_profile_history (user_id, actor_id, changed_fields, previous_values, new_values)
  values (
    member_id, member_id, array['photo'],
    jsonb_build_object('photoKey', previous_key),
    jsonb_build_object('photoKey', v_key)
  );

  return jsonb_build_object('updatedAt', now(), 'previousKey', previous_key);
end;
$$;

revoke all on function public.portal_profile_photo_set(text, text) from public;
grant execute on function public.portal_profile_photo_set(text, text) to authenticated;

-- État du dossier de vérification du membre connecté.
create or replace function public.portal_kyc_snapshot(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  v private.member_verifications%rowtype;
  p public.member_profiles%rowtype;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Member access is not authorized' using errcode = '42501';
  end if;
  perform private.consume_portal_proof(proof_payload, proof_signature, 'kyc-read', member_id::text, member_id);
  select * into p from public.member_profiles where user_id = member_id;
  if p.user_id is null then
    raise exception 'Member profile not found' using errcode = 'P0002';
  end if;
  select * into v from private.member_verifications where user_id = member_id;
  return jsonb_build_object(
    'status', coalesce(v.status, 'non_depose'),
    'documentType', v.document_type,
    'documentKey', v.document_key,
    'documentMime', v.document_mime,
    'documentName', v.document_name,
    'selfieKey', v.selfie_key,
    'selfieMime', v.selfie_mime,
    'selfieName', v.selfie_name,
    'profilePhotoKey', p.photo_key,
    'submittedAt', v.submitted_at,
    'reviewedAt', v.reviewed_at,
    'reviewNote', v.review_note,
    'updatedAt', v.updated_at
  );
end;
$$;

revoke all on function public.portal_kyc_snapshot(text, text) from public;
grant execute on function public.portal_kyc_snapshot(text, text) to authenticated;

-- Enregistrer une pièce (document d'identité ou photo faciale).
create or replace function public.portal_kyc_register_file(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  v_kind text;
  v_doc_type text;
  v_key text;
  v_mime text;
  v_name text;
  existing private.member_verifications%rowtype;
  previous_key text;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Member access is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, 'kyc-register-file', member_id::text, member_id);
  v_kind := payload ->> 'kind';
  v_doc_type := payload ->> 'documentType';
  v_key := payload ->> 'storageKey';
  v_mime := payload ->> 'mime';
  v_name := btrim(coalesce(payload ->> 'originalName', ''));

  if v_kind is null or v_kind not in ('document', 'selfie') then
    raise exception 'Type de pièce invalide.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.member_profiles where user_id = member_id) then
    raise exception 'Member profile not found' using errcode = 'P0002';
  end if;
  if length(v_name) not between 1 and 255 or v_name ~ '[[:cntrl:]]' then
    raise exception 'Le nom du fichier est invalide.' using errcode = '22023';
  end if;

  if v_kind = 'document' then
    if v_doc_type is null or v_doc_type not in ('cni', 'passeport') then
      raise exception 'Choisissez le type de pièce : carte d’identité ou passeport.' using errcode = '22023';
    end if;
    if v_key is null or v_key !~ '^[a-f0-9-]{36}\.(pdf|jpg|jpeg|png|webp)$' then
      raise exception 'Le document d’identité est invalide.' using errcode = '22023';
    end if;
    if v_mime is null or v_mime not in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp') then
      raise exception 'Format de document non autorisé. Utilisez un PDF, une image JPEG, PNG ou WebP.' using errcode = '22023';
    end if;
    if (v_key like '%.pdf' and v_mime <> 'application/pdf')
      or (v_key like '%.png' and v_mime <> 'image/png')
      or (v_key like '%.webp' and v_mime <> 'image/webp')
      or ((v_key like '%.jpg' or v_key like '%.jpeg') and v_mime <> 'image/jpeg') then
      raise exception 'Le document d’identité est invalide.' using errcode = '22023';
    end if;
  else
    if v_key is null or v_key !~ '^[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$' then
      raise exception 'La photo faciale est invalide.' using errcode = '22023';
    end if;
    if v_mime is null or v_mime not in ('image/jpeg', 'image/png', 'image/webp') then
      raise exception 'Format de photo non autorisé. Utilisez une image JPEG, PNG ou WebP.' using errcode = '22023';
    end if;
    if (v_key like '%.png' and v_mime <> 'image/png')
      or (v_key like '%.webp' and v_mime <> 'image/webp')
      or ((v_key like '%.jpg' or v_key like '%.jpeg') and v_mime <> 'image/jpeg') then
      raise exception 'La photo faciale est invalide.' using errcode = '22023';
    end if;
  end if;

  select * into existing from private.member_verifications where user_id = member_id for update;
  if existing.user_id is null then
    insert into private.member_verifications (
      user_id, status, document_type, document_key, document_mime, document_name,
      selfie_key, selfie_mime, selfie_name
    ) values (
      member_id, 'non_depose',
      case when v_kind = 'document' then v_doc_type end,
      case when v_kind = 'document' then v_key end,
      case when v_kind = 'document' then v_mime end,
      case when v_kind = 'document' then v_name end,
      case when v_kind = 'selfie' then v_key end,
      case when v_kind = 'selfie' then v_mime end,
      case when v_kind = 'selfie' then v_name end
    );
    return jsonb_build_object('replacedKey', null);
  end if;

  if existing.status = 'valide' then
    raise exception 'Votre identité est déjà vérifiée.' using errcode = '22023';
  end if;

  if v_kind = 'document' then
    previous_key := existing.document_key;
    update private.member_verifications
    set document_type = v_doc_type, document_key = v_key, document_mime = v_mime, document_name = v_name,
        status = case when status = 'en_attente' then 'non_depose' else status end,
        updated_at = now()
    where user_id = member_id;
  else
    previous_key := existing.selfie_key;
    update private.member_verifications
    set selfie_key = v_key, selfie_mime = v_mime, selfie_name = v_name,
        status = case when status = 'en_attente' then 'non_depose' else status end,
        updated_at = now()
    where user_id = member_id;
  end if;

  return jsonb_build_object('replacedKey', previous_key);
end;
$$;

revoke all on function public.portal_kyc_register_file(text, text) from public;
grant execute on function public.portal_kyc_register_file(text, text) to authenticated;

-- Envoyer le dossier complet pour vérification par l'administration.
create or replace function public.portal_kyc_submit(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  v private.member_verifications%rowtype;
  p public.member_profiles%rowtype;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Member access is not authorized' using errcode = '42501';
  end if;
  perform private.consume_portal_proof(proof_payload, proof_signature, 'kyc-submit', member_id::text, member_id);
  select * into p from public.member_profiles where user_id = member_id;
  if p.user_id is null then
    raise exception 'Member profile not found' using errcode = 'P0002';
  end if;
  select * into v from private.member_verifications where user_id = member_id for update;

  if p.photo_key is null then
    raise exception 'Ajoutez d’abord votre photo de profil dans les paramètres.' using errcode = '22023';
  end if;
  if v.user_id is null or v.document_key is null or v.document_type is null then
    raise exception 'Ajoutez votre carte d’identité ou votre passeport.' using errcode = '22023';
  end if;
  if v.selfie_key is null then
    raise exception 'Ajoutez votre photo faciale.' using errcode = '22023';
  end if;
  if v.status = 'valide' then
    raise exception 'Votre identité est déjà vérifiée.' using errcode = '22023';
  end if;
  if v.status = 'en_attente' then
    raise exception 'Votre dossier est déjà en attente de vérification.' using errcode = '22023';
  end if;

  update private.member_verifications
  set status = 'en_attente', submitted_at = now(), reviewed_at = null,
      reviewed_by = null, review_note = null, updated_at = now()
  where user_id = member_id;

  insert into private.member_profile_history (user_id, actor_id, changed_fields, previous_values, new_values)
  values (member_id, member_id, array['kycStatus'], jsonb_build_object('status', v.status), jsonb_build_object('status', 'en_attente'));

  return jsonb_build_object('status', 'en_attente', 'submittedAt', now());
end;
$$;

revoke all on function public.portal_kyc_submit(text, text) from public;
grant execute on function public.portal_kyc_submit(text, text) to authenticated;

-- Lecture administrateur (permission members.view).
create or replace function public.portal_admin_kyc_snapshot(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  session_hash text;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, 'admin-kyc-snapshot', member_id::text, member_id);
  session_hash := payload ->> 'sessionHash';
  perform 1 from private.admin_require_session(member_id, session_hash, 'members.view') as r;
  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';

  return jsonb_build_object(
    'generatedAt', now(),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'userId', p.user_id, 'humanetId', p.humanet_id,
        'firstName', p.first_name, 'lastName', p.last_name, 'email', u.email,
        'photoKey', p.photo_key,
        'kycStatus', coalesce(v.status, 'non_depose'),
        'documentType', v.document_type,
        'documentKey', v.document_key, 'documentMime', v.document_mime, 'documentName', v.document_name,
        'selfieKey', v.selfie_key, 'selfieMime', v.selfie_mime, 'selfieName', v.selfie_name,
        'submittedAt', v.submitted_at, 'reviewedAt', v.reviewed_at,
        'reviewerName', case when rv.user_id is not null then rv.first_name || ' ' || rv.last_name end,
        'reviewNote', v.review_note
      ) order by p.first_name, p.last_name)
      from public.member_profiles as p
      join auth.users as u on u.id = p.user_id
      left join private.member_verifications as v on v.user_id = p.user_id
      left join public.member_profiles as rv on rv.user_id = v.reviewed_by
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.portal_admin_kyc_snapshot(text, text) from public;
grant execute on function public.portal_admin_kyc_snapshot(text, text) to authenticated;

-- Décision administrateur (permission members.manage).
create or replace function public.portal_admin_kyc_command(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  operation text;
  session_hash text;
  v_member uuid;
  v_note text;
  v private.member_verifications%rowtype;
  p public.member_profiles%rowtype;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  if proof_payload is null or octet_length(proof_payload) > 8192 then
    raise exception 'Admin action is not authorized' using errcode = '42501';
  end if;
  payload := proof_payload::jsonb;
  operation := payload ->> 'operation';
  if operation is null or operation not in ('admin-kyc-validate', 'admin-kyc-reject') then
    raise exception 'Admin action is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, operation, member_id::text, member_id);
  session_hash := payload ->> 'sessionHash';
  perform 1 from private.admin_require_session(member_id, session_hash, 'members.manage') as r;
  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';

  v_member := (payload ->> 'userId')::uuid;
  v_note := btrim(coalesce(payload ->> 'note', ''));

  select * into p from public.member_profiles where user_id = v_member;
  if p.user_id is null then
    raise exception 'Membre introuvable.' using errcode = '22023';
  end if;
  select * into v from private.member_verifications where user_id = v_member for update;
  if v.user_id is null or v.status <> 'en_attente' then
    raise exception 'Aucun dossier en attente de vérification pour ce membre.' using errcode = '22023';
  end if;

  if operation = 'admin-kyc-validate' then
    if p.photo_key is null or v.document_key is null or v.selfie_key is null then
      raise exception 'Le dossier est incomplet : photo de profil, pièce d’identité et photo faciale sont requises.' using errcode = '22023';
    end if;
    update private.member_verifications
    set status = 'valide', reviewed_at = now(), reviewed_by = member_id, review_note = null, updated_at = now()
    where user_id = v_member;
    perform private.admin_log(member_id, 'kyc-validate', 'member', v_member::text, 'success',
      jsonb_build_object('documentType', v.document_type));
  else
    if length(v_note) not between 3 and 500 or v_note ~ '[[:cntrl:]]' then
      raise exception 'Indiquez un motif de refus (3 à 500 caractères).' using errcode = '22023';
    end if;
    update private.member_verifications
    set status = 'refuse', reviewed_at = now(), reviewed_by = member_id, review_note = v_note, updated_at = now()
    where user_id = v_member;
    perform private.admin_log(member_id, 'kyc-reject', 'member', v_member::text, 'success',
      jsonb_build_object('documentType', v.document_type, 'note', v_note));
  end if;

  return jsonb_build_object(
    'message', case when operation = 'admin-kyc-validate' then 'Identité vérifiée.' else 'Dossier refusé.' end
  );
end;
$$;

revoke all on function public.portal_admin_kyc_command(text, text) from public;
grant execute on function public.portal_admin_kyc_command(text, text) to authenticated;
