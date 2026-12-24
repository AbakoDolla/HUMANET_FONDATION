create table private.workspace_permissions (
  user_id uuid not null references public.member_profiles (user_id) on delete cascade,
  permission text not null check (permission in ('programme', 'communication')),
  primary key (user_id, permission)
);

create table private.workspace_access (
  user_id uuid not null references public.member_profiles (user_id) on delete cascade,
  portal text not null check (portal in ('save', 'sci-di', 'copro-ai')),
  granted_by uuid references public.member_profiles (user_id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, portal)
);

create table private.workspace_stages (
  user_id uuid not null references public.member_profiles (user_id) on delete cascade,
  stage smallint not null check (stage between 1 and 11),
  validated_by uuid references public.member_profiles (user_id) on delete set null,
  validated_at timestamptz not null default now(),
  primary key (user_id, stage)
);

create table private.workspace_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.member_profiles (user_id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 120),
  category text not null default '' check (length(category) <= 80),
  description text not null check (length(btrim(description)) between 1 and 1000),
  objectives text not null default '' check (length(objectives) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table private.workspace_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references private.workspace_projects (id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 160),
  due_date date,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

create table private.workspace_resources (
  id uuid primary key default gen_random_uuid(),
  portal text not null check (portal in ('save', 'sci-di')),
  title text not null check (length(btrim(title)) between 1 and 160),
  body text not null check (length(btrim(body)) between 1 and 1500),
  published_by uuid references public.member_profiles (user_id) on delete set null,
  published_at timestamptz not null default now(),
  withdrawn_at timestamptz
);

create table private.workspace_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 160),
  body text not null check (length(btrim(body)) between 1 and 1500),
  published_by uuid references public.member_profiles (user_id) on delete set null,
  published_at timestamptz not null default now(),
  withdrawn_at timestamptz
);

create table private.workspace_audit (
  id bigint generated always as identity primary key,
  action text not null,
  actor_id uuid references public.member_profiles (user_id) on delete set null,
  subject_user_id uuid references public.member_profiles (user_id) on delete set null,
  object_id uuid,
  details jsonb not null default '{}'::jsonb,
  database_role text not null default session_user,
  occurred_at timestamptz not null default now()
);

create index portal_proof_uses_used_at_idx on private.portal_proof_uses (used_at);

create function private.workspace_has_permission(permission_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.portal_user_can_apply() and exists (
    select 1 from private.workspace_permissions
    where user_id = auth.uid() and permission = permission_name
  );
$$;

create function private.workspace_has_access(portal_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.portal_user_can_apply() and exists (
    select 1 from private.workspace_access
    where user_id = auth.uid() and portal = portal_name
  );
$$;

revoke all on function private.workspace_has_permission(text) from public;
revoke all on function private.workspace_has_access(text) from public;

create function public.portal_workspace_snapshot(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  can_manage_program boolean;
  can_manage_content boolean;
begin
  if member_id is null or not public.portal_user_can_apply() then
    raise exception 'Workspace access is not authorized' using errcode = '42501';
  end if;
  perform private.consume_portal_proof(proof_payload, proof_signature, 'workspace-read', member_id::text, member_id);
  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';
  can_manage_program := private.workspace_has_permission('programme');
  can_manage_content := private.workspace_has_permission('communication');
  if can_manage_program then
    insert into private.workspace_audit (action, actor_id)
    values ('programme-read', member_id);
  end if;

  return jsonb_build_object(
    'permissions', coalesce((
      select jsonb_agg(permission order by permission)
      from private.workspace_permissions where user_id = member_id
    ), '[]'::jsonb),
    'access', coalesce((
      select jsonb_agg(portal order by portal)
      from private.workspace_access where user_id = member_id
    ), '[]'::jsonb),
    'stages', coalesce((
      select jsonb_agg(stage order by stage)
      from private.workspace_stages where user_id = member_id
    ), '[]'::jsonb),
    'projects', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'title', p.title, 'category', p.category,
        'description', p.description, 'objectives', p.objectives,
        'createdAt', p.created_at, 'updatedAt', p.updated_at,
        'tasks', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', t.id, 'title', t.title, 'dueDate', t.due_date, 'completed', t.completed
          ) order by t.created_at, t.id)
          from private.workspace_tasks as t where t.project_id = p.id
        ), '[]'::jsonb)
      ) order by p.created_at desc, p.id)
      from private.workspace_projects as p
      where p.owner_id = member_id and private.workspace_has_access('copro-ai')
    ), '[]'::jsonb),
    'resources', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'portal', r.portal, 'title', r.title, 'body', r.body, 'publishedAt', r.published_at
      ) order by r.published_at desc, r.id)
      from private.workspace_resources as r
      where r.withdrawn_at is null
        and (can_manage_content or private.workspace_has_access(r.portal))
    ), '[]'::jsonb),
    'announcements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', n.id, 'title', n.title, 'body', n.body, 'publishedAt', n.published_at
      ) order by n.published_at desc, n.id)
      from private.workspace_announcements as n where n.withdrawn_at is null
    ), '[]'::jsonb),
    'applications', case when can_manage_program then coalesce((
      select jsonb_agg(jsonb_build_object(
        'userId', a.user_id, 'humanetId', p.humanet_id,
        'firstName', p.first_name, 'lastName', p.last_name,
        'email', u.email, 'birthDate', p.birth_date,
        'country', p.country, 'city', p.city, 'phone', p.phone,
        'status', a.status, 'submittedAt', a.submitted_at,
        'access', coalesce((
          select jsonb_agg(x.portal order by x.portal)
          from private.workspace_access as x where x.user_id = a.user_id
        ), '[]'::jsonb),
        'stages', coalesce((
          select jsonb_agg(s.stage order by s.stage)
          from private.workspace_stages as s where s.user_id = a.user_id
        ), '[]'::jsonb)
      ) order by a.submitted_at desc, a.id)
      from public.pdhf_applications as a
      join public.member_profiles as p on p.user_id = a.user_id
      join auth.users as u on u.id = a.user_id
    ), '[]'::jsonb) else '[]'::jsonb end,
    'managedProjects', case when can_manage_program then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'title', p.title, 'humanetId', m.humanet_id,
        'firstName', m.first_name, 'lastName', m.last_name, 'updatedAt', p.updated_at
      ) order by p.updated_at desc, p.id)
      from private.workspace_projects as p
      join public.member_profiles as m on m.user_id = p.owner_id
    ), '[]'::jsonb) else '[]'::jsonb end
  );
end;
$$;

revoke all on function public.portal_workspace_snapshot(text, text) from public;
grant execute on function public.portal_workspace_snapshot(text, text) to authenticated;

create function public.portal_workspace_command(proof_payload text, proof_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  command text;
  subject_id uuid;
  item_id uuid;
  changed integer;
  audit_details jsonb := '{}'::jsonb;
begin
  if member_id is null or not public.portal_user_can_apply()
    or proof_payload is null or octet_length(proof_payload) > 8192 then
    raise exception 'Workspace action is not authorized' using errcode = '42501';
  end if;
  payload := proof_payload::jsonb;
  command := payload ->> 'operation';
  if command is null or command not in (
    'project-create', 'project-update', 'task-create', 'task-toggle',
    'application-status', 'access-change', 'stage-change',
    'resource-publish', 'resource-withdraw', 'announcement-publish', 'announcement-withdraw'
  ) then
    raise exception 'Workspace action is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, command, member_id::text, member_id);
  subject_id := member_id;

  if command in ('project-create', 'project-update', 'task-create', 'task-toggle') then
    if not private.workspace_has_access('copro-ai') then
      raise exception 'Project access is not authorized' using errcode = '42501';
    end if;
    if command = 'project-create' then
      insert into private.workspace_projects (owner_id, title, category, description, objectives)
      values (member_id, btrim(payload ->> 'title'), coalesce(btrim(payload ->> 'category'), ''),
        btrim(payload ->> 'description'), coalesce(btrim(payload ->> 'objectives'), ''))
      returning id into item_id;
    elsif command = 'project-update' then
      update private.workspace_projects
      set title = btrim(payload ->> 'title'), category = coalesce(btrim(payload ->> 'category'), ''),
          description = btrim(payload ->> 'description'), objectives = coalesce(btrim(payload ->> 'objectives'), ''),
          updated_at = now()
      where id = (payload ->> 'projectId')::uuid and owner_id = member_id
      returning id into item_id;
    elsif command = 'task-create' then
      insert into private.workspace_tasks (project_id, title, due_date)
      select p.id, btrim(payload ->> 'title'), nullif(payload ->> 'dueDate', '')::date
      from private.workspace_projects as p
      where p.id = (payload ->> 'projectId')::uuid and p.owner_id = member_id
      returning id into item_id;
      audit_details := jsonb_build_object('projectId', payload ->> 'projectId');
    else
      if jsonb_typeof(payload -> 'completed') is distinct from 'boolean' then
        raise exception 'Invalid task state' using errcode = '22023';
      end if;
      update private.workspace_tasks as t
      set completed = (payload ->> 'completed')::boolean
      from private.workspace_projects as p
      where t.id = (payload ->> 'taskId')::uuid and t.project_id = p.id and p.owner_id = member_id
      returning t.id into item_id;
      audit_details := jsonb_build_object('completed', payload -> 'completed');
    end if;
    if item_id is null then
      raise exception 'Project item is not available' using errcode = '42501';
    end if;

  elsif command in ('application-status', 'access-change', 'stage-change') then
    if not private.workspace_has_permission('programme') then
      raise exception 'Programme management is not authorized' using errcode = '42501';
    end if;
    subject_id := (payload ->> 'userId')::uuid;
    if not exists (select 1 from public.pdhf_applications where user_id = subject_id) then
      raise exception 'Application is not available' using errcode = '42501';
    end if;
    if command = 'application-status' then
      update public.pdhf_applications set status = payload ->> 'status'
      where user_id = subject_id returning id into item_id;
      audit_details := jsonb_build_object('status', payload ->> 'status');
    elsif command = 'access-change' then
      if payload ->> 'portal' not in ('save', 'sci-di', 'copro-ai')
        or jsonb_typeof(payload -> 'granted') is distinct from 'boolean' then
        raise exception 'Invalid portal access' using errcode = '22023';
      end if;
      if (payload ->> 'granted')::boolean then
        insert into private.workspace_access (user_id, portal, granted_by)
        values (subject_id, payload ->> 'portal', member_id)
        on conflict (user_id, portal) do nothing;
      else
        delete from private.workspace_access where user_id = subject_id and portal = payload ->> 'portal';
      end if;
      get diagnostics changed = row_count;
      if changed = 0 then return; end if;
      audit_details := jsonb_build_object('portal', payload ->> 'portal', 'granted', payload -> 'granted');
    else
      if jsonb_typeof(payload -> 'stage') is distinct from 'number'
        or (payload ->> 'stage') !~ '^(?:[1-9]|1[01])$'
        or jsonb_typeof(payload -> 'validated') is distinct from 'boolean' then
        raise exception 'Invalid programme stage' using errcode = '22023';
      end if;
      if (payload ->> 'validated')::boolean then
        insert into private.workspace_stages (user_id, stage, validated_by)
        values (subject_id, (payload ->> 'stage')::smallint, member_id)
        on conflict (user_id, stage) do nothing;
      else
        delete from private.workspace_stages
        where user_id = subject_id and stage = (payload ->> 'stage')::smallint;
      end if;
      get diagnostics changed = row_count;
      if changed = 0 then return; end if;
      audit_details := jsonb_build_object('stage', payload -> 'stage', 'validated', payload -> 'validated');
    end if;

  else
    if not private.workspace_has_permission('communication') then
      raise exception 'Communication management is not authorized' using errcode = '42501';
    end if;
    if command = 'resource-publish' then
      insert into private.workspace_resources (portal, title, body, published_by)
      values (payload ->> 'portal', btrim(payload ->> 'title'), btrim(payload ->> 'body'), member_id)
      returning id into item_id;
      audit_details := jsonb_build_object('portal', payload ->> 'portal');
    elsif command = 'announcement-publish' then
      insert into private.workspace_announcements (title, body, published_by)
      values (btrim(payload ->> 'title'), btrim(payload ->> 'body'), member_id)
      returning id into item_id;
    elsif command = 'resource-withdraw' then
      update private.workspace_resources set withdrawn_at = now()
      where id = (payload ->> 'resourceId')::uuid and withdrawn_at is null
      returning id into item_id;
    else
      update private.workspace_announcements set withdrawn_at = now()
      where id = (payload ->> 'announcementId')::uuid and withdrawn_at is null
      returning id into item_id;
    end if;
    if item_id is null then
      raise exception 'Publication is not available' using errcode = '42501';
    end if;
  end if;

  insert into private.workspace_audit (action, actor_id, subject_user_id, object_id, details)
  values (command, member_id, subject_id, item_id, audit_details);
end;
$$;

revoke all on function public.portal_workspace_command(text, text) from public;
grant execute on function public.portal_workspace_command(text, text) to authenticated;
