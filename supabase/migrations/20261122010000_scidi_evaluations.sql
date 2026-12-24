alter table private.save_exercises
  add column portal text not null default 'save'
  check (portal in ('save', 'sci-di'));

alter table private.save_exercises
  add constraint learning_exercise_type_for_portal
  check (portal = 'save' or exercise_type = 'exercice');

create index save_exercises_portal_published_idx
  on private.save_exercises (portal, published_at desc, id);

create function private.learning_permissions(portal_name text, proof_payload text, proof_signature text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  portal_label text := case portal_name when 'save' then 'SAVE' when 'sci-di' then 'SCI-DI' else 'Learning' end;
begin
  if portal_name is null or portal_name not in ('save', 'sci-di') or member_id is null then
    raise exception '% access is not authorized', portal_label using errcode = '42501';
  end if;
  perform 1 from private.portal_settings where singleton and is_open for share;
  if not found or not public.portal_user_can_apply() then
    raise exception '% access is not authorized', portal_label using errcode = '42501';
  end if;
  perform private.consume_portal_proof(
    proof_payload, proof_signature, portal_name || '-permissions', member_id::text, member_id
  );
  delete from private.portal_proof_uses where used_at < now() - interval '10 minutes';
  return jsonb_build_object(
    'canLearn', private.workspace_has_access(portal_name),
    'canManage', private.workspace_has_permission('programme')
  );
end;
$$;

create function private.learning_snapshot(portal_name text, proof_payload text, proof_signature text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  portal_label text := case portal_name when 'save' then 'SAVE' when 'sci-di' then 'SCI-DI' else 'Learning' end;
  can_learn boolean;
  can_manage boolean;
begin
  if portal_name is null or portal_name not in ('save', 'sci-di') or member_id is null then
    raise exception '% access is not authorized', portal_label using errcode = '42501';
  end if;
  perform 1 from private.portal_settings where singleton and is_open for share;
  if not found or not public.portal_user_can_apply() then
    raise exception '% access is not authorized', portal_label using errcode = '42501';
  end if;
  perform private.consume_portal_proof(
    proof_payload, proof_signature, portal_name || '-read', member_id::text, member_id
  );
  can_learn := private.workspace_has_access(portal_name);
  can_manage := private.workspace_has_permission('programme');
  -- Keep revocation ordered with reads of private answers.
  if can_learn then
    perform 1 from private.workspace_access
    where user_id = member_id and portal = portal_name for key share;
    can_learn := found;
  end if;
  if can_manage then
    perform 1 from private.workspace_permissions
    where user_id = member_id and permission = 'programme' for key share;
    can_manage := found;
  end if;
  if not can_learn and not can_manage then
    raise exception '% access is not authorized', portal_label using errcode = '42501';
  end if;
  if can_manage then
    insert into private.workspace_audit (action, actor_id)
    values (portal_name || '-review-read', member_id);
  end if;

  return jsonb_build_object(
    'exercises', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'exerciseType', e.exercise_type, 'title', e.title,
        'instructions', e.instructions, 'publishedAt', e.published_at, 'withdrawnAt', e.withdrawn_at
      ) order by e.published_at desc, e.id)
      from private.save_exercises as e
      where can_learn and e.portal = portal_name and (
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
      from private.save_submissions as s
      join private.save_exercises as e on e.id = s.exercise_id
      where can_learn and e.portal = portal_name and s.owner_id = member_id
    ), '[]'::jsonb),
    'managedExercises', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'exerciseType', e.exercise_type, 'title', e.title,
        'instructions', e.instructions, 'publishedAt', e.published_at, 'withdrawnAt', e.withdrawn_at
      ) order by e.published_at desc, e.id)
      from private.save_exercises as e where can_manage and e.portal = portal_name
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
      join private.save_exercises as e on e.id = s.exercise_id
      join public.member_profiles as p on p.user_id = s.owner_id
      where can_manage and e.portal = portal_name
    ), '[]'::jsonb)
  );
end;
$$;

create function private.learning_command(portal_name text, proof_payload text, proof_signature text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  portal_label text := case portal_name when 'save' then 'SAVE' when 'sci-di' then 'SCI-DI' else 'Learning' end;
  payload jsonb;
  command text;
  subject_id uuid := member_id;
  exercise_id uuid;
  item_id uuid;
  audit_details jsonb := '{}'::jsonb;
begin
  if portal_name is null or portal_name not in ('save', 'sci-di')
    or member_id is null or proof_payload is null or octet_length(proof_payload) > 8192 then
    raise exception '% action is not authorized', portal_label using errcode = '42501';
  end if;
  perform 1 from private.portal_settings where singleton and is_open for share;
  if not found or not public.portal_user_can_apply() then
    raise exception '% action is not authorized', portal_label using errcode = '42501';
  end if;
  payload := proof_payload::jsonb;
  command := payload ->> 'operation';
  if command is null or command not in (
    portal_name || '-exercise-publish', portal_name || '-exercise-withdraw',
    portal_name || '-submission-create', portal_name || '-evaluation-create'
  ) then
    raise exception '% action is not authorized', portal_label using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, command, member_id::text, member_id);

  if command = portal_name || '-submission-create' then
    if not private.workspace_has_access(portal_name) then
      raise exception '% learning access is not authorized', portal_label using errcode = '42501';
    end if;
    perform 1 from private.workspace_access
    where user_id = member_id and portal = portal_name for key share;
    if not found then
      raise exception '% learning access is not authorized', portal_label using errcode = '42501';
    end if;
    if jsonb_typeof(payload -> 'exerciseId') is distinct from 'string'
      or jsonb_typeof(payload -> 'answer') is distinct from 'string' then
      raise exception 'Invalid % submission', portal_label using errcode = '22023';
    end if;
    -- Prevent withdrawal racing a submission while allowing concurrent submissions.
    select e.id into exercise_id from private.save_exercises as e
    where e.id = (payload ->> 'exerciseId')::uuid and e.portal = portal_name and e.withdrawn_at is null
    for share;
    if exercise_id is null then
      raise exception '% exercise is not available', portal_label using errcode = '42501';
    end if;
    insert into private.save_submissions (exercise_id, owner_id, answer)
    values (exercise_id, member_id, btrim(payload ->> 'answer'))
    returning id into item_id;
    audit_details := jsonb_build_object('exerciseId', exercise_id);
  else
    if not private.workspace_has_permission('programme') then
      raise exception '% management is not authorized', portal_label using errcode = '42501';
    end if;
    perform 1 from private.workspace_permissions
    where user_id = member_id and permission = 'programme' for key share;
    if not found then
      raise exception '% management is not authorized', portal_label using errcode = '42501';
    end if;
    if command = portal_name || '-exercise-publish' then
      if jsonb_typeof(payload -> 'title') is distinct from 'string'
        or jsonb_typeof(payload -> 'instructions') is distinct from 'string'
        or (portal_name = 'save' and jsonb_typeof(payload -> 'exerciseType') is distinct from 'string')
        or (portal_name = 'sci-di' and payload ? 'exerciseType') then
        raise exception 'Invalid % exercise', portal_label using errcode = '22023';
      end if;
      insert into private.save_exercises (portal, exercise_type, title, instructions, published_by)
      values (
        portal_name, case when portal_name = 'save' then payload ->> 'exerciseType' else 'exercice' end,
        btrim(payload ->> 'title'), btrim(payload ->> 'instructions'), member_id
      )
      returning id into item_id;
      audit_details := jsonb_build_object('exerciseType', case
        when portal_name = 'save' then payload ->> 'exerciseType' else 'exercice' end);
    elsif command = portal_name || '-exercise-withdraw' then
      if jsonb_typeof(payload -> 'exerciseId') is distinct from 'string' then
        raise exception 'Invalid % exercise', portal_label using errcode = '22023';
      end if;
      update private.save_exercises as e set withdrawn_at = now()
      where e.id = (payload ->> 'exerciseId')::uuid and e.portal = portal_name and e.withdrawn_at is null
      returning e.id into item_id;
      if item_id is null then
        raise exception '% exercise is not available', portal_label using errcode = '42501';
      end if;
    else
      if jsonb_typeof(payload -> 'submissionId') is distinct from 'string'
        or jsonb_typeof(payload -> 'feedback') is distinct from 'string' then
        raise exception 'Invalid % evaluation', portal_label using errcode = '22023';
      end if;
      select s.owner_id into subject_id from private.save_submissions as s
      join private.save_exercises as e on e.id = s.exercise_id
      where s.id = (payload ->> 'submissionId')::uuid and e.portal = portal_name;
      if subject_id is null then
        raise exception '% submission is not available', portal_label using errcode = '42501';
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

revoke all on function private.learning_permissions(text, text, text) from public, anon, authenticated;
revoke all on function private.learning_snapshot(text, text, text) from public, anon, authenticated;
revoke all on function private.learning_command(text, text, text) from public, anon, authenticated;

create or replace function public.portal_save_permissions(proof_payload text, proof_signature text)
returns jsonb language sql security definer set search_path = ''
as $$ select private.learning_permissions('save', proof_payload, proof_signature); $$;

create or replace function public.portal_save_snapshot(proof_payload text, proof_signature text)
returns jsonb language sql security definer set search_path = ''
as $$ select private.learning_snapshot('save', proof_payload, proof_signature); $$;

create or replace function public.portal_save_command(proof_payload text, proof_signature text)
returns void language sql security definer set search_path = ''
as $$ select private.learning_command('save', proof_payload, proof_signature); $$;

create function public.portal_scidi_permissions(proof_payload text, proof_signature text)
returns jsonb language sql security definer set search_path = ''
as $$ select private.learning_permissions('sci-di', proof_payload, proof_signature); $$;

create function public.portal_scidi_snapshot(proof_payload text, proof_signature text)
returns jsonb language sql security definer set search_path = ''
as $$ select private.learning_snapshot('sci-di', proof_payload, proof_signature); $$;

create function public.portal_scidi_command(proof_payload text, proof_signature text)
returns void language sql security definer set search_path = ''
as $$ select private.learning_command('sci-di', proof_payload, proof_signature); $$;

revoke all on function public.portal_save_permissions(text, text) from public, anon;
revoke all on function public.portal_save_snapshot(text, text) from public, anon;
revoke all on function public.portal_save_command(text, text) from public, anon;
revoke all on function public.portal_scidi_permissions(text, text) from public, anon;
revoke all on function public.portal_scidi_snapshot(text, text) from public, anon;
revoke all on function public.portal_scidi_command(text, text) from public, anon;
grant execute on function public.portal_save_permissions(text, text) to authenticated;
grant execute on function public.portal_save_snapshot(text, text) to authenticated;
grant execute on function public.portal_save_command(text, text) to authenticated;
grant execute on function public.portal_scidi_permissions(text, text) to authenticated;
grant execute on function public.portal_scidi_snapshot(text, text) to authenticated;
grant execute on function public.portal_scidi_command(text, text) to authenticated;
