-- MindCoin (iC) : unité temporelle interne 1 iC = 1 $ = 1 h.
-- Lots crédités par l'administration après une opération LIFEBANK confirmée
-- (paiement d'un service ou commission). Aucun paiement réel n'est débité ici.
-- Décaissement en deux actions : ticket (verrouillage 15 min) puis reçu avec
-- les coordonnées d'un point de retrait FRT actif. RPC signées HMAC.

create table if not exists private.mindcoin_lots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.member_profiles (user_id) on delete cascade,
  direction text not null check (direction in ('achat', 'commission')),
  tier text not null check (tier in ('classique', 'bronze', 'silver', 'gold')),
  units numeric(14, 2) not null check (units > 0 and units <= 1000000),
  amount_usd numeric(14, 2) not null check (amount_usd = units),
  duration_hours numeric(14, 2) not null check (duration_hours = units),
  service_label text not null check (length(btrim(service_label)) between 1 and 160),
  reference text not null check (length(btrim(reference)) between 1 and 80),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null default 'actif' check (status in ('actif', 'utilise')),
  consumed_at timestamptz,
  consumed_ticket_id uuid,
  created_by uuid references public.member_profiles (user_id) on delete set null,
  created_at timestamptz not null default now(),
  check (direction = 'achat' or tier = 'classique'),
  check (
    (tier = 'classique' and units > 0)
    or (tier = 'bronze' and units = 500)
    or (tier = 'silver' and units = 1500)
    or (tier = 'gold' and units = 2500)
  ),
  check (expires_at > starts_at)
);

create index if not exists mindcoin_lots_user_idx on private.mindcoin_lots (user_id, created_at desc);
create unique index if not exists mindcoin_lots_reference_idx on private.mindcoin_lots (user_id, reference);

create table if not exists private.frt_cashout_points (
  id uuid primary key default gen_random_uuid(),
  label text not null check (length(btrim(label)) between 1 and 120),
  city text not null check (length(btrim(city)) between 1 and 80),
  country text not null check (length(btrim(country)) between 1 and 80),
  address text not null check (length(btrim(address)) between 1 and 300),
  contact text not null check (length(btrim(contact)) between 1 and 160),
  hours text check (hours is null or length(btrim(hours)) <= 120),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists private.mindcoin_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.member_profiles (user_id) on delete cascade,
  ticket_code text not null unique,
  amount_units numeric(14, 2) not null check (amount_units > 0),
  amount_usd numeric(14, 2) not null check (amount_usd = amount_units),
  status text not null default 'ticket_emis' check (status in ('ticket_emis', 'receipt_emis', 'expire')),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  point_id uuid references private.frt_cashout_points (id) on delete set null,
  receipt_code text unique,
  check (expires_at > issued_at),
  check (
    status <> 'receipt_emis'
    or (confirmed_at is not null and receipt_code is not null and point_id is not null)
  )
);

create index if not exists mindcoin_tickets_user_idx on private.mindcoin_tickets (user_id, issued_at desc);
create unique index if not exists mindcoin_tickets_one_active_idx
  on private.mindcoin_tickets (user_id) where status = 'ticket_emis';

revoke all on private.mindcoin_lots, private.frt_cashout_points, private.mindcoin_tickets from public, anon, authenticated;

-- Unités restantes d'un lot actif : évaporation linéaire sur la durée associée.
create or replace function private.mindcoin_remaining_units(p_lot private.mindcoin_lots)
returns numeric
language sql
stable
set search_path = ''
as $$
  select case
    when p_lot.status <> 'actif' then 0::numeric
    else least(
      p_lot.units,
      greatest(
        0::numeric,
        round(
          p_lot.units * (
            1 - extract(epoch from (now() - p_lot.starts_at)) / (p_lot.duration_hours * 3600)
          ),
          2
        )
      )
    )
  end;
$$;

revoke all on function private.mindcoin_remaining_units(private.mindcoin_lots) from public;

create or replace function private.mindcoin_available_units(p_user uuid)
returns numeric
language plpgsql
stable
set search_path = ''
as $$
declare
  gross numeric := 0;
  locked numeric := 0;
begin
  select coalesce(sum(private.mindcoin_remaining_units(l)), 0)
  into gross
  from private.mindcoin_lots as l
  where l.user_id = p_user and l.status = 'actif';

  select coalesce(sum(t.amount_units), 0)
  into locked
  from private.mindcoin_tickets as t
  where t.user_id = p_user and t.status = 'ticket_emis' and t.expires_at > now();

  return greatest(0::numeric, gross - locked);
end;
$$;

revoke all on function private.mindcoin_available_units(uuid) from public;

create or replace function public.portal_mindcoin_snapshot(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  gross numeric := 0;
  purchases numeric := 0;
  commissions numeric := 0;
  available numeric := 0;
begin
  if member_id is null or not public.portal_user_is_verified()
    or exists (select 1 from public.member_profiles where user_id = member_id and suspended_at is not null) then
    raise exception 'Portal access is not authorized' using errcode = '42501';
  end if;

  perform private.consume_portal_proof(proof_payload, proof_signature, 'mindcoin-read', member_id::text, member_id);
  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';

  update private.mindcoin_tickets
  set status = 'expire'
  where user_id = member_id and status = 'ticket_emis' and expires_at <= now();

  select
    coalesce(sum(private.mindcoin_remaining_units(l)), 0),
    coalesce(sum(private.mindcoin_remaining_units(l)) filter (where l.direction = 'achat'), 0),
    coalesce(sum(private.mindcoin_remaining_units(l)) filter (where l.direction = 'commission'), 0)
  into gross, purchases, commissions
  from private.mindcoin_lots as l
  where l.user_id = member_id and l.status = 'actif';

  available := private.mindcoin_available_units(member_id);

  return jsonb_build_object(
    'generatedAt', now(),
    'grossUnits', gross,
    'grossUsd', gross,
    'purchaseUnits', purchases,
    'commissionUnits', commissions,
    'availableUnits', available,
    'availableUsd', available,
    'lots', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id,
        'direction', x.direction,
        'tier', x.tier,
        'units', x.units,
        'remainingUnits', x.remaining_units,
        'durationHours', x.duration_hours,
        'serviceLabel', x.service_label,
        'reference', x.reference,
        'startsAt', x.starts_at,
        'expiresAt', x.expires_at,
        'status', x.state
      ) order by x.created_at desc, x.id)
      from (
        select l.*,
          private.mindcoin_remaining_units(l) as remaining_units,
          case
            when l.status = 'utilise' then 'utilise'
            when private.mindcoin_remaining_units(l) <= 0 then 'epuise'
            else 'actif'
          end as state
        from private.mindcoin_lots as l
        where l.user_id = member_id
      ) as x
    ), '[]'::jsonb),
    'activeTicket', (
      select jsonb_build_object(
        'id', t.id,
        'ticketCode', t.ticket_code,
        'amountUnits', t.amount_units,
        'amountUsd', t.amount_usd,
        'status', t.status,
        'issuedAt', t.issued_at,
        'expiresAt', t.expires_at,
        'confirmedAt', t.confirmed_at,
        'receiptCode', t.receipt_code,
        'point', null
      )
      from private.mindcoin_tickets as t
      where t.user_id = member_id and t.status = 'ticket_emis' and t.expires_at > now()
      limit 1
    ),
    'tickets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id,
        'ticketCode', t.ticket_code,
        'amountUnits', t.amount_units,
        'amountUsd', t.amount_usd,
        'status', t.status,
        'issuedAt', t.issued_at,
        'expiresAt', t.expires_at,
        'confirmedAt', t.confirmed_at,
        'receiptCode', t.receipt_code,
        'point', case when t.point_id is null then null else jsonb_build_object(
          'label', p.label, 'city', p.city, 'country', p.country,
          'address', p.address, 'contact', p.contact, 'hours', p.hours
        ) end
      ) order by t.issued_at desc, t.id)
      from private.mindcoin_tickets as t
      left join private.frt_cashout_points as p on p.id = t.point_id
      where t.user_id = member_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.portal_mindcoin_snapshot(text, text) from public;
grant execute on function public.portal_mindcoin_snapshot(text, text) to authenticated;

-- Action 1 : émettre un ticket qui verrouille le solde disponible pendant 15 minutes.
create or replace function public.portal_mindcoin_cashout_ticket(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  available numeric;
  v_ticket private.mindcoin_tickets%rowtype;
  v_code text;
  recent_count int;
begin
  if member_id is null or not public.portal_user_can_apply()
    or exists (select 1 from public.member_profiles where user_id = member_id and suspended_at is not null) then
    raise exception 'Portal access is not authorized' using errcode = '42501';
  end if;

  perform private.consume_portal_proof(proof_payload, proof_signature, 'mindcoin-cashout-ticket', member_id::text, member_id);
  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';

  update private.mindcoin_tickets
  set status = 'expire'
  where user_id = member_id and status = 'ticket_emis' and expires_at <= now();

  if exists (select 1 from private.mindcoin_tickets where user_id = member_id and status = 'ticket_emis') then
    raise exception 'Un ticket de décaissement est déjà en cours.' using errcode = '22023';
  end if;

  select count(*)::int into recent_count
  from private.mindcoin_tickets
  where user_id = member_id and issued_at > now() - interval '1 hour';
  if recent_count >= 5 then
    raise exception 'Trop de demandes de décaissement. Réessayez dans une heure.' using errcode = '22023';
  end if;

  available := private.mindcoin_available_units(member_id);
  if available <= 0 then
    raise exception 'Aucun solde MindCoin disponible au décaissement.' using errcode = '22023';
  end if;

  v_code := 'IC-' || upper(substr(md5(random()::text || clock_timestamp()::text || member_id::text), 1, 10));

  insert into private.mindcoin_tickets (user_id, ticket_code, amount_units, amount_usd, expires_at)
  values (member_id, v_code, available, available, now() + interval '15 minutes')
  returning * into v_ticket;

  perform private.admin_log(member_id, 'mindcoin-cashout-ticket', 'mindcoin_ticket', v_ticket.id::text, 'success',
    jsonb_build_object('units', available));

  return jsonb_build_object(
    'id', v_ticket.id,
    'ticketCode', v_ticket.ticket_code,
    'amountUnits', v_ticket.amount_units,
    'amountUsd', v_ticket.amount_usd,
    'status', v_ticket.status,
    'issuedAt', v_ticket.issued_at,
    'expiresAt', v_ticket.expires_at,
    'confirmedAt', v_ticket.confirmed_at,
    'receiptCode', v_ticket.receipt_code,
    'point', null
  );
end;
$$;

revoke all on function public.portal_mindcoin_cashout_ticket(text, text) from public;
grant execute on function public.portal_mindcoin_cashout_ticket(text, text) to authenticated;

-- Action 2 : vérifier le code du ticket et remettre le reçu avec le point FRT.
create or replace function public.portal_mindcoin_cashout_confirm(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  v_ticket_id uuid;
  v_code text;
  v_ticket private.mindcoin_tickets%rowtype;
  v_point private.frt_cashout_points%rowtype;
  v_receipt text;
begin
  if member_id is null or not public.portal_user_can_apply()
    or exists (select 1 from public.member_profiles where user_id = member_id and suspended_at is not null) then
    raise exception 'Portal access is not authorized' using errcode = '42501';
  end if;

  payload := private.consume_portal_proof(proof_payload, proof_signature, 'mindcoin-cashout-confirm', member_id::text, member_id);
  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';

  v_ticket_id := (payload ->> 'ticketId')::uuid;
  v_code := upper(btrim(coalesce(payload ->> 'ticketCode', '')));

  select * into v_ticket
  from private.mindcoin_tickets
  where id = v_ticket_id and user_id = member_id
  for update;
  if not found then
    raise exception 'Ticket de décaissement introuvable.' using errcode = '22023';
  end if;
  if v_ticket.status = 'receipt_emis' then
    raise exception 'Ce ticket a déjà été utilisé.' using errcode = '22023';
  end if;
  if v_ticket.status <> 'ticket_emis' or v_ticket.expires_at <= now() then
    update private.mindcoin_tickets set status = 'expire' where id = v_ticket.id and status = 'ticket_emis';
    raise exception 'Ticket expiré. Demandez un nouveau ticket.' using errcode = '22023';
  end if;
  if v_ticket.ticket_code <> v_code then
    raise exception 'Code du ticket incorrect.' using errcode = '22023';
  end if;

  select * into v_point
  from private.frt_cashout_points
  where active
  order by updated_at desc, created_at desc
  limit 1;
  if not found then
    raise exception 'Aucun point de retrait FRT actif n’est configuré. Contactez l’administration.' using errcode = '22023';
  end if;

  v_receipt := 'REC-' || upper(substr(md5(random()::text || clock_timestamp()::text || v_ticket.id::text), 1, 10));

  update private.mindcoin_tickets
  set status = 'receipt_emis', confirmed_at = now(), point_id = v_point.id, receipt_code = v_receipt
  where id = v_ticket.id
  returning * into v_ticket;

  update private.mindcoin_lots
  set status = 'utilise', consumed_at = now(), consumed_ticket_id = v_ticket.id
  where user_id = member_id and status = 'actif' and created_at <= v_ticket.issued_at;

  perform private.admin_log(member_id, 'mindcoin-cashout-confirm', 'mindcoin_ticket', v_ticket.id::text, 'success',
    jsonb_build_object('units', v_ticket.amount_units, 'pointId', v_point.id));

  return jsonb_build_object(
    'id', v_ticket.id,
    'ticketCode', v_ticket.ticket_code,
    'amountUnits', v_ticket.amount_units,
    'amountUsd', v_ticket.amount_usd,
    'status', v_ticket.status,
    'issuedAt', v_ticket.issued_at,
    'expiresAt', v_ticket.expires_at,
    'confirmedAt', v_ticket.confirmed_at,
    'receiptCode', v_ticket.receipt_code,
    'point', jsonb_build_object(
      'label', v_point.label, 'city', v_point.city, 'country', v_point.country,
      'address', v_point.address, 'contact', v_point.contact, 'hours', v_point.hours
    )
  );
end;
$$;

revoke all on function public.portal_mindcoin_cashout_confirm(text, text) from public;
grant execute on function public.portal_mindcoin_cashout_confirm(text, text) to authenticated;

-- Lecture administrateur (permission finance.view).
create or replace function public.portal_admin_mindcoin_snapshot(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  session_hash text;
  admin_role text;
  admin_perms text[];
  can_manage boolean;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;

  payload := private.consume_portal_proof(proof_payload, proof_signature, 'admin-mindcoin-snapshot', member_id::text, member_id);
  session_hash := payload ->> 'sessionHash';
  select r.role, r.permissions into admin_role, admin_perms
  from private.admin_require_session(member_id, session_hash, 'finance.view') as r;
  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';
  can_manage := 'finance.manage' = any(admin_perms);

  return jsonb_build_object(
    'generatedAt', now(),
    'canManage', can_manage,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'userId', p.user_id, 'humanetId', p.humanet_id,
        'firstName', p.first_name, 'lastName', p.last_name, 'email', u.email
      ) order by p.first_name, p.last_name)
      from public.member_profiles as p
      join auth.users as u on u.id = p.user_id
    ), '[]'::jsonb),
    'lots', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id, 'userId', l.user_id, 'direction', l.direction, 'tier', l.tier,
        'units', l.units, 'remainingUnits', private.mindcoin_remaining_units(l),
        'durationHours', l.duration_hours, 'serviceLabel', l.service_label,
        'reference', l.reference, 'startsAt', l.starts_at, 'expiresAt', l.expires_at,
        'status', case when l.status = 'utilise' then 'utilise'
          when private.mindcoin_remaining_units(l) <= 0 then 'epuise' else 'actif' end,
        'createdAt', l.created_at
      ) order by l.created_at desc, l.id)
      from private.mindcoin_lots as l
    ), '[]'::jsonb),
    'points', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'label', p.label, 'city', p.city, 'country', p.country,
        'address', p.address, 'contact', p.contact, 'hours', p.hours,
        'active', p.active, 'updatedAt', p.updated_at
      ) order by p.active desc, p.updated_at desc, p.id)
      from private.frt_cashout_points as p
    ), '[]'::jsonb),
    'tickets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'userId', t.user_id, 'ticketCode', t.ticket_code,
        'amountUnits', t.amount_units, 'amountUsd', t.amount_usd, 'status', t.status,
        'issuedAt', t.issued_at, 'expiresAt', t.expires_at, 'confirmedAt', t.confirmed_at,
        'receiptCode', t.receipt_code,
        'pointLabel', p.label
      ) order by t.issued_at desc, t.id)
      from private.mindcoin_tickets as t
      left join private.frt_cashout_points as p on p.id = t.point_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.portal_admin_mindcoin_snapshot(text, text) from public;
grant execute on function public.portal_admin_mindcoin_snapshot(text, text) to authenticated;

-- Commandes administrateur (permission finance.manage).
create or replace function public.portal_admin_mindcoin_command(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  command text;
  operation text;
  session_hash text;
  admin_role text;
  admin_perms text[];
  v_member uuid;
  v_direction text;
  v_tier text;
  v_units numeric;
  v_label text;
  v_reference text;
  v_id uuid;
  v_point private.frt_cashout_points%rowtype;
  v_lot private.mindcoin_lots%rowtype;
  v_active boolean;
  expected_units numeric;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  if proof_payload is null or octet_length(proof_payload) > 8192 then
    raise exception 'Admin action is not authorized' using errcode = '42501';
  end if;
  payload := proof_payload::jsonb;
  operation := payload ->> 'operation';
  if operation is null or operation not in (
    'admin-mindcoin-mindcoin-issue', 'admin-mindcoin-frt-point-save', 'admin-mindcoin-frt-point-toggle'
  ) then
    raise exception 'Admin action is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, operation, member_id::text, member_id);
  command := substr(operation, length('admin-mindcoin-') + 1);
  session_hash := payload ->> 'sessionHash';
  select r.role, r.permissions into admin_role, admin_perms
  from private.admin_require_session(member_id, session_hash, 'finance.manage') as r;
  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';

  if command = 'mindcoin-issue' then
    v_member := (payload ->> 'memberId')::uuid;
    v_direction := payload ->> 'direction';
    v_tier := payload ->> 'tier';
    v_units := (payload ->> 'units')::numeric;
    v_label := btrim(coalesce(payload ->> 'serviceLabel', ''));
    v_reference := btrim(coalesce(payload ->> 'reference', ''));

    if not exists (select 1 from public.member_profiles where user_id = v_member) then
      raise exception 'Membre introuvable.' using errcode = '22023';
    end if;
    if v_direction not in ('achat', 'commission') then
      raise exception 'Sens MindCoin invalide.' using errcode = '22023';
    end if;
    if v_tier not in ('classique', 'bronze', 'silver', 'gold') then
      raise exception 'Palier MindCoin invalide.' using errcode = '22023';
    end if;
    if v_direction = 'commission' and v_tier <> 'classique' then
      raise exception 'Une commission utilise uniquement MindCoin Classique (1 iC = 1 $ = 1 h).' using errcode = '22023';
    end if;
    if v_units is null or v_units <= 0 or v_units > 1000000 or v_units <> round(v_units, 2) then
      raise exception 'Montant MindCoin invalide.' using errcode = '22023';
    end if;
    expected_units := case v_tier when 'bronze' then 500 when 'silver' then 1500 when 'gold' then 2500 else null end;
    if expected_units is not null and v_units <> expected_units then
      raise exception 'Le palier choisi exige exactement % iC.', expected_units using errcode = '22023';
    end if;
    if length(v_label) not between 1 and 160 or v_label ~ '[[:cntrl:]]' then
      raise exception 'Le libellé du service est invalide.' using errcode = '22023';
    end if;
    if length(v_reference) not between 1 and 80 or v_reference ~ '[[:cntrl:]]' then
      raise exception 'La référence est invalide.' using errcode = '22023';
    end if;
    if exists (select 1 from private.mindcoin_lots where user_id = v_member and reference = v_reference) then
      raise exception 'Cette référence existe déjà pour ce membre.' using errcode = '22023';
    end if;

    insert into private.mindcoin_lots (
      user_id, direction, tier, units, amount_usd, duration_hours,
      service_label, reference, expires_at, created_by
    )
    values (
      v_member, v_direction, v_tier, v_units, v_units, v_units,
      v_label, v_reference, now() + (v_units * interval '1 hour'), member_id
    )
    returning * into v_lot;

    perform private.admin_log(member_id, command, 'mindcoin_lot', v_lot.id::text, 'success',
      jsonb_build_object('userId', v_member, 'direction', v_direction, 'tier', v_tier, 'units', v_units, 'reference', v_reference));

    return jsonb_build_object(
      'id', v_lot.id, 'userId', v_lot.user_id, 'direction', v_lot.direction,
      'tier', v_lot.tier, 'units', v_lot.units, 'remainingUnits', private.mindcoin_remaining_units(v_lot),
      'durationHours', v_lot.duration_hours, 'serviceLabel', v_lot.service_label,
      'reference', v_lot.reference, 'startsAt', v_lot.starts_at, 'expiresAt', v_lot.expires_at,
      'status', 'actif', 'createdAt', v_lot.created_at
    );

  elsif command = 'frt-point-save' then
    v_id := nullif(payload ->> 'id', '')::uuid;
    v_label := btrim(coalesce(payload ->> 'label', ''));
    if length(v_label) not between 1 and 120 or v_label ~ '[[:cntrl:]]' then
      raise exception 'Le nom du point de retrait est invalide.' using errcode = '22023';
    end if;
    if length(btrim(coalesce(payload ->> 'city', ''))) not between 1 and 80
      or btrim(coalesce(payload ->> 'city', '')) ~ '[[:cntrl:]]' then
      raise exception 'La ville est invalide.' using errcode = '22023';
    end if;
    if length(btrim(coalesce(payload ->> 'country', ''))) not between 1 and 80
      or btrim(coalesce(payload ->> 'country', '')) ~ '[[:cntrl:]]' then
      raise exception 'Le pays est invalide.' using errcode = '22023';
    end if;
    if length(btrim(coalesce(payload ->> 'address', ''))) not between 1 and 300
      or btrim(coalesce(payload ->> 'address', '')) ~ '[[:cntrl:]]' then
      raise exception 'L’adresse est invalide.' using errcode = '22023';
    end if;
    if length(btrim(coalesce(payload ->> 'contact', ''))) not between 1 and 160
      or btrim(coalesce(payload ->> 'contact', '')) ~ '[[:cntrl:]]' then
      raise exception 'Le contact est invalide.' using errcode = '22023';
    end if;
    if payload ? 'hours' and payload ->> 'hours' is not null
      and (length(btrim(payload ->> 'hours')) > 120 or btrim(payload ->> 'hours') ~ '[[:cntrl:]]') then
      raise exception 'Les horaires sont invalides.' using errcode = '22023';
    end if;

    if v_id is null then
      insert into private.frt_cashout_points (label, city, country, address, contact, hours)
      values (
        v_label, btrim(payload ->> 'city'), btrim(payload ->> 'country'),
        btrim(payload ->> 'address'), btrim(payload ->> 'contact'),
        nullif(btrim(coalesce(payload ->> 'hours', '')), '')
      )
      returning * into v_point;
    else
      update private.frt_cashout_points
      set label = v_label,
        city = btrim(payload ->> 'city'),
        country = btrim(payload ->> 'country'),
        address = btrim(payload ->> 'address'),
        contact = btrim(payload ->> 'contact'),
        hours = nullif(btrim(coalesce(payload ->> 'hours', '')), ''),
        updated_at = now()
      where id = v_id
      returning * into v_point;
      if not found then
        raise exception 'Point de retrait introuvable.' using errcode = '22023';
      end if;
    end if;

    perform private.admin_log(member_id, command, 'frt_cashout_point', v_point.id::text, 'success',
      jsonb_build_object('label', v_point.label));

    return jsonb_build_object(
      'id', v_point.id, 'label', v_point.label, 'city', v_point.city, 'country', v_point.country,
      'address', v_point.address, 'contact', v_point.contact, 'hours', v_point.hours,
      'active', v_point.active, 'updatedAt', v_point.updated_at
    );

  elsif command = 'frt-point-toggle' then
    v_id := (payload ->> 'id')::uuid;
    if jsonb_typeof(payload -> 'active') is distinct from 'boolean' then
      raise exception 'Statut invalide.' using errcode = '22023';
    end if;
    v_active := (payload ->> 'active')::boolean;
    update private.frt_cashout_points
    set active = v_active, updated_at = now()
    where id = v_id
    returning * into v_point;
    if not found then
      raise exception 'Point de retrait introuvable.' using errcode = '22023';
    end if;

    perform private.admin_log(member_id, command, 'frt_cashout_point', v_point.id::text, 'success',
      jsonb_build_object('active', v_point.active));

    return jsonb_build_object(
      'id', v_point.id, 'label', v_point.label, 'city', v_point.city, 'country', v_point.country,
      'address', v_point.address, 'contact', v_point.contact, 'hours', v_point.hours,
      'active', v_point.active, 'updatedAt', v_point.updated_at
    );
  end if;

  raise exception 'Action inconnue.' using errcode = '22023';
end;
$$;

revoke all on function public.portal_admin_mindcoin_command(text, text) from public;
grant execute on function public.portal_admin_mindcoin_command(text, text) to authenticated;
