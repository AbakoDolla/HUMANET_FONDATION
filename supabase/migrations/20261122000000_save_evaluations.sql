create function private.save_valid_text(value text, max_length integer, multiline boolean)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select value is not null
    and length(value) between 1 and max_length
    and value ~ '[^[:space:]]'
    and (case when multiline then translate(value, E'\t\n\r', '') else value end) !~ '[[:cntrl:]]';
$$;

revoke all on function private.save_valid_text(text, integer, boolean) from public;

create table private.save_exercises (
  id uuid primary key default gen_random_uuid(),
  exercise_type text not null check (exercise_type in ('exercice', 'test')),
  title text not null check (private.save_valid_text(title, 160, false)),
  instructions text not null check (private.save_valid_text(instructions, 1500, true)),
  published_by uuid references public.member_profiles (user_id) on delete set null,
  published_at timestamptz not null default now(),
  withdrawn_at timestamptz
);

create table private.save_submissions (
  id uuid primary key default gen_random_uuid(),
  exercise_id uuid not null references private.save_exercises (id),
  owner_id uuid not null references public.member_profiles (user_id) on delete cascade,
  answer text not null check (private.save_valid_text(answer, 2000, true)),
  submitted_at timestamptz not null default now()
);

create table private.save_evaluations (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references private.save_submissions (id) on delete cascade,
  evaluator_id uuid references public.member_profiles (user_id) on delete set null,
  feedback text not null check (private.save_valid_text(feedback, 1500, true)),
  evaluated_at timestamptz not null default now()
);

create index save_submissions_owner_exercise_idx on private.save_submissions (owner_id, exercise_id);
create index save_submissions_exercise_idx on private.save_submissions (exercise_id);
create index save_evaluations_submission_idx on private.save_evaluations (submission_id);

alter table private.save_exercises enable row level security;
alter table private.save_submissions enable row level security;
alter table private.save_evaluations enable row level security;
revoke all on private.save_exercises, private.save_submissions, private.save_evaluations
  from public, anon, authenticated;

create function public.portal_save_permissions(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
begin
  if member_id is null then
    raise exception 'SAVE access is not authorized' using errcode = '42501';
  end if;
  -- Keep closure and legal-version changes ordered with the request.
  perform 1 from private.portal_settings where singleton and is_open for share;
  if not found or not public.portal_user_can_apply() then
    raise exception 'SAVE access is not authorized' using errcode = '42501';
  end if;
  perform private.consume_portal_proof(proof_payload, proof_signature, 'save-permissions', member_id::text, member_id);
  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';
  return jsonb_build_object(
    'canLearn', private.workspace_has_access('save'),
    'canManage', private.workspace_has_permission('programme')
  );
end;
$$;

revoke all on function public.portal_save_permissions(text, text) from public, anon;
grant execute on function public.portal_save_permissions(text, text) to authenticated;

create function public.portal_save_snapshot(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  can_learn boolean;
  can_manage boolean;
begin
  if member_id is null then
    raise exception 'SAVE access is not authorized' using errcode = '42501';
  end if;
  perform 1 from private.portal_settings where singleton and is_open for share;
  if not found or not public.portal_user_can_apply() then
    raise exception 'SAVE access is not authorized' using errcode = '42501';
  end if;
  perform private.consume_portal_proof(proof_payload, proof_signature, 'save-read', member_id::text, member_id);
  can_learn := private.workspace_has_access('save');
  can_manage := private.workspace_has_permission('programme');
  if not can_learn and not can_manage then
    raise exception 'SAVE access is not authorized' using errcode = '42501';
  end if;
  if can_manage then
    insert into private.workspace_audit (action, actor_id)
    values ('save-review-read', member_id);
  end if;

  return jsonb_build_object(
    'exercises', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'exerciseType', e.exercise_type, 'title', e.title,
        'instructions', e.instructions, 'publishedAt', e.published_at, 'withdrawnAt', e.withdrawn_at
      ) order by e.published_at desc, e.id)
      from private.save_exercises as e
      where can_learn and (
        e.withdrawn_at is null or exists (
          select 1 from private.save_submissions as s
          where s.exercise_id = e.id and s.owner_id = member_id
        )
      )
    ), '[]'::jsonb),
    'submissions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'exerciseId', s.exercise_id, 'answer', s.answer, 'submittedAt', s.submitted_at,
        'evaluations', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', v.id, 'feedback', v.feedback, 'evaluatedAt', v.evaluated_at
          ) order by v.evaluated_at, v.id)
          from private.save_evaluations as v where v.submission_id = s.id
        ), '[]'::jsonb)
      ) order by s.submitted_at desc, s.id)
      from private.save_submissions as s where can_learn and s.owner_id = member_id
    ), '[]'::jsonb),
    'managedExercises', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'exerciseType', e.exercise_type, 'title', e.title,
        'instructions', e.instructions, 'publishedAt', e.published_at, 'withdrawnAt', e.withdrawn_at
      ) order by e.published_at desc, e.id)
      from private.save_exercises as e where can_manage
    ), '[]'::jsonb),
    'managedSubmissions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'exerciseId', s.exercise_id, 'answer', s.answer, 'submittedAt', s.submitted_at,
        'humanetId', p.humanet_id, 'firstName', p.first_name, 'lastName', p.last_name,
        'evaluations', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', v.id, 'feedback', v.feedback, 'evaluatedAt', v.evaluated_at
          ) order by v.evaluated_at, v.id)
          from private.save_evaluations as v where v.submission_id = s.id
        ), '[]'::jsonb)
      ) order by s.submitted_at desc, s.id)
      from private.save_submissions as s
      join public.member_profiles as p on p.user_id = s.owner_id
      where can_manage
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.portal_save_snapshot(text, text) from public, anon;
grant execute on function public.portal_save_snapshot(text, text) to authenticated;

create function public.portal_save_command(proof_payload text, proof_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  command text;
  subject_id uuid := member_id;
  exercise_id uuid;
  item_id uuid;
  audit_details jsonb := '{}'::jsonb;
begin
  if member_id is null or proof_payload is null or octet_length(proof_payload) > 8192 then
    raise exception 'SAVE action is not authorized' using errcode = '42501';
  end if;
  perform 1 from private.portal_settings where singleton and is_open for share;
  if not found or not public.portal_user_can_apply() then
    raise exception 'SAVE action is not authorized' using errcode = '42501';
  end if;
  payload := proof_payload::jsonb;
  command := payload ->> 'operation';
  if command is null or command not in (
    'save-exercise-publish', 'save-exercise-withdraw',
    'save-submission-create', 'save-evaluation-create'
  ) then
    raise exception 'SAVE action is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, command, member_id::text, member_id);

  if command = 'save-submission-create' then
    if not private.workspace_has_access('save') then
      raise exception 'SAVE learning access is not authorized' using errcode = '42501';
    end if;
    perform 1 from private.workspace_access
    where user_id = member_id and portal = 'save' for key share;
    if not found then
      raise exception 'SAVE learning access is not authorized' using errcode = '42501';
    end if;
    if jsonb_typeof(payload -> 'exerciseId') is distinct from 'string'
      or jsonb_typeof(payload -> 'answer') is distinct from 'string' then
      raise exception 'Invalid SAVE submission' using errcode = '22023';
    end if;
    -- Prevent withdrawal from racing a submission while allowing concurrent submissions.
    select e.id into exercise_id from private.save_exercises as e
    where e.id = (payload ->> 'exerciseId')::uuid and e.withdrawn_at is null
    for share;
    if exercise_id is null then
      raise exception 'SAVE exercise is not available' using errcode = '42501';
    end if;
    insert into private.save_submissions (exercise_id, owner_id, answer)
    values (exercise_id, member_id, btrim(payload ->> 'answer'))
    returning id into item_id;
    audit_details := jsonb_build_object('exerciseId', exercise_id);
  else
    if not private.workspace_has_permission('programme') then
      raise exception 'SAVE management is not authorized' using errcode = '42501';
    end if;
    perform 1 from private.workspace_permissions
    where user_id = member_id and permission = 'programme' for key share;
    if not found then
      raise exception 'SAVE management is not authorized' using errcode = '42501';
    end if;
    if command = 'save-exercise-publish' then
      if jsonb_typeof(payload -> 'exerciseType') is distinct from 'string'
        or jsonb_typeof(payload -> 'title') is distinct from 'string'
        or jsonb_typeof(payload -> 'instructions') is distinct from 'string' then
        raise exception 'Invalid SAVE exercise' using errcode = '22023';
      end if;
      insert into private.save_exercises (exercise_type, title, instructions, published_by)
      values (payload ->> 'exerciseType', btrim(payload ->> 'title'), btrim(payload ->> 'instructions'), member_id)
      returning id into item_id;
      audit_details := jsonb_build_object('exerciseType', payload ->> 'exerciseType');
    elsif command = 'save-exercise-withdraw' then
      if jsonb_typeof(payload -> 'exerciseId') is distinct from 'string' then
        raise exception 'Invalid SAVE exercise' using errcode = '22023';
      end if;
      update private.save_exercises set withdrawn_at = now()
      where id = (payload ->> 'exerciseId')::uuid and withdrawn_at is null
      returning id into item_id;
      if item_id is null then
        raise exception 'SAVE exercise is not available' using errcode = '42501';
      end if;
    else
      if jsonb_typeof(payload -> 'submissionId') is distinct from 'string'
        or jsonb_typeof(payload -> 'feedback') is distinct from 'string' then
        raise exception 'Invalid SAVE evaluation' using errcode = '22023';
      end if;
      select s.owner_id into subject_id from private.save_submissions as s
      where s.id = (payload ->> 'submissionId')::uuid;
      if subject_id is null then
        raise exception 'SAVE submission is not available' using errcode = '42501';
      end if;
      insert into private.save_evaluations (submission_id, evaluator_id, feedback)
      values ((payload ->> 'submissionId')::uuid, member_id, btrim(payload ->> 'feedback'))
      returning id into item_id;
      audit_details := jsonb_build_object('submissionId', payload ->> 'submissionId');
    end if;
  end if;

  insert into private.workspace_audit (action, actor_id, subject_user_id, object_id, details)
  values (command, member_id, subject_id, item_id, audit_details);
end;
$$;

revoke all on function public.portal_save_command(text, text) from public, anon;
grant execute on function public.portal_save_command(text, text) to authenticated;
