-- Limite de taille des preuves signees pour les contenus pedagogiques longs.

create or replace function private.consume_portal_proof(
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
    or proof_payload is null or octet_length(proof_payload) > 262144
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
