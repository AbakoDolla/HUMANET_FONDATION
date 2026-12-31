-- HUMANET CONTROL — espace d'administration privé.
-- Rôles, permissions granulaires, sessions révocables, journal d'audit immuable.
-- Aucune donnée financière, aucun assistant IA et aucune commission ne sont simulés.

create table private.admin_accounts (
  user_id uuid primary key references public.member_profiles (user_id) on delete cascade,
  role text not null check (role in (
    'super_admin', 'admin_general', 'admin_pdhf', 'admin_finance',
    'manager_members', 'manager_formations', 'manager_projects',
    'manager_portal', 'support'
  )),
  is_active boolean not null default true,
  granted_by uuid references public.member_profiles (user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table private.admin_accounts enable row level security;
revoke all on private.admin_accounts from public, anon, authenticated;

create table private.admin_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.member_profiles (user_id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '8 hours',
  revoked_at timestamptz,
  revoked_by uuid references public.member_profiles (user_id) on delete set null
);

create index admin_sessions_user_idx on private.admin_sessions (user_id);
create index admin_sessions_expires_idx on private.admin_sessions (expires_at);

alter table private.admin_sessions enable row level security;
revoke all on private.admin_sessions from public, anon, authenticated;

create table private.admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references public.member_profiles (user_id) on delete set null,
  action text not null,
  resource_type text not null default '',
  resource_id text,
  outcome text not null default 'success' check (outcome in ('success', 'denied', 'failure')),
  details jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create index admin_audit_occurred_idx on private.admin_audit (occurred_at desc);
create index admin_audit_outcome_idx on private.admin_audit (outcome, occurred_at desc);

alter table private.admin_audit enable row level security;
revoke all on private.admin_audit from public, anon, authenticated;

create function private.admin_audit_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Audit log entries are immutable';
end;
$$;

revoke all on function private.admin_audit_immutable() from public;

create trigger humanet_admin_audit_immutable
before update or delete on private.admin_audit
for each row execute function private.admin_audit_immutable();

create table private.application_notes (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.pdhf_applications (id) on delete cascade,
  author_id uuid references public.member_profiles (user_id) on delete set null,
  body text not null check (length(btrim(body)) between 1 and 1500),
  created_at timestamptz not null default now()
);

create index application_notes_application_idx on private.application_notes (application_id, created_at desc);

alter table private.application_notes enable row level security;
revoke all on private.application_notes from public, anon, authenticated;

alter table public.member_profiles
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_by uuid references public.member_profiles (user_id) on delete set null;

create or replace function public.portal_user_can_apply()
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
      and p.suspended_at is null
      and s.singleton and s.is_open
      and p.terms_version = s.terms_version
      and p.privacy_version = s.privacy_version
      and public.portal_user_is_verified()
  );
$$;

revoke all on function public.portal_user_can_apply() from public;
grant execute on function public.portal_user_can_apply() to authenticated;

-- Compte réel déjà enregistré : premier Super Administrateur.
insert into private.admin_accounts (user_id, role)
select u.id, 'super_admin'
from auth.users as u
join public.member_profiles as p on p.user_id = u.id
where lower(u.email) = 'evansabah2006@gmail.com'
  and u.email_confirmed_at is not null
on conflict (user_id) do nothing;

create function private.admin_permissions_for(role_name text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case role_name
    when 'super_admin' then array[
      'dashboard.view', 'members.view', 'members.manage', 'applications.view', 'applications.manage',
      'pdhf.view', 'pdhf.manage', 'network.view', 'ecosystem.view', 'ecosystem.manage',
      'formations.view', 'formations.manage', 'projects.view', 'projects.manage',
      'finance.view', 'finance.manage', 'ai.view', 'reports.view', 'reports.export',
      'security.view', 'security.manage', 'admins.view', 'admins.manage',
      'settings.view', 'audit.view'
    ]
    when 'admin_general' then array[
      'dashboard.view', 'members.view', 'members.manage', 'applications.view', 'applications.manage',
      'pdhf.view', 'pdhf.manage', 'network.view', 'ecosystem.view', 'ecosystem.manage',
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

create function private.admin_log(
  p_actor uuid, p_action text, p_resource_type text, p_resource_id text,
  p_outcome text, p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := p_actor;
begin
  if actor is not null and not exists (
    select 1 from public.member_profiles where user_id = actor
  ) then
    actor := null;
  end if;
  insert into private.admin_audit (actor_id, action, resource_type, resource_id, outcome, details)
  values (actor, p_action, coalesce(p_resource_type, ''), p_resource_id, p_outcome, coalesce(p_details, '{}'::jsonb));
end;
$$;

revoke all on function private.admin_log(uuid, text, text, text, text, jsonb) from public;

create function private.admin_require_active(p_member uuid)
returns private.admin_accounts
language plpgsql
security definer
set search_path = ''
as $$
declare
  account private.admin_accounts%rowtype;
begin
  if p_member is null then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.member_profiles where user_id = p_member and suspended_at is not null
  ) then
    perform private.admin_log(p_member, 'admin-access', 'admin', p_member::text, 'denied', jsonb_build_object('reason', 'suspended'));
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  select * into account
  from private.admin_accounts
  where user_id = p_member and is_active;
  if not found then
    perform private.admin_log(p_member, 'admin-access', 'admin', p_member::text, 'denied', jsonb_build_object('reason', 'not_admin'));
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  return account;
end;
$$;

revoke all on function private.admin_require_active(uuid) from public;

create function private.admin_require_session(
  p_member uuid, p_session_hash text, p_permission text
)
returns table (session_id uuid, role text, permissions text[])
language plpgsql
security definer
set search_path = ''
as $$
declare
  account private.admin_accounts%rowtype;
  session private.admin_sessions%rowtype;
  perms text[];
begin
  account := private.admin_require_active(p_member);
  perms := private.admin_permissions_for(account.role);
  if p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$' then
    perform private.admin_log(p_member, 'session-check', 'session', null, 'denied', jsonb_build_object('reason', 'missing_session'));
    raise exception 'Admin session is not valid' using errcode = '42501';
  end if;
  select * into session
  from private.admin_sessions as s
  where s.token_hash = p_session_hash
    and s.user_id = p_member
    and s.revoked_at is null
    and s.expires_at > now();
  if not found then
    perform private.admin_log(p_member, 'session-check', 'session', null, 'denied', jsonb_build_object('reason', 'invalid_or_expired'));
    raise exception 'Admin session is not valid' using errcode = '42501';
  end if;
  update private.admin_sessions
  set last_seen_at = now()
  where id = session.id;
  if p_permission is not null and not (p_permission = any(perms)) then
    perform private.admin_log(p_member, 'permission-check', 'permission', p_permission, 'denied', jsonb_build_object('role', account.role, 'permission', p_permission));
    raise exception 'Permission is not authorized' using errcode = '42501';
  end if;
  return query select session.id, account.role, perms;
end;
$$;

revoke all on function private.admin_require_session(uuid, text, text) from public;

create function public.portal_admin_session_open(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  session_hash text;
  account private.admin_accounts%rowtype;
  perms text[];
  new_session private.admin_sessions%rowtype;
  identity_email text;
  identity_first text;
  identity_last text;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(
    proof_payload, proof_signature, 'admin-session-open', member_id::text, member_id
  );
  session_hash := payload ->> 'sessionHash';
  if session_hash is null or session_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid admin session' using errcode = '22023';
  end if;
  account := private.admin_require_active(member_id);
  perms := private.admin_permissions_for(account.role);

  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';

  insert into private.admin_sessions (user_id, token_hash)
  values (member_id, session_hash)
  returning * into new_session;

  select u.email, p.first_name, p.last_name
  into identity_email, identity_first, identity_last
  from public.member_profiles as p
  join auth.users as u on u.id = p.user_id
  where p.user_id = member_id;

  perform private.admin_log(member_id, 'session-open', 'session', new_session.id::text, 'success',
    jsonb_build_object('role', account.role));

  return jsonb_build_object(
    'sessionId', new_session.id,
    'expiresAt', new_session.expires_at,
    'admin', jsonb_build_object(
      'userId', member_id,
      'email', identity_email,
      'firstName', identity_first,
      'lastName', identity_last,
      'role', account.role,
      'permissions', to_jsonb(perms)
    )
  );
end;
$$;

revoke all on function public.portal_admin_session_open(text, text) from public;
grant execute on function public.portal_admin_session_open(text, text) to authenticated;

create function public.portal_admin_session_close(proof_payload text, proof_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  session_hash text;
  closed_id uuid;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(
    proof_payload, proof_signature, 'admin-session-close', member_id::text, member_id
  );
  session_hash := payload ->> 'sessionHash';
  if session_hash is null or session_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid admin session' using errcode = '22023';
  end if;
  update private.admin_sessions
  set revoked_at = now(), revoked_by = member_id
  where token_hash = session_hash and user_id = member_id and revoked_at is null
  returning id into closed_id;
  if closed_id is not null then
    perform private.admin_log(member_id, 'session-close', 'session', closed_id::text, 'success', '{}'::jsonb);
  end if;
end;
$$;

revoke all on function public.portal_admin_session_close(text, text) from public;
grant execute on function public.portal_admin_session_close(text, text) to authenticated;

create function private.admin_snapshot(
  p_member uuid, p_session uuid, p_role text, p_perms text[]
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  can_dashboard boolean := 'dashboard.view' = any(p_perms);
  can_members boolean := 'members.view' = any(p_perms);
  can_applications boolean := 'applications.view' = any(p_perms);
  can_pdhf boolean := 'pdhf.view' = any(p_perms);
  can_network boolean := 'network.view' = any(p_perms);
  can_ecosystem boolean := 'ecosystem.view' = any(p_perms);
  can_formations boolean := 'formations.view' = any(p_perms);
  can_projects boolean := 'projects.view' = any(p_perms);
  can_finance boolean := 'finance.view' = any(p_perms);
  can_ai boolean := 'ai.view' = any(p_perms);
  can_security boolean := 'security.view' = any(p_perms);
  can_admins boolean := 'admins.view' = any(p_perms);
  can_settings boolean := 'settings.view' = any(p_perms);
  can_audit boolean := 'audit.view' = any(p_perms);
  identity_email text;
  identity_first text;
  identity_last text;
  session_expires timestamptz;
  members_json jsonb := '[]'::jsonb;
  applications_json jsonb := '[]'::jsonb;
  network_json jsonb := '[]'::jsonb;
  edges_json jsonb := '[]'::jsonb;
  ecosystem_json jsonb := '[]'::jsonb;
  learning_json jsonb;
  projects_json jsonb := '[]'::jsonb;
  finance_json jsonb;
  ai_json jsonb;
  admins_json jsonb := '[]'::jsonb;
  sessions_json jsonb := '[]'::jsonb;
  audit_json jsonb := '[]'::jsonb;
  settings_json jsonb;
  dashboard_json jsonb;
  kpis_json jsonb;
  evolution_json jsonb := '[]'::jsonb;
  geography_json jsonb := '[]'::jsonb;
  grades_json jsonb := '[]'::jsonb;
  funnel_json jsonb := '{}'::jsonb;
  activity_json jsonb := '[]'::jsonb;
  alerts_json jsonb := '[]'::jsonb;
  ecosystem_dashboard jsonb := '[]'::jsonb;
  total_members int := 0;
  active_members int := 0;
  suspended_members int := 0;
  pending_applications int := 0;
  accepted_applications int := 0;
  refused_applications int := 0;
  total_applications int := 0;
  total_projects int := 0;
  portal_is_open boolean;
  terms_v text;
  privacy_v text;
  terms_u text;
  privacy_u text;
  denied_recent int := 0;
  overdue_tasks int := 0;
  overdue_milestones int := 0;
  stage_count int := 0;
begin
  select u.email, p.first_name, p.last_name
  into identity_email, identity_first, identity_last
  from public.member_profiles as p
  join auth.users as u on u.id = p.user_id
  where p.user_id = p_member;

  select expires_at into session_expires
  from private.admin_sessions where id = p_session;

  select count(*)::int,
    (count(*) filter (where suspended_at is null))::int,
    (count(*) filter (where suspended_at is not null))::int
  into total_members, active_members, suspended_members
  from public.member_profiles;

  select count(*)::int,
    (count(*) filter (where status in ('soumise', 'en_cours')))::int,
    (count(*) filter (where status = 'acceptee'))::int,
    (count(*) filter (where status = 'refusee'))::int
  into total_applications, pending_applications, accepted_applications, refused_applications
  from public.pdhf_applications;

  select count(*)::int into total_projects from private.workspace_projects;
  select count(*)::int into stage_count from private.workspace_stages;

  if can_members then
    select coalesce(jsonb_agg(x.item order by x.created_at desc), '[]'::jsonb) into members_json
    from (
      select p.created_at,
        jsonb_build_object(
          'userId', p.user_id,
          'humanetId', p.humanet_id,
          'firstName', p.first_name,
          'lastName', p.last_name,
          'email', u.email,
          'birthDate', p.birth_date,
          'country', p.country,
          'city', p.city,
          'phone', p.phone,
          'createdAt', p.created_at,
          'suspendedAt', p.suspended_at,
          'emailConfirmedAt', u.email_confirmed_at,
          'lastSignInAt', u.last_sign_in_at,
          'applicationStatus', a.status,
          'applicationSubmittedAt', a.submitted_at,
          'grade', g.data ->> 'grade',
          'badges', g.data -> 'badges',
          'access', coalesce((
            select jsonb_agg(x.portal order by x.portal)
            from private.workspace_access as x where x.user_id = p.user_id
          ), '[]'::jsonb),
          'stages', coalesce((
            select jsonb_agg(s.stage order by s.stage)
            from private.workspace_stages as s where s.user_id = p.user_id
          ), '[]'::jsonb),
          'projectsCount', (
            select count(*)::int from private.workspace_projects as wp where wp.owner_id = p.user_id
          ),
          'directCount', (
            select count(*)::int from private.member_network as mn2 where mn2.sponsor_id = p.user_id
          ),
          'sponsor', (
            select jsonb_build_object(
              'userId', sp.user_id, 'humanetId', sp.humanet_id,
              'firstName', sp.first_name, 'lastName', sp.last_name
            )
            from private.member_network as mn
            join public.member_profiles as sp on sp.user_id = mn.sponsor_id
            where mn.user_id = p.user_id
          )
        ) as item
      from public.member_profiles as p
      join auth.users as u on u.id = p.user_id
      left join public.pdhf_applications as a on a.user_id = p.user_id
      cross join lateral (
        select private.member_grade_and_badges(p.user_id) as data
      ) as g
    ) as x;
  end if;

  if can_applications then
    select coalesce(jsonb_agg(x.item order by x.submitted_at desc), '[]'::jsonb) into applications_json
    from (
      select a.submitted_at,
        jsonb_build_object(
          'id', a.id,
          'userId', a.user_id,
          'humanetId', p.humanet_id,
          'firstName', p.first_name,
          'lastName', p.last_name,
          'email', u.email,
          'birthDate', p.birth_date,
          'country', p.country,
          'city', p.city,
          'phone', p.phone,
          'status', a.status,
          'submittedAt', a.submitted_at,
          'access', coalesce((
            select jsonb_agg(x.portal order by x.portal)
            from private.workspace_access as x where x.user_id = a.user_id
          ), '[]'::jsonb),
          'stages', coalesce((
            select jsonb_agg(s.stage order by s.stage)
            from private.workspace_stages as s where s.user_id = a.user_id
          ), '[]'::jsonb),
          'notes', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', n.id, 'body', n.body, 'createdAt', n.created_at,
              'authorName', coalesce(ap.first_name || ' ' || ap.last_name, 'Administration')
            ) order by n.created_at desc)
            from private.application_notes as n
            left join public.member_profiles as ap on ap.user_id = n.author_id
            where n.application_id = a.id
          ), '[]'::jsonb),
          'history', coalesce((
            select jsonb_agg(jsonb_build_object(
              'previousStatus', h.previous_status,
              'newStatus', h.new_status,
              'changedAt', h.changed_at
            ) order by h.changed_at)
            from private.application_status_history as h
            where h.application_id = a.id
          ), '[]'::jsonb)
        ) as item
      from public.pdhf_applications as a
      join public.member_profiles as p on p.user_id = a.user_id
      join auth.users as u on u.id = a.user_id
    ) as x;
  end if;

  if can_network then
    select coalesce(jsonb_agg(jsonb_build_object(
      'userId', p.user_id, 'humanetId', p.humanet_id,
      'firstName', p.first_name, 'lastName', p.last_name,
      'joinedAt', coalesce(mn.joined_at, p.created_at),
      'sponsorUserId', mn.sponsor_id
    ) order by coalesce(mn.joined_at, p.created_at) desc), '[]'::jsonb) into network_json
    from public.member_profiles as p
    left join private.member_network as mn on mn.user_id = p.user_id;

    select coalesce(jsonb_agg(jsonb_build_object(
      'sponsorUserId', mn.sponsor_id, 'memberUserId', mn.user_id, 'joinedAt', mn.joined_at
    ) order by mn.joined_at desc), '[]'::jsonb) into edges_json
    from private.member_network as mn
    where mn.sponsor_id is not null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', x.slug, 'name', x.name, 'configured', x.configured,
    'activity', x.activity, 'note', x.note
  ) order by x.ord), '[]'::jsonb) into ecosystem_json
  from (values
    (1, 'save', 'SAVE',
      to_regprocedure('public.portal_save_snapshot(text,text)') is not null,
      (select count(*)::int from private.save_formations where withdrawn_at is null)
        + (select count(*)::int from private.save_exercises where coalesce(portal, 'save') = 'save' and withdrawn_at is null)
        + (select count(*)::int from private.workspace_resources where portal = 'save' and withdrawn_at is null),
      'Formation théorique et ressources SAVE.'),
    (2, 'lifebank', 'LIFEBANK',
      to_regclass('private.lifebank_accounts') is not null,
      0,
      'Services financiers LIFEBANK.'),
    (3, 'copro-ai', 'COPRO-HI',
      to_regprocedure('public.portal_copro_permissions(text,text)') is not null
        or to_regclass('private.workspace_projects') is not null,
      (select count(*)::int from private.workspace_projects),
      'Projets et accompagnement COPRO-HI.'),
    (4, 'aw-plus', 'AW+',
      to_regprocedure('public.portal_aw_snapshot(text,text)') is not null,
      (select count(*)::int from private.aw_requests),
      'Demandes de conception architecturale AW+.'),
    (5, 'sci-di', 'SCI-DI',
      to_regprocedure('public.portal_scidi_snapshot(text,text)') is not null,
      (select count(*)::int from private.save_exercises where portal = 'sci-di' and withdrawn_at is null)
        + (select count(*)::int from private.workspace_resources where portal = 'sci-di' and withdrawn_at is null),
      'Exercices et ressources SCI-DI.'),
    (6, 'idr', 'IDR',
      to_regprocedure('public.portal_idr_snapshot(text,text)') is not null,
      (select count(*)::int from private.idr_requests),
      'Demandes de finalisation IDR.'),
    (7, 'frt', 'FRT',
      to_regprocedure('public.portal_frt_snapshot(text,text)') is not null,
      (select count(*)::int from private.frt_proposals),
      'Propositions et partenariats FRT.'),
    (8, 'h-trade', 'H+ TRADE',
      to_regclass('private.h_trade_transactions') is not null,
      0,
      'Suivi financier H+ TRADE.'),
    (9, 'htel', 'HTEL',
      to_regclass('private.htel_subscriptions') is not null,
      0,
      'Services de télécommunication HTEL.')
  ) as x(ord, slug, name, configured, activity, note);

  if can_ecosystem then
    ecosystem_dashboard := ecosystem_json;
  else
    ecosystem_dashboard := '[]'::jsonb;
    ecosystem_json := '[]'::jsonb;
  end if;

  learning_json := case when can_formations then jsonb_build_object(
    'formations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'title', f.title, 'description', f.description,
        'courseBody', f.course_body, 'publishedAt', f.published_at, 'withdrawnAt', f.withdrawn_at,
        'enrolledCount', (
          select count(*)::int from private.save_enrollments as e where e.formation_id = f.id
        )
      ) order by f.published_at desc, f.id)
      from private.save_formations as f
    ), '[]'::jsonb),
    'enrollmentsCount', (select count(*)::int from private.save_enrollments),
    'exercises', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'portal', coalesce(e.portal, 'save'), 'exerciseType', e.exercise_type,
        'title', e.title, 'publishedAt', e.published_at, 'withdrawnAt', e.withdrawn_at,
        'submissionsCount', (
          select count(*)::int from private.save_submissions as s where s.exercise_id = e.id
        ),
        'evaluationsCount', (
          select count(*)::int from private.save_evaluations as ev
          join private.save_submissions as s on s.id = ev.submission_id
          where s.exercise_id = e.id
        )
      ) order by e.published_at desc, e.id)
      from private.save_exercises as e
    ), '[]'::jsonb),
    'resources', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'portal', r.portal, 'title', r.title, 'body', r.body,
        'publishedAt', r.published_at, 'withdrawnAt', r.withdrawn_at
      ) order by r.published_at desc, r.id)
      from private.workspace_resources as r
    ), '[]'::jsonb),
    'announcements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', n.id, 'title', n.title, 'body', n.body,
        'publishedAt', n.published_at, 'withdrawnAt', n.withdrawn_at
      ) order by n.published_at desc, n.id)
      from private.workspace_announcements as n
    ), '[]'::jsonb)
  ) else null end;

  if can_projects then
    select coalesce(jsonb_agg(x.item order by x.updated_at desc), '[]'::jsonb) into projects_json
    from (
      select p.updated_at,
        jsonb_build_object(
          'id', p.id,
          'title', p.title,
          'category', p.category,
          'description', p.description,
          'objectives', p.objectives,
          'createdAt', p.created_at,
          'updatedAt', p.updated_at,
          'owner', jsonb_build_object(
            'userId', m.user_id, 'humanetId', m.humanet_id,
            'firstName', m.first_name, 'lastName', m.last_name
          ),
          'tasksTotal', (
            select count(*)::int from private.workspace_tasks as t where t.project_id = p.id
          ),
          'tasksDone', (
            select count(*)::int from private.workspace_tasks as t where t.project_id = p.id and t.completed
          ),
          'milestones', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', ms.id, 'title', ms.title, 'dueDate', ms.due_date, 'status', ms.status
            ) order by ms.created_at)
            from private.workspace_milestones as ms where ms.project_id = p.id
          ), '[]'::jsonb)
        ) as item
      from private.workspace_projects as p
      join public.member_profiles as m on m.user_id = p.owner_id
    ) as x;
  end if;

  finance_json := case when can_finance then jsonb_build_object(
    'configured', (
      to_regclass('private.finance_transactions') is not null
      or to_regclass('private.finance_commissions') is not null
      or to_regclass('private.transactions') is not null
    ),
    'transactions', '[]'::jsonb,
    'commissions', '[]'::jsonb,
    'reason', 'Aucun service de transactions, de commissions ou de paiements n’est configuré.'
  ) else null end;

  ai_json := case when can_ai then jsonb_build_object(
    'configured', false,
    'reason', 'Aucun service d’intelligence artificielle n’est configuré.'
  ) else null end;

  if can_admins then
    select coalesce(jsonb_agg(jsonb_build_object(
      'userId', aa.user_id, 'email', u.email,
      'firstName', p.first_name, 'lastName', p.last_name,
      'role', aa.role, 'active', aa.is_active,
      'createdAt', aa.created_at, 'updatedAt', aa.updated_at,
      'lastLoginAt', (
        select max(s.created_at) from private.admin_sessions as s where s.user_id = aa.user_id
      )
    ) order by aa.created_at), '[]'::jsonb) into admins_json
    from private.admin_accounts as aa
    join public.member_profiles as p on p.user_id = aa.user_id
    join auth.users as u on u.id = aa.user_id;
  end if;

  if can_security then
    select coalesce(jsonb_agg(x.item order by x.created_at desc), '[]'::jsonb) into sessions_json
    from (
      select s.created_at,
        jsonb_build_object(
          'id', s.id, 'userId', s.user_id, 'email', u.email,
          'name', p.first_name || ' ' || p.last_name,
          'createdAt', s.created_at, 'lastSeenAt', s.last_seen_at,
          'expiresAt', s.expires_at, 'revokedAt', s.revoked_at,
          'current', (s.id = p_session)
        ) as item
      from private.admin_sessions as s
      join public.member_profiles as p on p.user_id = s.user_id
      join auth.users as u on u.id = s.user_id
      order by s.created_at desc
      limit 100
    ) as x;

    select count(*)::int into denied_recent
    from private.admin_audit
    where outcome = 'denied' and occurred_at > now() - interval '7 days';
  end if;

  if can_audit then
    select coalesce(jsonb_agg(x.item order by x.occurred_at desc), '[]'::jsonb) into audit_json
    from (
      select a.occurred_at,
        jsonb_build_object(
          'id', a.id, 'action', a.action, 'resourceType', a.resource_type,
          'resourceId', a.resource_id, 'outcome', a.outcome, 'details', a.details,
          'occurredAt', a.occurred_at,
          'actorName', coalesce(ap.first_name || ' ' || ap.last_name, 'Système'),
          'actorEmail', au.email
        ) as item
      from private.admin_audit as a
      left join public.member_profiles as ap on ap.user_id = a.actor_id
      left join auth.users as au on au.id = a.actor_id
      order by a.occurred_at desc
      limit 200
    ) as x;
  end if;

  select s.is_open, s.terms_version, s.privacy_version, s.terms_url, s.privacy_url
  into portal_is_open, terms_v, privacy_v, terms_u, privacy_u
  from private.portal_settings as s where s.singleton;

  if can_settings then
    settings_json := jsonb_build_object(
      'portalOpen', coalesce(portal_is_open, false),
      'termsVersion', terms_v,
      'privacyVersion', privacy_v,
      'termsUrl', terms_u,
      'privacyUrl', privacy_u,
      'signingKeyConfigured', exists (
        select 1 from private.portal_settings
        where singleton and signing_secret is not null and octet_length(signing_secret) = 32
      ),
      'mfaConfigured', false,
      'notificationsConfigured', false,
      'reportAutomationConfigured', false
    );
  end if;

  if can_dashboard then
    if can_members or can_applications or can_projects then
      select coalesce(jsonb_agg(jsonb_build_object(
        'month', to_char(m.month, 'YYYY-MM'),
        'members', case when can_members then coalesce(mc.cnt, 0) else null end,
        'applications', case when can_applications then coalesce(ac.cnt, 0) else null end,
        'projects', case when can_projects then coalesce(pc.cnt, 0) else null end
      ) order by m.month), '[]'::jsonb) into evolution_json
      from generate_series(
        date_trunc('month', now()) - interval '11 months',
        date_trunc('month', now()),
        interval '1 month'
      ) as m(month)
      left join lateral (
        select count(*)::int as cnt from public.member_profiles as p
        where date_trunc('month', p.created_at) = m.month
      ) as mc on true
      left join lateral (
        select count(*)::int as cnt from public.pdhf_applications as a
        where date_trunc('month', a.submitted_at) = m.month
      ) as ac on true
      left join lateral (
        select count(*)::int as cnt from private.workspace_projects as wp
        where date_trunc('month', wp.created_at) = m.month
      ) as pc on true;
    end if;

    if can_members then
      select coalesce(jsonb_agg(jsonb_build_object('country', g.country, 'count', g.cnt) order by g.cnt desc, g.country), '[]'::jsonb)
      into geography_json
      from (
        select p.country, count(*)::int as cnt
        from public.member_profiles as p group by p.country
      ) as g;

      select coalesce(jsonb_agg(jsonb_build_object('grade', g.grade, 'count', g.cnt) order by g.cnt desc, g.grade), '[]'::jsonb)
      into grades_json
      from (
        select private.member_grade_and_badges(p.user_id) ->> 'grade' as grade, count(*)::int as cnt
        from public.member_profiles as p group by 1
      ) as g;
    end if;

    funnel_json := jsonb_build_object(
      'members', case when can_members then total_members else null end,
      'applications', case when can_applications then total_applications else null end,
      'pending', case when can_applications then pending_applications else null end,
      'accepted', case when can_applications then accepted_applications else null end,
      'refused', case when can_applications then refused_applications else null end,
      'stages', case when can_pdhf then stage_count else null end
    );

    kpis_json := jsonb_build_object(
      'membersTotal', case when can_members then total_members else null end,
      'membersActive', case when can_members then active_members else null end,
      'membersSuspended', case when can_members then suspended_members else null end,
      'applicationsPending', case when can_applications then pending_applications else null end,
      'pdhfParticipants', case when can_applications then accepted_applications else null end,
      'projectsTotal', case when can_projects then total_projects else null end
    );

    select coalesce(jsonb_agg(x.item order by x.at desc), '[]'::jsonb) into activity_json
    from (
      select p.created_at as at,
        jsonb_build_object(
          'id', 'member-' || p.user_id, 'type', 'member', 'date', p.created_at,
          'title', 'Nouvelle inscription : ' || p.first_name || ' ' || p.last_name,
          'detail', 'Membre ' || p.humanet_id, 'view', 'membres'
        ) as item
      from public.member_profiles as p
      where can_members
      union all
      select a.submitted_at,
        jsonb_build_object(
          'id', 'application-' || a.id, 'type', 'application', 'date', a.submitted_at,
          'title', 'Candidature PDHF déposée : ' || p.first_name || ' ' || p.last_name,
          'detail', 'Statut : ' || a.status, 'view', 'candidatures'
        )
      from public.pdhf_applications as a
      join public.member_profiles as p on p.user_id = a.user_id
      where can_applications
      union all
      select h.changed_at,
        jsonb_build_object(
          'id', 'status-' || h.id, 'type', 'decision', 'date', h.changed_at,
          'title', 'Statut de candidature modifié',
          'detail', coalesce(p.first_name || ' ' || p.last_name, 'Membre') || ' · '
            || coalesce(h.previous_status, '—') || ' → ' || h.new_status,
          'view', 'candidatures'
        )
      from private.application_status_history as h
      left join public.pdhf_applications as a on a.id = h.application_id
      left join public.member_profiles as p on p.user_id = a.user_id
      where can_applications
      union all
      select wp.created_at,
        jsonb_build_object(
          'id', 'project-' || wp.id, 'type', 'project', 'date', wp.created_at,
          'title', 'Projet enregistré : ' || wp.title,
          'detail', p.first_name || ' ' || p.last_name, 'view', 'projets'
        )
      from private.workspace_projects as wp
      join public.member_profiles as p on p.user_id = wp.owner_id
      where can_projects
      union all
      select ws.validated_at,
        jsonb_build_object(
          'id', 'stage-' || ws.user_id || '-' || ws.stage, 'type', 'program',
          'date', ws.validated_at,
          'title', 'Étape PDHF ' || ws.stage || ' validée',
          'detail', p.first_name || ' ' || p.last_name, 'view', 'pdhf'
        )
      from private.workspace_stages as ws
      join public.member_profiles as p on p.user_id = ws.user_id
      where can_pdhf
      union all
      select f.published_at,
        jsonb_build_object(
          'id', 'formation-' || f.id, 'type', 'learning', 'date', f.published_at,
          'title', 'Formation publiée : ' || f.title, 'detail', 'SAVE', 'view', 'formations'
        )
      from private.save_formations as f
      where can_formations
      union all
      select r.published_at,
        jsonb_build_object(
          'id', 'resource-' || r.id, 'type', 'learning', 'date', r.published_at,
          'title', 'Ressource publiée : ' || r.title,
          'detail', upper(r.portal), 'view', 'formations'
        )
      from private.workspace_resources as r
      where can_formations
      union all
      select n.published_at,
        jsonb_build_object(
          'id', 'announcement-' || n.id, 'type', 'learning', 'date', n.published_at,
          'title', 'Annonce publiée : ' || n.title, 'detail', 'Communication', 'view', 'formations'
        )
      from private.workspace_announcements as n
      where can_formations
      union all
      select ad.occurred_at,
        jsonb_build_object(
          'id', 'audit-' || ad.id, 'type', 'system', 'date', ad.occurred_at,
          'title', 'Action d’administration : ' || ad.action,
          'detail', coalesce(ap.first_name || ' ' || ap.last_name, 'Administration') || ' · ' || ad.outcome,
          'view', 'journaux'
        )
      from private.admin_audit as ad
      left join public.member_profiles as ap on ap.user_id = ad.actor_id
      where can_audit
      order by at desc
      limit 80
    ) as x;

    alerts_json := '[]'::jsonb;
    if can_applications and pending_applications > 0 then
      alerts_json := alerts_json || jsonb_build_array(jsonb_build_object(
        'id', 'pending-applications', 'severity', 'warning',
        'title', pending_applications || ' candidature' || case when pending_applications > 1 then 's' else '' end || ' en attente',
        'detail', 'Des dossiers attendent une décision ou une étude.',
        'view', 'candidatures', 'count', pending_applications
      ));
    end if;
    if can_security and denied_recent > 0 then
      alerts_json := alerts_json || jsonb_build_array(jsonb_build_object(
        'id', 'security-denied', 'severity', 'critical',
        'title', denied_recent || ' accès refusé' || case when denied_recent > 1 then 's' else '' end || ' récemment',
        'detail', 'Tentatives d’accès non autorisées enregistrées sur 7 jours.',
        'view', 'securite', 'count', denied_recent
      ));
    end if;
    if can_projects then
      select count(*)::int into overdue_tasks
      from private.workspace_tasks
      where not completed and due_date is not null and due_date < current_date;
      if overdue_tasks > 0 then
        alerts_json := alerts_json || jsonb_build_array(jsonb_build_object(
          'id', 'overdue-tasks', 'severity', 'warning',
          'title', overdue_tasks || ' tâche' || case when overdue_tasks > 1 then 's' else '' end || ' en retard',
          'detail', 'Des tâches de projet ont dépassé leur échéance.',
          'view', 'projets', 'count', overdue_tasks
        ));
      end if;
      select count(*)::int into overdue_milestones
      from private.workspace_milestones
      where due_date is not null and due_date < current_date
        and lower(coalesce(status, '')) not in ('termine', 'terminé', 'completed', 'done', 'clos');
      if overdue_milestones > 0 then
        alerts_json := alerts_json || jsonb_build_array(jsonb_build_object(
          'id', 'overdue-milestones', 'severity', 'warning',
          'title', overdue_milestones || ' jalon' || case when overdue_milestones > 1 then 's' else '' end || ' en retard',
          'detail', 'Des jalons de projet ont dépassé leur échéance.',
          'view', 'projets', 'count', overdue_milestones
        ));
      end if;
    end if;
    if can_settings and portal_is_open is distinct from true then
      alerts_json := alerts_json || jsonb_build_array(jsonb_build_object(
        'id', 'portal-closed', 'severity', 'critical',
        'title', 'Portail membre fermé',
        'detail', 'Les inscriptions et l’accès membre sont actuellement fermés.',
        'view', 'parametres'
      ));
    end if;

    dashboard_json := jsonb_build_object(
      'kpis', kpis_json,
      'evolution', evolution_json,
      'geography', geography_json,
      'grades', grades_json,
      'funnel', funnel_json,
      'activity', activity_json,
      'alerts', alerts_json,
      'ecosystem', ecosystem_dashboard
    );
  else
    dashboard_json := null;
  end if;

  return jsonb_build_object(
    'generatedAt', now(),
    'admin', jsonb_build_object(
      'userId', p_member,
      'email', identity_email,
      'firstName', identity_first,
      'lastName', identity_last,
      'role', p_role,
      'permissions', to_jsonb(p_perms),
      'sessionId', p_session,
      'sessionExpiresAt', session_expires
    ),
    'dashboard', dashboard_json,
    'members', members_json,
    'applications', applications_json,
    'network', jsonb_build_object('members', network_json, 'edges', edges_json),
    'ecosystem', ecosystem_json,
    'learning', learning_json,
    'projects', projects_json,
    'finance', finance_json,
    'ai', ai_json,
    'admins', admins_json,
    'sessions', sessions_json,
    'audit', audit_json,
    'settings', settings_json
  );
end;
$$;

revoke all on function private.admin_snapshot(uuid, uuid, text, text[]) from public;

create function public.portal_admin_snapshot(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  session_hash text;
  session_id_value uuid;
  admin_role text;
  admin_perms text[];
  result jsonb;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(
    proof_payload, proof_signature, 'admin-snapshot', member_id::text, member_id
  );
  session_hash := payload ->> 'sessionHash';
  select r.session_id, r.role, r.permissions
  into session_id_value, admin_role, admin_perms
  from private.admin_require_session(member_id, session_hash, null) as r;

  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';

  result := private.admin_snapshot(member_id, session_id_value, admin_role, admin_perms);
  return result;
end;
$$;

revoke all on function public.portal_admin_snapshot(text, text) from public;
grant execute on function public.portal_admin_snapshot(text, text) to authenticated;

create function public.portal_admin_command(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  session_hash text;
  session_id_value uuid;
  admin_role text;
  admin_perms text[];
  command text;
  target_id uuid;
  target_email text;
  app_id uuid;
  portal_arg text;
  status_arg text;
  stage_arg smallint;
  item_id uuid;
  changed int;
  details jsonb := '{}'::jsonb;
  resource_id_arg uuid;
  announcement_id_arg uuid;
  session_id_arg uuid;
  new_role text;
  new_active boolean;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  if proof_payload is null or octet_length(proof_payload) > 8192 then
    raise exception 'Admin action is not authorized' using errcode = '42501';
  end if;
  payload := proof_payload::jsonb;
  command := payload ->> 'operation';
  if command is null or command not in (
    'admin-member-suspend', 'admin-member-reactivate',
    'admin-application-status', 'admin-application-note',
    'admin-access-change', 'admin-stage-change',
    'admin-resource-publish', 'admin-resource-withdraw',
    'admin-announcement-publish', 'admin-announcement-withdraw',
    'admin-grant', 'admin-update', 'admin-session-revoke'
  ) then
    raise exception 'Admin action is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, command, member_id::text, member_id);
  session_hash := payload ->> 'sessionHash';
  select r.session_id, r.role, r.permissions
  into session_id_value, admin_role, admin_perms
  from private.admin_require_session(member_id, session_hash, null) as r;

  if command in ('admin-member-suspend', 'admin-member-reactivate') then
    if not ('members.manage' = any(admin_perms)) then
      perform private.admin_log(member_id, command, 'member', payload ->> 'userId', 'denied', jsonb_build_object('permission', 'members.manage'));
      raise exception 'Permission is not authorized' using errcode = '42501';
    end if;
    target_id := (payload ->> 'userId')::uuid;
    if target_id = member_id then
      raise exception 'Vous ne pouvez pas modifier le statut de votre propre compte.' using errcode = '22023';
    end if;
    if command = 'admin-member-suspend' then
      update public.member_profiles
      set suspended_at = now(), suspended_by = member_id
      where user_id = target_id and suspended_at is null;
      get diagnostics changed = row_count;
      if changed = 0 then
        if not exists (select 1 from public.member_profiles where user_id = target_id) then
          raise exception 'Membre introuvable.' using errcode = '22023';
        end if;
      end if;
      details := jsonb_build_object('suspended', true);
      if payload ? 'reason' and length(btrim(payload ->> 'reason')) > 0 then
        details := details || jsonb_build_object('reason', left(btrim(payload ->> 'reason'), 300));
      end if;
    else
      update public.member_profiles
      set suspended_at = null, suspended_by = null
      where user_id = target_id and suspended_at is not null;
      get diagnostics changed = row_count;
      if changed = 0 then
        if not exists (select 1 from public.member_profiles where user_id = target_id) then
          raise exception 'Membre introuvable.' using errcode = '22023';
        end if;
      end if;
      details := jsonb_build_object('suspended', false);
    end if;
    update private.admin_sessions set revoked_at = now(), revoked_by = member_id
    where user_id = target_id and revoked_at is null and command = 'admin-member-suspend';

  elsif command = 'admin-application-status' then
    if not ('applications.manage' = any(admin_perms)) then
      perform private.admin_log(member_id, command, 'application', payload ->> 'userId', 'denied', jsonb_build_object('permission', 'applications.manage'));
      raise exception 'Permission is not authorized' using errcode = '42501';
    end if;
    target_id := (payload ->> 'userId')::uuid;
    status_arg := payload ->> 'status';
    if status_arg not in ('soumise', 'en_cours', 'acceptee', 'refusee') then
      raise exception 'Statut de candidature invalide.' using errcode = '22023';
    end if;
    update public.pdhf_applications set status = status_arg where user_id = target_id;
    if not found then
      raise exception 'Candidature introuvable.' using errcode = '22023';
    end if;
    details := jsonb_build_object('status', status_arg);
    item_id := target_id;

  elsif command = 'admin-application-note' then
    if not ('applications.manage' = any(admin_perms)) then
      perform private.admin_log(member_id, command, 'application', payload ->> 'userId', 'denied', jsonb_build_object('permission', 'applications.manage'));
      raise exception 'Permission is not authorized' using errcode = '42501';
    end if;
    target_id := (payload ->> 'userId')::uuid;
    if payload ->> 'body' is null or length(btrim(payload ->> 'body')) not between 1 and 1500 then
      raise exception 'La note interne doit contenir entre 1 et 1500 caractères.' using errcode = '22023';
    end if;
    select id into app_id from public.pdhf_applications where user_id = target_id;
    if app_id is null then
      raise exception 'Candidature introuvable.' using errcode = '22023';
    end if;
    insert into private.application_notes (application_id, author_id, body)
    values (app_id, member_id, btrim(payload ->> 'body'))
    returning id into item_id;
    details := jsonb_build_object('applicationId', app_id);

  elsif command = 'admin-access-change' then
    if not ('ecosystem.manage' = any(admin_perms)) then
      perform private.admin_log(member_id, command, 'access', payload ->> 'userId', 'denied', jsonb_build_object('permission', 'ecosystem.manage'));
      raise exception 'Permission is not authorized' using errcode = '42501';
    end if;
    target_id := (payload ->> 'userId')::uuid;
    portal_arg := payload ->> 'portal';
    if portal_arg not in ('save', 'sci-di', 'copro-ai')
      or jsonb_typeof(payload -> 'granted') is distinct from 'boolean' then
      raise exception 'Accès au portail invalide.' using errcode = '22023';
    end if;
    if not exists (select 1 from public.member_profiles where user_id = target_id) then
      raise exception 'Membre introuvable.' using errcode = '22023';
    end if;
    if (payload ->> 'granted')::boolean then
      insert into private.workspace_access (user_id, portal, granted_by)
      values (target_id, portal_arg, member_id)
      on conflict (user_id, portal) do nothing;
    else
      delete from private.workspace_access where user_id = target_id and portal = portal_arg;
    end if;
    details := jsonb_build_object('portal', portal_arg, 'granted', payload -> 'granted');

  elsif command = 'admin-stage-change' then
    if not ('pdhf.manage' = any(admin_perms)) then
      perform private.admin_log(member_id, command, 'stage', payload ->> 'userId', 'denied', jsonb_build_object('permission', 'pdhf.manage'));
      raise exception 'Permission is not authorized' using errcode = '42501';
    end if;
    target_id := (payload ->> 'userId')::uuid;
    if jsonb_typeof(payload -> 'stage') is distinct from 'number'
      or (payload ->> 'stage') !~ '^(?:[1-9]|1[01])$'
      or jsonb_typeof(payload -> 'validated') is distinct from 'boolean' then
      raise exception 'Étape PDHF invalide.' using errcode = '22023';
    end if;
    if not exists (select 1 from public.member_profiles where user_id = target_id) then
      raise exception 'Membre introuvable.' using errcode = '22023';
    end if;
    stage_arg := (payload ->> 'stage')::smallint;
    if (payload ->> 'validated')::boolean then
      insert into private.workspace_stages (user_id, stage, validated_by)
      values (target_id, stage_arg, member_id)
      on conflict (user_id, stage) do nothing;
    else
      delete from private.workspace_stages where user_id = target_id and stage = stage_arg;
    end if;
    details := jsonb_build_object('stage', stage_arg, 'validated', payload -> 'validated');

  elsif command in ('admin-resource-publish', 'admin-announcement-publish') then
    if not ('formations.manage' = any(admin_perms)) then
      perform private.admin_log(member_id, command, 'content', null, 'denied', jsonb_build_object('permission', 'formations.manage'));
      raise exception 'Permission is not authorized' using errcode = '42501';
    end if;
    if payload ->> 'title' is null or length(btrim(payload ->> 'title')) not between 1 and 160
      or payload ->> 'body' is null or length(btrim(payload ->> 'body')) not between 1 and 1500 then
      raise exception 'Le titre (1 à 160 caractères) et le texte (1 à 1500 caractères) sont requis.' using errcode = '22023';
    end if;
    if command = 'admin-resource-publish' then
      portal_arg := payload ->> 'portal';
      if portal_arg not in ('save', 'sci-di') then
        raise exception 'Portail de ressource invalide.' using errcode = '22023';
      end if;
      insert into private.workspace_resources (portal, title, body, published_by)
      values (portal_arg, btrim(payload ->> 'title'), btrim(payload ->> 'body'), member_id)
      returning id into item_id;
      details := jsonb_build_object('portal', portal_arg);
    else
      insert into private.workspace_announcements (title, body, published_by)
      values (btrim(payload ->> 'title'), btrim(payload ->> 'body'), member_id)
      returning id into item_id;
      details := jsonb_build_object('portal', 'announcement');
    end if;

  elsif command = 'admin-resource-withdraw' then
    if not ('formations.manage' = any(admin_perms)) then
      perform private.admin_log(member_id, command, 'content', payload ->> 'resourceId', 'denied', jsonb_build_object('permission', 'formations.manage'));
      raise exception 'Permission is not authorized' using errcode = '42501';
    end if;
    resource_id_arg := (payload ->> 'resourceId')::uuid;
    update private.workspace_resources set withdrawn_at = now()
    where id = resource_id_arg and withdrawn_at is null
    returning id into item_id;
    if item_id is null then
      raise exception 'Ressource introuvable ou déjà retirée.' using errcode = '22023';
    end if;
    details := jsonb_build_object('resourceId', resource_id_arg);

  elsif command = 'admin-announcement-withdraw' then
    if not ('formations.manage' = any(admin_perms)) then
      perform private.admin_log(member_id, command, 'content', payload ->> 'announcementId', 'denied', jsonb_build_object('permission', 'formations.manage'));
      raise exception 'Permission is not authorized' using errcode = '42501';
    end if;
    announcement_id_arg := (payload ->> 'announcementId')::uuid;
    update private.workspace_announcements set withdrawn_at = now()
    where id = announcement_id_arg and withdrawn_at is null
    returning id into item_id;
    if item_id is null then
      raise exception 'Annonce introuvable ou déjà retirée.' using errcode = '22023';
    end if;
    details := jsonb_build_object('announcementId', announcement_id_arg);

  elsif command = 'admin-grant' then
    if not ('admins.manage' = any(admin_perms)) then
      perform private.admin_log(member_id, command, 'admin', payload ->> 'email', 'denied', jsonb_build_object('permission', 'admins.manage'));
      raise exception 'Permission is not authorized' using errcode = '42501';
    end if;
    target_email := lower(btrim(coalesce(payload ->> 'email', '')));
    new_role := payload ->> 'role';
    if new_role not in (
      'super_admin', 'admin_general', 'admin_pdhf', 'admin_finance',
      'manager_members', 'manager_formations', 'manager_projects',
      'manager_portal', 'support'
    ) then
      raise exception 'Rôle administrateur invalide.' using errcode = '22023';
    end if;
    select u.id into target_id
    from auth.users as u
    join public.member_profiles as p on p.user_id = u.id
    where lower(u.email) = target_email
      and u.email_confirmed_at is not null
      and p.suspended_at is null;
    if target_id is null then
      raise exception 'Aucun membre actif et confirmé ne correspond à cette adresse.' using errcode = '22023';
    end if;
    if exists (select 1 from private.admin_accounts where user_id = target_id) then
      raise exception 'Ce membre est déjà administrateur.' using errcode = '22023';
    end if;
    insert into private.admin_accounts (user_id, role, granted_by) values (target_id, new_role, member_id);
    details := jsonb_build_object('email', target_email, 'role', new_role);
    item_id := target_id;

  elsif command = 'admin-update' then
    if not ('admins.manage' = any(admin_perms)) then
      perform private.admin_log(member_id, command, 'admin', payload ->> 'userId', 'denied', jsonb_build_object('permission', 'admins.manage'));
      raise exception 'Permission is not authorized' using errcode = '42501';
    end if;
    target_id := (payload ->> 'userId')::uuid;
    if not exists (select 1 from private.admin_accounts where user_id = target_id) then
      raise exception 'Administrateur introuvable.' using errcode = '22023';
    end if;
    new_role := coalesce(payload ->> 'role', (select role from private.admin_accounts where user_id = target_id));
    new_active := coalesce((payload ->> 'active')::boolean, (select is_active from private.admin_accounts where user_id = target_id));
    if new_role not in (
      'super_admin', 'admin_general', 'admin_pdhf', 'admin_finance',
      'manager_members', 'manager_formations', 'manager_projects',
      'manager_portal', 'support'
    ) then
      raise exception 'Rôle administrateur invalide.' using errcode = '22023';
    end if;
    if target_id = member_id and (
      not new_active
      or new_role is distinct from (select role from private.admin_accounts where user_id = target_id)
    ) then
      raise exception 'Vous ne pouvez pas modifier votre propre rôle ni désactiver votre propre compte.' using errcode = '22023';
    end if;
    update private.admin_accounts
    set role = new_role, is_active = new_active, updated_at = now()
    where user_id = target_id;
    if not new_active then
      update private.admin_sessions set revoked_at = now(), revoked_by = member_id
      where user_id = target_id and revoked_at is null;
    end if;
    details := jsonb_build_object('role', new_role, 'active', new_active);
    item_id := target_id;

  else
    if not ('security.manage' = any(admin_perms)) then
      perform private.admin_log(member_id, command, 'session', payload ->> 'sessionId', 'denied', jsonb_build_object('permission', 'security.manage'));
      raise exception 'Permission is not authorized' using errcode = '42501';
    end if;
    session_id_arg := (payload ->> 'sessionId')::uuid;
    update private.admin_sessions set revoked_at = now(), revoked_by = member_id
    where id = session_id_arg and revoked_at is null
    returning id into item_id;
    if item_id is null then
      raise exception 'Session introuvable ou déjà révoquée.' using errcode = '22023';
    end if;
    details := jsonb_build_object('sessionId', session_id_arg);
  end if;

  details := details || jsonb_build_object('operation', command);
  perform private.admin_log(
    member_id, command,
    split_part(command, '-', 2),
    coalesce(item_id::text, target_id::text),
    'success',
    details
  );

  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';
  return jsonb_build_object('message', 'La modification a été enregistrée.');
end;
$$;

revoke all on function public.portal_admin_command(text, text) from public;
grant execute on function public.portal_admin_command(text, text) to authenticated;
