-- HUMANET LMS : formations, modules, leçons, fichiers privés, progression, quiz et certificats.
-- Aucune donnée de démonstration n'est insérée. Toutes les écritures passent par des RPC signées.

create table private.lms_assets (
  id uuid primary key default gen_random_uuid(),
  storage_key text not null unique check (storage_key ~ '^[a-f0-9-]{36}\.(mp4|webm|pdf|jpg|png|webp)$'),
  original_name text not null check (char_length(btrim(original_name)) between 1 and 255),
  mime text not null check (mime in ('video/mp4', 'video/webm', 'application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  kind text not null check (kind in ('video', 'pdf', 'image')),
  size_bytes bigint not null check (size_bytes > 0),
  duration_seconds integer check (duration_seconds is null or duration_seconds between 0 and 86400),
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table private.lms_courses (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 4000),
  objectives text not null default '' check (char_length(objectives) <= 4000),
  category text not null default '' check (char_length(category) <= 80),
  level text not null default 'debutant' check (level in ('debutant', 'intermediaire', 'avance')),
  estimated_minutes integer not null default 0 check (estimated_minutes between 0 and 100000),
  instructor text not null default '' check (char_length(instructor) <= 160),
  cover_asset_id uuid references private.lms_assets(id) on delete set null,
  access_mode text not null default 'all' check (access_mode in ('all', 'restricted', 'save', 'sci-di')),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  quiz_enabled boolean not null default false,
  quiz_pass_score integer not null default 70 check (quiz_pass_score between 0 and 100),
  quiz_max_attempts integer not null default 3 check (quiz_max_attempts between 1 and 20),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  archived_at timestamptz
);

create table private.lms_course_members (
  course_id uuid not null references private.lms_courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  added_by uuid not null references auth.users(id) on delete restrict,
  added_at timestamptz not null default now(),
  primary key (course_id, user_id)
);

create table private.lms_modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references private.lms_courses(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  position integer not null default 0 check (position >= 0),
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lms_modules_course_idx on private.lms_modules (course_id, position);

create table private.lms_lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references private.lms_modules(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  kind text not null check (kind in ('video', 'text', 'pdf')),
  content_md text not null default '' check (char_length(content_md) <= 60000),
  asset_id uuid references private.lms_assets(id) on delete set null,
  duration_seconds integer not null default 0 check (duration_seconds between 0 and 86400),
  position integer not null default 0 check (position >= 0),
  published boolean not null default false,
  prerequisite_lesson_id uuid references private.lms_lessons(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (prerequisite_lesson_id is null or prerequisite_lesson_id <> id)
);
create index lms_lessons_module_idx on private.lms_lessons (module_id, position);

create table private.lms_enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references private.lms_courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  last_accessed_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (course_id, user_id)
);

create table private.lms_lesson_progress (
  course_id uuid not null references private.lms_courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references private.lms_lessons(id) on delete cascade,
  position_seconds integer not null default 0 check (position_seconds between 0 and 864000),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table private.lms_questions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references private.lms_courses(id) on delete cascade,
  question_type text not null check (question_type in ('single', 'truefalse')),
  prompt text not null check (char_length(btrim(prompt)) between 1 and 1000),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  correct_index integer not null check (correct_index between 0 and 5),
  explanation text not null default '' check (char_length(explanation) <= 1000),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lms_questions_course_idx on private.lms_questions (course_id, position);

create table private.lms_attempts (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references private.lms_courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  answers jsonb not null default '[]'::jsonb,
  score integer not null check (score between 0 and 100),
  passed boolean not null,
  started_at timestamptz not null default now(),
  submitted_at timestamptz not null default now()
);
create index lms_attempts_course_user_idx on private.lms_attempts (course_id, user_id, submitted_at desc);

create table private.lms_certificates (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references private.lms_courses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  attempt_id uuid not null references private.lms_attempts(id) on delete restrict,
  code text not null unique check (code ~ '^HUM-LMS-[A-F0-9]{12}$'),
  issued_at timestamptz not null default now(),
  unique (course_id, user_id)
);

alter table private.lms_assets enable row level security;
alter table private.lms_courses enable row level security;
alter table private.lms_course_members enable row level security;
alter table private.lms_modules enable row level security;
alter table private.lms_lessons enable row level security;
alter table private.lms_enrollments enable row level security;
alter table private.lms_lesson_progress enable row level security;
alter table private.lms_questions enable row level security;
alter table private.lms_attempts enable row level security;
alter table private.lms_certificates enable row level security;

revoke all on private.lms_assets, private.lms_courses, private.lms_course_members,
  private.lms_modules, private.lms_lessons, private.lms_enrollments,
  private.lms_lesson_progress, private.lms_questions, private.lms_attempts,
  private.lms_certificates from public, anon, authenticated;

create function private.lms_touch_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.lms_touch_updated_at() from public;

create trigger lms_courses_touch before update on private.lms_courses
  for each row execute function private.lms_touch_updated_at();
create trigger lms_modules_touch before update on private.lms_modules
  for each row execute function private.lms_touch_updated_at();
create trigger lms_lessons_touch before update on private.lms_lessons
  for each row execute function private.lms_touch_updated_at();
create trigger lms_questions_touch before update on private.lms_questions
  for each row execute function private.lms_touch_updated_at();

create function private.lms_lesson_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_course uuid;
  prerequisite_course uuid;
  cursor_lesson uuid;
  steps integer := 0;
begin
  if new.prerequisite_lesson_id is null then
    return new;
  end if;
  if new.prerequisite_lesson_id = new.id then
    raise exception 'Une leçon ne peut pas être son propre prérequis.' using errcode = '22023';
  end if;
  select m.course_id into new_course
  from private.lms_modules m where m.id = new.module_id;
  select m.course_id into prerequisite_course
  from private.lms_lessons l join private.lms_modules m on m.id = l.module_id
  where l.id = new.prerequisite_lesson_id;
  if new_course is null or prerequisite_course is null or new_course <> prerequisite_course then
    raise exception 'Le prérequis doit être une leçon de la même formation.' using errcode = '22023';
  end if;
  cursor_lesson := new.prerequisite_lesson_id;
  while cursor_lesson is not null and steps < 100 loop
    if cursor_lesson = new.id then
      raise exception 'Ce prérequis crée une boucle entre les leçons.' using errcode = '22023';
    end if;
    select prerequisite_lesson_id into cursor_lesson from private.lms_lessons where id = cursor_lesson;
    steps := steps + 1;
  end loop;
  return new;
end;
$$;
revoke all on function private.lms_lesson_guard() from public;

create trigger lms_lessons_guard before insert or update on private.lms_lessons
  for each row execute function private.lms_lesson_guard();

create function private.lms_require_text(p_value text, p_max integer, p_label text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  value text := btrim(coalesce(p_value, ''));
begin
  if char_length(value) < 1 then
    raise exception '% est requis.', p_label using errcode = '22023';
  end if;
  if char_length(value) > p_max then
    raise exception '% est trop long (% caractères maximum).', p_label, p_max using errcode = '22023';
  end if;
  return value;
end;
$$;
revoke all on function private.lms_require_text(text, integer, text) from public;

create function private.lms_optional_text(p_value text, p_max integer, p_label text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  value text := btrim(coalesce(p_value, ''));
begin
  if char_length(value) > p_max then
    raise exception '% est trop long (% caractères maximum).', p_label, p_max using errcode = '22023';
  end if;
  return value;
end;
$$;
revoke all on function private.lms_optional_text(text, integer, text) from public;

create function private.lms_course_accessible(p_course uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.lms_courses c
    where c.id = p_course and c.status = 'published' and (
      c.access_mode = 'all'
      or (c.access_mode in ('save', 'sci-di') and exists (
        select 1 from private.workspace_access wa
        where wa.user_id = p_user and wa.portal = c.access_mode
      ))
      or (c.access_mode = 'restricted' and exists (
        select 1 from private.lms_course_members cm
        where cm.course_id = c.id and cm.user_id = p_user
      ))
    )
  );
$$;
revoke all on function private.lms_course_accessible(uuid, uuid) from public;

create function private.lms_asset_json(p_asset uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id, 'storageKey', a.storage_key, 'originalName', a.original_name,
    'mime', a.mime, 'kind', a.kind, 'sizeBytes', a.size_bytes,
    'durationSeconds', a.duration_seconds, 'createdAt', a.created_at
  )
  from private.lms_assets a where a.id = p_asset;
$$;
revoke all on function private.lms_asset_json(uuid) from public;

create function private.lms_recalculate_enrollment(p_course uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  total_count integer;
  done_count integer;
begin
  select count(*)::int into total_count
  from private.lms_lessons l
  join private.lms_modules m on m.id = l.module_id
  where m.course_id = p_course and m.published and l.published;
  select count(*)::int into done_count
  from private.lms_lessons l
  join private.lms_modules m on m.id = l.module_id
  join private.lms_lesson_progress p on p.lesson_id = l.id and p.user_id = p_user and p.course_id = p_course
  where m.course_id = p_course and m.published and l.published and p.completed_at is not null;
  update private.lms_enrollments
  set completed_at = case when total_count > 0 and done_count >= total_count then coalesce(completed_at, now()) else null end,
      last_accessed_at = now()
  where course_id = p_course and user_id = p_user;
end;
$$;
revoke all on function private.lms_recalculate_enrollment(uuid, uuid) from public;

create function private.lms_course_stats_json(p_course uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'enrolledCount', (select count(*)::int from private.lms_enrollments e where e.course_id = p_course),
    'completedCount', (select count(*)::int from private.lms_enrollments e where e.course_id = p_course and e.completed_at is not null),
    'attemptsCount', (select count(*)::int from private.lms_attempts a where a.course_id = p_course),
    'averageScore', coalesce((select round(avg(a.score))::int from private.lms_attempts a where a.course_id = p_course), 0),
    'certificatesCount', (select count(*)::int from private.lms_certificates c where c.course_id = p_course),
    'lessonsViewed', (
      select count(distinct (p.user_id::text || ':' || p.lesson_id::text))::int
      from private.lms_lesson_progress p where p.course_id = p_course
    )
  );
$$;
revoke all on function private.lms_course_stats_json(uuid) from public;

create function public.portal_lms_admin_snapshot(proof_payload text, proof_signature text)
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
  courses_json jsonb;
  assets_json jsonb;
  members_json jsonb;
  stats_json jsonb;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, 'admin-lms-snapshot', member_id::text, member_id);
  session_hash := payload ->> 'sessionHash';
  select r.session_id, r.role, r.permissions into session_id_value, admin_role, admin_perms
  from private.admin_require_session(member_id, session_hash, 'formations.view') as r;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'title', c.title, 'description', c.description, 'objectives', c.objectives,
    'category', c.category, 'level', c.level, 'estimatedMinutes', c.estimated_minutes,
    'instructor', c.instructor, 'accessMode', c.access_mode, 'status', c.status,
    'createdAt', c.created_at, 'updatedAt', c.updated_at, 'publishedAt', c.published_at,
    'archivedAt', c.archived_at, 'quizEnabled', c.quiz_enabled,
    'quizPassScore', c.quiz_pass_score, 'quizMaxAttempts', c.quiz_max_attempts,
    'cover', case when c.cover_asset_id is null then null else private.lms_asset_json(c.cover_asset_id) end,
    'memberIds', coalesce((select jsonb_agg(cm.user_id order by cm.added_at) from private.lms_course_members cm where cm.course_id = c.id), '[]'::jsonb),
    'modules', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'title', m.title, 'description', m.description, 'position', m.position, 'published', m.published,
        'lessons', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', l.id, 'title', l.title, 'description', l.description, 'kind', l.kind,
            'contentMd', l.content_md, 'durationSeconds', l.duration_seconds,
            'position', l.position, 'published', l.published,
            'prerequisiteLessonId', l.prerequisite_lesson_id,
            'asset', case when l.asset_id is null then null else private.lms_asset_json(l.asset_id) end
          ) order by l.position, l.created_at)
          from private.lms_lessons l where l.module_id = m.id
        ), '[]'::jsonb)
      ) order by m.position, m.created_at)
      from private.lms_modules m where m.course_id = c.id
    ), '[]'::jsonb),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'questionType', q.question_type, 'prompt', q.prompt,
        'options', q.options, 'correctIndex', q.correct_index,
        'explanation', q.explanation, 'position', q.position
      ) order by q.position, q.created_at)
      from private.lms_questions q where q.course_id = c.id
    ), '[]'::jsonb),
    'stats', private.lms_course_stats_json(c.id)
  ) order by c.updated_at desc, c.id), '[]'::jsonb) into courses_json
  from private.lms_courses c;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'storageKey', a.storage_key, 'originalName', a.original_name,
    'mime', a.mime, 'kind', a.kind, 'sizeBytes', a.size_bytes,
    'durationSeconds', a.duration_seconds, 'createdAt', a.created_at,
    'usage', coalesce((
      select jsonb_agg(jsonb_build_object('courseId', c.id, 'courseTitle', c.title, 'lessonId', l.id, 'lessonTitle', l.title))
      from (
        select c2.id, c2.title, null::uuid as lesson_id, null::text as lesson_title
        from private.lms_courses c2 where c2.cover_asset_id = a.id
        union all
        select c3.id, c3.title, l3.id, l3.title
        from private.lms_lessons l3
        join private.lms_modules m3 on m3.id = l3.module_id
        join private.lms_courses c3 on c3.id = m3.course_id
        where l3.asset_id = a.id
      ) x
      join private.lms_courses c on c.id = x.id
      left join private.lms_lessons l on l.id = x.lesson_id
    ), '[]'::jsonb)
  ) order by a.created_at desc), '[]'::jsonb) into assets_json
  from private.lms_assets a;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.user_id, 'humanetId', p.humanet_id, 'firstName', p.first_name, 'lastName', p.last_name
  ) order by p.first_name, p.last_name), '[]'::jsonb) into members_json
  from public.member_profiles p where p.suspended_at is null;

  select jsonb_build_object(
    'coursesTotal', (select count(*)::int from private.lms_courses),
    'coursesPublished', (select count(*)::int from private.lms_courses where status = 'published'),
    'coursesDraft', (select count(*)::int from private.lms_courses where status = 'draft'),
    'coursesArchived', (select count(*)::int from private.lms_courses where status = 'archived'),
    'enrollmentsTotal', (select count(*)::int from private.lms_enrollments),
    'completionRate', coalesce((
      select round(100.0 * count(*) filter (where completed_at is not null) / nullif(count(*), 0))::int
      from private.lms_enrollments
    ), 0),
    'attemptsTotal', (select count(*)::int from private.lms_attempts),
    'averageScore', coalesce((select round(avg(score))::int from private.lms_attempts), 0),
    'certificatesTotal', (select count(*)::int from private.lms_certificates),
    'lessonsViewed', (select count(*)::int from private.lms_lesson_progress),
    'learnersNotCompleted', (select count(distinct user_id)::int from private.lms_enrollments where completed_at is null),
    'popularCourses', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'enrolledCount', x.enrolled_count, 'completedCount', x.completed_count) order by x.enrolled_count desc, x.title)
      from (
        select c.id, c.title,
          (select count(*)::int from private.lms_enrollments e where e.course_id = c.id) as enrolled_count,
          (select count(*)::int from private.lms_enrollments e where e.course_id = c.id and e.completed_at is not null) as completed_count
        from private.lms_courses c
        order by enrolled_count desc, c.title
        limit 5
      ) x
    ), '[]'::jsonb)
  ) into stats_json;

  return jsonb_build_object(
    'courses', courses_json, 'assets', assets_json, 'members', members_json,
    'stats', stats_json, 'generatedAt', now()
  );
end;
$$;
revoke all on function public.portal_lms_admin_snapshot(text, text) from public;
grant execute on function public.portal_lms_admin_snapshot(text, text) to authenticated;

create function public.portal_lms_admin_ping(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  session_id_value uuid;
  admin_role text;
  admin_perms text[];
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, 'admin-lms-ping', member_id::text, member_id);
  select r.session_id, r.role, r.permissions into session_id_value, admin_role, admin_perms
  from private.admin_require_session(member_id, payload ->> 'sessionHash', 'formations.manage') as r;
  return jsonb_build_object('canManage', true);
end;
$$;
revoke all on function public.portal_lms_admin_ping(text, text) from public;
grant execute on function public.portal_lms_admin_ping(text, text) to authenticated;

create function public.portal_lms_asset_register(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  session_id_value uuid;
  admin_role text;
  admin_perms text[];
  asset_id_arg uuid;
  storage_key_arg text;
  kind_arg text;
  mime_arg text;
  name_arg text;
  size_arg bigint;
  duration_arg integer;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, 'admin-lms-asset-register', member_id::text, member_id);
  select r.session_id, r.role, r.permissions into session_id_value, admin_role, admin_perms
  from private.admin_require_session(member_id, payload ->> 'sessionHash', 'formations.manage') as r;
  asset_id_arg := (payload ->> 'assetId')::uuid;
  storage_key_arg := payload ->> 'storageKey';
  kind_arg := payload ->> 'kind';
  mime_arg := payload ->> 'mime';
  name_arg := private.lms_require_text(payload ->> 'originalName', 255, 'Le nom du fichier');
  size_arg := (payload ->> 'sizeBytes')::bigint;
  duration_arg := coalesce((payload ->> 'durationSeconds')::integer, 0);
  if asset_id_arg is null or storage_key_arg is null or storage_key_arg !~ ('^' || asset_id_arg::text || '\.(mp4|webm|pdf|jpg|png|webp)$') then
    raise exception 'Fichier invalide.' using errcode = '22023';
  end if;
  if not (
    (kind_arg = 'video' and mime_arg in ('video/mp4', 'video/webm'))
    or (kind_arg = 'pdf' and mime_arg = 'application/pdf')
    or (kind_arg = 'image' and mime_arg in ('image/jpeg', 'image/png', 'image/webp'))
  ) then
    raise exception 'Type de fichier non autorisé.' using errcode = '22023';
  end if;
  if size_arg is null or size_arg <= 0 then
    raise exception 'Fichier vide ou invalide.' using errcode = '22023';
  end if;
  if duration_arg < 0 or duration_arg > 86400 then
    duration_arg := 0;
  end if;
  insert into private.lms_assets (id, storage_key, original_name, mime, kind, size_bytes, duration_seconds, uploaded_by)
  values (asset_id_arg, storage_key_arg, name_arg, mime_arg, kind_arg, size_arg, nullif(duration_arg, 0), member_id);
  perform private.admin_log(member_id, 'admin-lms-asset-register', 'lms_asset', asset_id_arg::text, 'success',
    jsonb_build_object('kind', kind_arg, 'mime', mime_arg, 'sizeBytes', size_arg));
  return private.lms_asset_json(asset_id_arg);
end;
$$;
revoke all on function public.portal_lms_asset_register(text, text) from public;
grant execute on function public.portal_lms_asset_register(text, text) to authenticated;

create function public.portal_lms_admin_command(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  command text;
  session_hash text;
  session_id_value uuid;
  admin_role text;
  admin_perms text[];
  course_id_arg uuid;
  module_id_arg uuid;
  lesson_id_arg uuid;
  question_id_arg uuid;
  asset_id_arg uuid;
  new_id uuid;
  text_arg text;
  text_arg2 text;
  text_arg3 text;
  text_arg4 text;
  text_arg5 text;
  int_arg integer;
  int_arg2 integer;
  int_arg3 integer;
  bool_arg boolean;
  status_arg text;
  access_arg text;
  level_arg text;
  kind_arg text;
  direction_arg text;
  options_arg jsonb;
  item jsonb;
  ord integer;
  ratio integer;
  target_course uuid;
  target_module uuid;
  target_asset uuid;
  storage_key_out text;
  old_asset uuid;
  new_asset uuid;
  old_prereq_map jsonb;
  new_lesson uuid;
  details jsonb := '{}'::jsonb;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Admin access is not authorized' using errcode = '42501';
  end if;
  if proof_payload is null or octet_length(proof_payload) > 262144 then
    raise exception 'Admin action is not authorized' using errcode = '42501';
  end if;
  payload := proof_payload::jsonb;
  command := payload ->> 'operation';
  if command is null or command not in (
    'admin-lms-course-save', 'admin-lms-course-status', 'admin-lms-course-duplicate', 'admin-lms-course-delete',
    'admin-lms-module-save', 'admin-lms-module-delete', 'admin-lms-module-move',
    'admin-lms-lesson-save', 'admin-lms-lesson-delete', 'admin-lms-lesson-publish', 'admin-lms-lessons-reorder',
    'admin-lms-asset-delete', 'admin-lms-question-save', 'admin-lms-question-delete'
  ) then
    raise exception 'Admin action is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, command, member_id::text, member_id);
  session_hash := payload ->> 'sessionHash';
  select r.session_id, r.role, r.permissions into session_id_value, admin_role, admin_perms
  from private.admin_require_session(member_id, session_hash, 'formations.manage') as r;

  if command = 'admin-lms-course-save' then
    course_id_arg := nullif(payload ->> 'courseId', '')::uuid;
    text_arg := private.lms_require_text(payload ->> 'title', 160, 'Le titre');
    text_arg2 := private.lms_optional_text(payload ->> 'description', 4000, 'La description');
    text_arg3 := private.lms_optional_text(payload ->> 'objectives', 4000, 'Les objectifs');
    text_arg4 := private.lms_optional_text(payload ->> 'category', 80, 'La catégorie');
    text_arg5 := private.lms_optional_text(payload ->> 'instructor', 160, 'Le formateur');
    level_arg := coalesce(payload ->> 'level', 'debutant');
    if level_arg not in ('debutant', 'intermediaire', 'avance') then
      raise exception 'Niveau de difficulté invalide.' using errcode = '22023';
    end if;
    int_arg := coalesce((payload ->> 'estimatedMinutes')::integer, 0);
    if int_arg < 0 or int_arg > 100000 then
      raise exception 'Durée estimée invalide.' using errcode = '22023';
    end if;
    access_arg := coalesce(payload ->> 'accessMode', 'all');
    if access_arg not in ('all', 'restricted', 'save', 'sci-di') then
      raise exception 'Condition d’accès invalide.' using errcode = '22023';
    end if;
    int_arg2 := coalesce((payload ->> 'quizPassScore')::integer, 70);
    if int_arg2 < 0 or int_arg2 > 100 then
      raise exception 'Seuil de réussite invalide.' using errcode = '22023';
    end if;
    int_arg3 := coalesce((payload ->> 'quizMaxAttempts')::integer, 3);
    if int_arg3 < 1 or int_arg3 > 20 then
      raise exception 'Nombre de tentatives invalide.' using errcode = '22023';
    end if;
    asset_id_arg := nullif(payload ->> 'coverAssetId', '')::uuid;
    if asset_id_arg is not null and not exists (select 1 from private.lms_assets where id = asset_id_arg and kind = 'image') then
      raise exception 'Image de couverture introuvable ou invalide.' using errcode = '22023';
    end if;
    if course_id_arg is null then
      insert into private.lms_courses (title, description, objectives, category, level, estimated_minutes, instructor, cover_asset_id, access_mode, quiz_enabled, quiz_pass_score, quiz_max_attempts, created_by)
      values (text_arg, text_arg2, text_arg3, text_arg4, level_arg, int_arg, text_arg5, asset_id_arg, access_arg, coalesce((payload ->> 'quizEnabled')::boolean, false), int_arg2, int_arg3, member_id)
      returning id into new_id;
    else
      update private.lms_courses set
        title = text_arg, description = text_arg2, objectives = text_arg3, category = text_arg4,
        level = level_arg, estimated_minutes = int_arg, instructor = text_arg5, cover_asset_id = asset_id_arg,
        access_mode = access_arg, quiz_enabled = coalesce((payload ->> 'quizEnabled')::boolean, quiz_enabled),
        quiz_pass_score = int_arg2, quiz_max_attempts = int_arg3
      where id = course_id_arg;
      if not found then raise exception 'Formation introuvable.' using errcode = '22023'; end if;
      new_id := course_id_arg;
    end if;
    delete from private.lms_course_members where course_id = new_id;
    if access_arg = 'restricted' then
      for item in select value from jsonb_array_elements(coalesce(payload -> 'memberIds', '[]'::jsonb)) loop
        if not exists (select 1 from public.member_profiles where user_id = (item #>> '{}')::uuid) then
          raise exception 'Membre autorisé introuvable.' using errcode = '22023';
        end if;
        insert into private.lms_course_members (course_id, user_id, added_by)
        values (new_id, (item #>> '{}')::uuid, member_id) on conflict do nothing;
      end loop;
    end if;
    details := jsonb_build_object('title', text_arg, 'accessMode', access_arg);
    perform private.admin_log(member_id, command, 'lms_course', new_id::text, 'success', details);
    return jsonb_build_object('courseId', new_id);

  elsif command = 'admin-lms-course-status' then
    course_id_arg := (payload ->> 'courseId')::uuid;
    status_arg := payload ->> 'status';
    if status_arg not in ('draft', 'published', 'archived') then
      raise exception 'Statut de formation invalide.' using errcode = '22023';
    end if;
    if status_arg = 'published' and not exists (
      select 1 from private.lms_lessons l join private.lms_modules m on m.id = l.module_id
      where m.course_id = course_id_arg and m.published and l.published
    ) then
      raise exception 'Ajoutez au moins une leçon publiée dans un module publié avant de publier la formation.' using errcode = '22023';
    end if;
    update private.lms_courses set
      status = status_arg,
      published_at = case when status_arg = 'published' then coalesce(published_at, now()) else published_at end,
      archived_at = case when status_arg = 'archived' then now() else null end
    where id = course_id_arg;
    if not found then raise exception 'Formation introuvable.' using errcode = '22023'; end if;
    perform private.admin_log(member_id, command, 'lms_course', course_id_arg::text, 'success', jsonb_build_object('status', status_arg));
    return jsonb_build_object('courseId', course_id_arg, 'status', status_arg);

  elsif command = 'admin-lms-course-duplicate' then
    course_id_arg := (payload ->> 'courseId')::uuid;
    select to_jsonb(c) into item from private.lms_courses c where c.id = course_id_arg;
    if item is null then raise exception 'Formation introuvable.' using errcode = '22023'; end if;
    insert into private.lms_courses (title, description, objectives, category, level, estimated_minutes, instructor, cover_asset_id, access_mode, status, quiz_enabled, quiz_pass_score, quiz_max_attempts, created_by)
    values (left(item ->> 'title', 150) || ' (copie)', item ->> 'description', item ->> 'objectives', item ->> 'category', item ->> 'level',
      (item ->> 'estimated_minutes')::integer, item ->> 'instructor', (item ->> 'cover_asset_id')::uuid, item ->> 'access_mode', 'draft',
      (item ->> 'quiz_enabled')::boolean, (item ->> 'quiz_pass_score')::integer, (item ->> 'quiz_max_attempts')::integer, member_id)
    returning id into new_id;
    for item in select to_jsonb(m) from private.lms_modules m where m.course_id = course_id_arg order by m.position loop
      insert into private.lms_modules (course_id, title, description, position, published)
      values (new_id, item ->> 'title', item ->> 'description', (item ->> 'position')::integer, false)
      returning id into module_id_arg;
      insert into private.lms_lessons (module_id, title, description, kind, content_md, asset_id, duration_seconds, position, published, prerequisite_lesson_id)
      select module_id_arg, l.title, l.description, l.kind, l.content_md, l.asset_id, l.duration_seconds, l.position, false, null
      from private.lms_lessons l where l.module_id = (item ->> 'id')::uuid order by l.position;
    end loop;
    insert into private.lms_questions (course_id, question_type, prompt, options, correct_index, explanation, position)
    select new_id, q.question_type, q.prompt, q.options, q.correct_index, q.explanation, q.position
    from private.lms_questions q where q.course_id = course_id_arg order by q.position;
    insert into private.lms_course_members (course_id, user_id, added_by)
    select new_id, cm.user_id, member_id from private.lms_course_members cm where cm.course_id = course_id_arg on conflict do nothing;
    perform private.admin_log(member_id, command, 'lms_course', new_id::text, 'success', jsonb_build_object('sourceCourseId', course_id_arg));
    return jsonb_build_object('courseId', new_id);

  elsif command = 'admin-lms-course-delete' then
    course_id_arg := (payload ->> 'courseId')::uuid;
    if exists (select 1 from private.lms_enrollments where course_id = course_id_arg) then
      raise exception 'Cette formation possède des inscriptions : archivez-la au lieu de la supprimer.' using errcode = '22023';
    end if;
    delete from private.lms_courses where id = course_id_arg;
    if not found then raise exception 'Formation introuvable.' using errcode = '22023'; end if;
    perform private.admin_log(member_id, command, 'lms_course', course_id_arg::text, 'success', '{}'::jsonb);
    return jsonb_build_object('deleted', true);

  elsif command = 'admin-lms-module-save' then
    module_id_arg := nullif(payload ->> 'moduleId', '')::uuid;
    course_id_arg := (payload ->> 'courseId')::uuid;
    text_arg := private.lms_require_text(payload ->> 'title', 160, 'Le titre du module');
    text_arg2 := private.lms_optional_text(payload ->> 'description', 2000, 'La description du module');
    bool_arg := coalesce((payload ->> 'published')::boolean, false);
    if not exists (select 1 from private.lms_courses where id = course_id_arg) then
      raise exception 'Formation introuvable.' using errcode = '22023';
    end if;
    if module_id_arg is null then
      select coalesce(max(position) + 1, 0) into ord from private.lms_modules where course_id = course_id_arg;
      insert into private.lms_modules (course_id, title, description, position, published)
      values (course_id_arg, text_arg, text_arg2, ord, bool_arg) returning id into new_id;
    else
      update private.lms_modules set title = text_arg, description = text_arg2, published = bool_arg
      where id = module_id_arg and course_id = course_id_arg;
      if not found then raise exception 'Module introuvable.' using errcode = '22023'; end if;
      new_id := module_id_arg;
    end if;
    perform private.admin_log(member_id, command, 'lms_module', new_id::text, 'success', jsonb_build_object('courseId', course_id_arg));
    return jsonb_build_object('moduleId', new_id);

  elsif command = 'admin-lms-module-delete' then
    module_id_arg := (payload ->> 'moduleId')::uuid;
    select course_id into course_id_arg from private.lms_modules where id = module_id_arg;
    if course_id_arg is null then raise exception 'Module introuvable.' using errcode = '22023'; end if;
    delete from private.lms_modules where id = module_id_arg;
    if course_id_arg is not null then
      perform private.lms_recalculate_all_course(course_id_arg);
    end if;
    perform private.admin_log(member_id, command, 'lms_module', module_id_arg::text, 'success', '{}'::jsonb);
    return jsonb_build_object('deleted', true);

  elsif command = 'admin-lms-module-move' then
    module_id_arg := (payload ->> 'moduleId')::uuid;
    direction_arg := payload ->> 'direction';
    if direction_arg not in ('up', 'down') then raise exception 'Déplacement invalide.' using errcode = '22023'; end if;
    select course_id, position into course_id_arg, ord from private.lms_modules where id = module_id_arg;
    if course_id_arg is null then raise exception 'Module introuvable.' using errcode = '22023'; end if;
    select id, position into module_id_arg, int_arg from private.lms_modules
    where course_id = course_id_arg and id <> module_id_arg
      and ((direction_arg = 'up' and position < ord) or (direction_arg = 'down' and position > ord))
    order by case when direction_arg = 'up' then position end desc, case when direction_arg = 'down' then position end asc
    limit 1;
    if module_id_arg is not null then
      update private.lms_modules set position = case when id = (payload ->> 'moduleId')::uuid then int_arg else ord end
      where id in ((payload ->> 'moduleId')::uuid, module_id_arg);
    end if;
    return jsonb_build_object('moved', module_id_arg is not null);

  elsif command = 'admin-lms-lesson-save' then
    lesson_id_arg := nullif(payload ->> 'lessonId', '')::uuid;
    module_id_arg := (payload ->> 'moduleId')::uuid;
    select course_id into course_id_arg from private.lms_modules where id = module_id_arg;
    if course_id_arg is null then raise exception 'Module introuvable.' using errcode = '22023'; end if;
    text_arg := private.lms_require_text(payload ->> 'title', 160, 'Le titre de la leçon');
    text_arg2 := private.lms_optional_text(payload ->> 'description', 2000, 'La description de la leçon');
    kind_arg := payload ->> 'kind';
    if kind_arg not in ('video', 'text', 'pdf') then raise exception 'Type de leçon invalide.' using errcode = '22023'; end if;
    text_arg3 := private.lms_optional_text(payload ->> 'contentMd', 60000, 'Le contenu de la leçon');
    if kind_arg = 'text' and char_length(text_arg3) < 1 then
      raise exception 'Le contenu texte de la leçon est requis.' using errcode = '22023';
    end if;
    asset_id_arg := nullif(payload ->> 'assetId', '')::uuid;
    if kind_arg in ('video', 'pdf') then
      if asset_id_arg is null or not exists (select 1 from private.lms_assets where id = asset_id_arg and kind = kind_arg) then
        raise exception 'Ajoutez un fichier valide correspondant au type de la leçon.' using errcode = '22023';
      end if;
    else
      asset_id_arg := null;
    end if;
    int_arg := coalesce((payload ->> 'durationSeconds')::integer, 0);
    if int_arg < 0 or int_arg > 86400 then raise exception 'Durée de la vidéo invalide.' using errcode = '22023'; end if;
    bool_arg := coalesce((payload ->> 'published')::boolean, false);
    new_id := nullif(payload ->> 'prerequisiteLessonId', '')::uuid;
    if new_id is not null and not exists (
      select 1 from private.lms_lessons l join private.lms_modules m on m.id = l.module_id
      where l.id = new_id and m.course_id = course_id_arg
    ) then
      raise exception 'Le prérequis doit être une leçon de la même formation.' using errcode = '22023';
    end if;
    if lesson_id_arg is not null and not exists (
      select 1 from private.lms_lessons l join private.lms_modules m on m.id = l.module_id
      where l.id = lesson_id_arg and m.course_id = course_id_arg
    ) then
      raise exception 'La leçon n’appartient pas à cette formation.' using errcode = '22023';
    end if;
    if lesson_id_arg is null then
      select coalesce(max(position) + 1, 0) into ord from private.lms_lessons where module_id = module_id_arg;
      insert into private.lms_lessons (module_id, title, description, kind, content_md, asset_id, duration_seconds, position, published, prerequisite_lesson_id)
      values (module_id_arg, text_arg, text_arg2, kind_arg, text_arg3, asset_id_arg, int_arg, ord, bool_arg, new_id)
      returning id into lesson_id_arg;
    else
      update private.lms_lessons set
        module_id = module_id_arg, title = text_arg, description = text_arg2, kind = kind_arg,
        content_md = text_arg3, asset_id = asset_id_arg, duration_seconds = int_arg,
        published = bool_arg, prerequisite_lesson_id = new_id
      where id = lesson_id_arg and exists (
        select 1 from private.lms_modules m where m.id = module_id_arg
          and m.course_id = (select m2.course_id from private.lms_lessons l2 join private.lms_modules m2 on m2.id = l2.module_id where l2.id = lesson_id_arg)
      );
      if not found then raise exception 'Leçon introuvable.' using errcode = '22023'; end if;
    end if;
    perform private.lms_recalculate_all_course(course_id_arg);
    perform private.admin_log(member_id, command, 'lms_lesson', lesson_id_arg::text, 'success', jsonb_build_object('courseId', course_id_arg, 'kind', kind_arg));
    return jsonb_build_object('lessonId', lesson_id_arg);

  elsif command = 'admin-lms-lesson-delete' then
    lesson_id_arg := (payload ->> 'lessonId')::uuid;
    select m.course_id into course_id_arg from private.lms_lessons l join private.lms_modules m on m.id = l.module_id where l.id = lesson_id_arg;
    if course_id_arg is null then raise exception 'Leçon introuvable.' using errcode = '22023'; end if;
    delete from private.lms_lessons where id = lesson_id_arg;
    perform private.lms_recalculate_all_course(course_id_arg);
    perform private.admin_log(member_id, command, 'lms_lesson', lesson_id_arg::text, 'success', '{}'::jsonb);
    return jsonb_build_object('deleted', true);

  elsif command = 'admin-lms-lesson-publish' then
    lesson_id_arg := (payload ->> 'lessonId')::uuid;
    bool_arg := (payload ->> 'published')::boolean;
    update private.lms_lessons l set published = bool_arg
    from private.lms_modules m where m.id = l.module_id and l.id = lesson_id_arg;
    if not found then raise exception 'Leçon introuvable.' using errcode = '22023'; end if;
    return jsonb_build_object('lessonId', lesson_id_arg, 'published', bool_arg);

  elsif command = 'admin-lms-lessons-reorder' then
    module_id_arg := (payload ->> 'moduleId')::uuid;
    if not exists (select 1 from private.lms_modules where id = module_id_arg) then
      raise exception 'Module introuvable.' using errcode = '22023';
    end if;
    select count(*) into int_arg from private.lms_lessons where module_id = module_id_arg;
    select count(distinct value) into int_arg2 from jsonb_array_elements_text(coalesce(payload -> 'lessonIds', '[]'::jsonb));
    select count(*) into int_arg3 from jsonb_array_elements_text(coalesce(payload -> 'lessonIds', '[]'::jsonb));
    if int_arg <> int_arg3 or int_arg2 <> int_arg3 then
      raise exception 'La liste des leçons est incomplète.' using errcode = '22023';
    end if;
    ord := 0;
    for item in select value from jsonb_array_elements_text(payload -> 'lessonIds') loop
      update private.lms_lessons set position = ord where id = (item #>> '{}')::uuid and module_id = module_id_arg;
      if not found then raise exception 'Leçon étrangère au module.' using errcode = '22023'; end if;
      ord := ord + 1;
    end loop;
    return jsonb_build_object('reordered', true);

  elsif command = 'admin-lms-asset-delete' then
    asset_id_arg := (payload ->> 'assetId')::uuid;
    if exists (select 1 from private.lms_courses where cover_asset_id = asset_id_arg)
      or exists (select 1 from private.lms_lessons where asset_id = asset_id_arg)
      or exists (select 1 from private.lms_lessons where content_md like '%asset:' || asset_id_arg::text || '%') then
      raise exception 'Ce fichier est encore utilisé par une formation ou une leçon.' using errcode = '22023';
    end if;
    delete from private.lms_assets where id = asset_id_arg returning storage_key into storage_key_out;
    if storage_key_out is null then raise exception 'Fichier introuvable.' using errcode = '22023'; end if;
    perform private.admin_log(member_id, command, 'lms_asset', asset_id_arg::text, 'success', '{}'::jsonb);
    return jsonb_build_object('deleted', true, 'storageKey', storage_key_out);

  elsif command = 'admin-lms-question-save' then
    question_id_arg := nullif(payload ->> 'questionId', '')::uuid;
    course_id_arg := (payload ->> 'courseId')::uuid;
    if not exists (select 1 from private.lms_courses where id = course_id_arg) then
      raise exception 'Formation introuvable.' using errcode = '22023';
    end if;
    kind_arg := payload ->> 'questionType';
    if kind_arg not in ('single', 'truefalse') then raise exception 'Type de question invalide.' using errcode = '22023'; end if;
    text_arg := private.lms_require_text(payload ->> 'prompt', 1000, 'La question');
    text_arg2 := private.lms_optional_text(payload ->> 'explanation', 1000, 'L’explication');
    if kind_arg = 'truefalse' then
      options_arg := '["Vrai","Faux"]'::jsonb;
    else
      options_arg := coalesce(payload -> 'options', '[]'::jsonb);
      if jsonb_typeof(options_arg) <> 'array' or jsonb_array_length(options_arg) not between 2 and 6 then
        raise exception 'Proposez entre 2 et 6 réponses.' using errcode = '22023';
      end if;
      select count(*) into int_arg from jsonb_array_elements_text(options_arg);
      if int_arg <> jsonb_array_length(options_arg) then raise exception 'Réponses invalides.' using errcode = '22023'; end if;
      for item in select value from jsonb_array_elements(options_arg) loop
        if char_length(btrim(item #>> '{}')) not between 1 and 300 then
          raise exception 'Chaque réponse doit contenir entre 1 et 300 caractères.' using errcode = '22023';
        end if;
      end loop;
    end if;
    int_arg := (payload ->> 'correctIndex')::integer;
    if int_arg is null or int_arg < 0 or int_arg >= jsonb_array_length(options_arg) then
      raise exception 'Bonne réponse invalide.' using errcode = '22023';
    end if;
    if question_id_arg is null then
      select coalesce(max(position) + 1, 0) into ord from private.lms_questions where course_id = course_id_arg;
      insert into private.lms_questions (course_id, question_type, prompt, options, correct_index, explanation, position)
      values (course_id_arg, kind_arg, text_arg, options_arg, int_arg, text_arg2, ord) returning id into new_id;
    else
      update private.lms_questions set question_type = kind_arg, prompt = text_arg, options = options_arg,
        correct_index = int_arg, explanation = text_arg2
      where id = question_id_arg and course_id = course_id_arg;
      if not found then raise exception 'Question introuvable.' using errcode = '22023'; end if;
      new_id := question_id_arg;
    end if;
    perform private.admin_log(member_id, command, 'lms_question', new_id::text, 'success', jsonb_build_object('courseId', course_id_arg));
    return jsonb_build_object('questionId', new_id);

  elsif command = 'admin-lms-question-delete' then
    question_id_arg := (payload ->> 'questionId')::uuid;
    delete from private.lms_questions where id = question_id_arg;
    if not found then raise exception 'Question introuvable.' using errcode = '22023'; end if;
    perform private.admin_log(member_id, command, 'lms_question', question_id_arg::text, 'success', '{}'::jsonb);
    return jsonb_build_object('deleted', true);
  end if;

  raise exception 'Action inconnue.' using errcode = '22023';
end;
$$;
revoke all on function public.portal_lms_admin_command(text, text) from public;
grant execute on function public.portal_lms_admin_command(text, text) to authenticated;

create function private.lms_recalculate_all_course(p_course uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_user uuid;
begin
  for target_user in select user_id from private.lms_enrollments where course_id = p_course loop
    perform private.lms_recalculate_enrollment(p_course, target_user);
  end loop;
end;
$$;
revoke all on function private.lms_recalculate_all_course(uuid) from public;

create function private.lms_member_course_json(p_course uuid, p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  course_row private.lms_courses%rowtype;
  enrolled_at_val timestamptz;
  completed_at_val timestamptz;
  last_accessed_val timestamptz;
  total_lessons integer := 0;
  done_lessons integer := 0;
  total_modules integer := 0;
  done_modules integer := 0;
  attempts_used integer := 0;
  best_score integer;
  passed_before boolean := false;
  certificate_json jsonb;
  modules_json jsonb;
begin
  select * into course_row from private.lms_courses where id = p_course;
  if not found then return null; end if;
  select e.enrolled_at, e.completed_at, e.last_accessed_at
  into enrolled_at_val, completed_at_val, last_accessed_val
  from private.lms_enrollments e where e.course_id = p_course and e.user_id = p_user;

  select count(*)::int,
    count(*) filter (where p.completed_at is not null)::int
  into total_lessons, done_lessons
  from private.lms_lessons l
  join private.lms_modules m on m.id = l.module_id
  left join private.lms_lesson_progress p on p.lesson_id = l.id and p.user_id = p_user and p.course_id = p_course
  where m.course_id = p_course and m.published and l.published;

  select count(*)::int,
    count(*) filter (where not exists (
      select 1 from private.lms_lessons l
      left join private.lms_lesson_progress lp on lp.lesson_id = l.id and lp.user_id = p_user and lp.course_id = p_course
      where l.module_id = m.id and l.published and lp.completed_at is null
    ))::int
  into total_modules, done_modules
  from private.lms_modules m
  where m.course_id = p_course and m.published
    and exists (select 1 from private.lms_lessons l where l.module_id = m.id and l.published);

  select count(*)::int, max(a.score)
  into attempts_used, best_score
  from private.lms_attempts a where a.course_id = p_course and a.user_id = p_user;
  select exists (
    select 1 from private.lms_attempts a where a.course_id = p_course and a.user_id = p_user and a.passed
  ) into passed_before;

  select jsonb_build_object('code', c.code, 'issuedAt', c.issued_at)
  into certificate_json
  from private.lms_certificates c where c.course_id = p_course and c.user_id = p_user;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id, 'title', m.title, 'description', m.description, 'position', m.position,
    'completed', (
      exists (select 1 from private.lms_lessons l where l.module_id = m.id and l.published)
      and not exists (
        select 1 from private.lms_lessons l
        left join private.lms_lesson_progress p on p.lesson_id = l.id and p.user_id = p_user and p.course_id = p_course
        where l.module_id = m.id and l.published and p.completed_at is null
      )
    ),
    'lessons', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id, 'title', l.title, 'description', l.description, 'kind', l.kind,
        'contentMd', l.content_md, 'durationSeconds', l.duration_seconds,
        'position', l.position, 'prerequisiteLessonId', l.prerequisite_lesson_id,
        'completed', p.completed_at is not null,
        'positionSeconds', coalesce(p.position_seconds, 0),
        'asset', case when l.asset_id is null then null else private.lms_asset_json(l.asset_id) end
      ) order by l.position, l.created_at)
      from private.lms_lessons l
      left join private.lms_lesson_progress p on p.lesson_id = l.id and p.user_id = p_user and p.course_id = p_course
      where l.module_id = m.id and l.published
    ), '[]'::jsonb)
  ) order by m.position, m.created_at), '[]'::jsonb) into modules_json
  from private.lms_modules m where m.course_id = p_course and m.published;

  return jsonb_build_object(
    'id', course_row.id, 'title', course_row.title, 'description', course_row.description,
    'objectives', course_row.objectives, 'category', course_row.category, 'level', course_row.level,
    'estimatedMinutes', course_row.estimated_minutes, 'instructor', course_row.instructor,
    'cover', case when course_row.cover_asset_id is null then null else private.lms_asset_json(course_row.cover_asset_id) end,
    'publishedAt', course_row.published_at,
    'enrolled', enrolled_at_val is not null,
    'enrolledAt', enrolled_at_val, 'completedAt', completed_at_val, 'lastAccessedAt', last_accessed_val,
    'totalLessons', total_lessons, 'completedLessons', done_lessons,
    'totalModules', total_modules, 'completedModules', done_modules,
    'progressPercent', case when total_lessons > 0 then round(100.0 * done_lessons / total_lessons)::int else 0 end,
    'modules', modules_json,
    'images', coalesce((
      select jsonb_agg(private.lms_asset_json(a.id) order by a.created_at)
      from private.lms_assets a
      where a.kind = 'image' and exists (
        select 1 from private.lms_lessons l join private.lms_modules m on m.id = l.module_id
        where m.course_id = p_course and m.published and l.published
          and l.content_md like '%asset:' || a.id::text || '%'
      )
    ), '[]'::jsonb),
    'quiz', jsonb_build_object(
      'enabled', course_row.quiz_enabled,
      'passScore', course_row.quiz_pass_score,
      'maxAttempts', course_row.quiz_max_attempts,
      'attemptsUsed', attempts_used,
      'bestScore', best_score,
      'passed', passed_before,
      'questions', case when course_row.quiz_enabled then coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', q.id, 'questionType', q.question_type, 'prompt', q.prompt,
          'options', q.options, 'position', q.position
        ) order by q.position, q.created_at)
        from private.lms_questions q where q.course_id = p_course
      ), '[]'::jsonb) else '[]'::jsonb end
    ),
    'certificate', certificate_json
  );
end;
$$;
revoke all on function private.lms_member_course_json(uuid, uuid) from public;

create function public.portal_lms_member_snapshot(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  courses_json jsonb;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Portal access is not authorized' using errcode = '42501';
  end if;
  if exists (select 1 from public.member_profiles where user_id = member_id and suspended_at is not null) then
    raise exception 'Account is suspended' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, 'lms-member-read', member_id::text, member_id);
  select coalesce(jsonb_agg(private.lms_member_course_json(c.id, member_id) order by c.published_at desc nulls last, c.title), '[]'::jsonb)
  into courses_json
  from private.lms_courses c
  where private.lms_course_accessible(c.id, member_id);
  return jsonb_build_object('courses', courses_json, 'generatedAt', now());
end;
$$;
revoke all on function public.portal_lms_member_snapshot(text, text) from public;
grant execute on function public.portal_lms_member_snapshot(text, text) to authenticated;

create function public.portal_lms_member_command(proof_payload text, proof_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  payload jsonb;
  command text;
  course_id_arg uuid;
  lesson_id_arg uuid;
  position_arg integer;
  completed_arg boolean;
  answers_arg jsonb;
  item jsonb;
  question_row record;
  selected_index integer;
  total_questions integer := 0;
  correct_count integer := 0;
  score_arg integer := 0;
  passed_arg boolean := false;
  attempt_id_arg uuid;
  certificate_code text;
  cert_json jsonb;
  attempts_used integer := 0;
  max_attempts integer := 0;
  pass_score_arg integer := 0;
  quiz_enabled_arg boolean := false;
begin
  if member_id is null or not public.portal_user_is_verified() then
    raise exception 'Portal access is not authorized' using errcode = '42501';
  end if;
  if exists (select 1 from public.member_profiles where user_id = member_id and suspended_at is not null) then
    raise exception 'Account is suspended' using errcode = '42501';
  end if;
  if proof_payload is null or octet_length(proof_payload) > 32768 then
    raise exception 'Portal action is not authorized' using errcode = '42501';
  end if;
  payload := proof_payload::jsonb;
  command := payload ->> 'operation';
  if command is null or command not in ('lms-enroll', 'lms-lesson-progress', 'lms-quiz-submit') then
    raise exception 'Portal action is not authorized' using errcode = '42501';
  end if;
  payload := private.consume_portal_proof(proof_payload, proof_signature, command, member_id::text, member_id);
  course_id_arg := (payload ->> 'courseId')::uuid;
  if not private.lms_course_accessible(course_id_arg, member_id) then
    raise exception 'Cette formation n’est pas accessible.' using errcode = '42501';
  end if;

  if command = 'lms-enroll' then
    insert into private.lms_enrollments (course_id, user_id) values (course_id_arg, member_id)
    on conflict (course_id, user_id) do update set last_accessed_at = now();
    return jsonb_build_object('courseId', course_id_arg, 'enrolled', true);

  elsif command = 'lms-lesson-progress' then
    lesson_id_arg := (payload ->> 'lessonId')::uuid;
    position_arg := coalesce((payload ->> 'positionSeconds')::integer, 0);
    if position_arg < 0 or position_arg > 864000 then
      raise exception 'Position de lecture invalide.' using errcode = '22023';
    end if;
    completed_arg := coalesce((payload ->> 'completed')::boolean, false);
    if not exists (
      select 1 from private.lms_lessons l join private.lms_modules m on m.id = l.module_id
      where l.id = lesson_id_arg and m.course_id = course_id_arg and m.published and l.published
    ) then
      raise exception 'Leçon introuvable ou non publiée.' using errcode = '22023';
    end if;
    insert into private.lms_enrollments (course_id, user_id) values (course_id_arg, member_id)
    on conflict (course_id, user_id) do update set last_accessed_at = now();
    insert into private.lms_lesson_progress (course_id, user_id, lesson_id, position_seconds, completed_at, updated_at)
    values (course_id_arg, member_id, lesson_id_arg, position_arg, case when completed_arg then now() else null end, now())
    on conflict (user_id, lesson_id) do update set
      position_seconds = excluded.position_seconds,
      completed_at = case when completed_arg then coalesce(private.lms_lesson_progress.completed_at, now()) else private.lms_lesson_progress.completed_at end,
      updated_at = now();
    perform private.lms_recalculate_enrollment(course_id_arg, member_id);
    return jsonb_build_object('lessonId', lesson_id_arg, 'positionSeconds', position_arg, 'completed', completed_arg);

  elsif command = 'lms-quiz-submit' then
    select q.quiz_enabled, q.quiz_max_attempts, q.quiz_pass_score
    into quiz_enabled_arg, max_attempts, pass_score_arg from private.lms_courses q where q.id = course_id_arg;
    if not quiz_enabled_arg then
      raise exception 'Aucune évaluation n’est activée pour cette formation.' using errcode = '22023';
    end if;
    select count(*)::int into attempts_used from private.lms_attempts
    where course_id = course_id_arg and user_id = member_id;
    if attempts_used >= max_attempts then
      raise exception 'Nombre maximal de tentatives atteint.' using errcode = '22023';
    end if;
    select count(*)::int into total_questions from private.lms_questions where course_id = course_id_arg;
    if total_questions = 0 then
      raise exception 'Aucune question n’est enregistrée pour cette évaluation.' using errcode = '22023';
    end if;
    answers_arg := coalesce(payload -> 'answers', '[]'::jsonb);
    if jsonb_typeof(answers_arg) <> 'array' or jsonb_array_length(answers_arg) <> total_questions then
      raise exception 'Répondez à toutes les questions avant de valider.' using errcode = '22023';
    end if;
    insert into private.lms_enrollments (course_id, user_id) values (course_id_arg, member_id)
    on conflict (course_id, user_id) do update set last_accessed_at = now();
    select count(distinct a ->> 'questionId')::int into correct_count
    from jsonb_array_elements(answers_arg) as a;
    if correct_count <> total_questions then
      raise exception 'Chaque question doit recevoir une seule réponse.' using errcode = '22023';
    end if;
    correct_count := 0;
    for question_row in select q.id, q.options, q.correct_index from private.lms_questions q where q.course_id = course_id_arg loop
      select a into item from jsonb_array_elements(answers_arg) as a where a ->> 'questionId' = question_row.id::text;
      if item is null then
        raise exception 'Répondez à toutes les questions avant de valider.' using errcode = '22023';
      end if;
      selected_index := coalesce((item ->> 'selectedIndex')::integer, -1);
      if selected_index < 0 or selected_index >= jsonb_array_length(question_row.options) then
        raise exception 'Réponse invalide.' using errcode = '22023';
      end if;
      if selected_index = question_row.correct_index then
        correct_count := correct_count + 1;
      end if;
    end loop;
    score_arg := round(100.0 * correct_count / total_questions)::int;
    passed_arg := score_arg >= pass_score_arg;
    insert into private.lms_attempts (course_id, user_id, answers, score, passed)
    values (course_id_arg, member_id, answers_arg, score_arg, passed_arg)
    returning id into attempt_id_arg;
    if passed_arg then
      insert into private.lms_certificates (course_id, user_id, attempt_id, code)
      select course_id_arg, member_id, attempt_id_arg, 'HUM-LMS-' || upper(substr(md5(random()::text || clock_timestamp()::text || member_id::text), 1, 12))
      where not exists (select 1 from private.lms_certificates where course_id = course_id_arg and user_id = member_id);
    end if;
    select jsonb_build_object('code', c.code, 'issuedAt', c.issued_at) into cert_json
    from private.lms_certificates c where c.course_id = course_id_arg and c.user_id = member_id;
    perform private.lms_recalculate_enrollment(course_id_arg, member_id);
    return jsonb_build_object(
      'score', score_arg, 'passed', passed_arg, 'correctCount', correct_count,
      'totalQuestions', total_questions, 'attemptsUsed', attempts_used + 1,
      'passScore', pass_score_arg, 'certificate', cert_json
    );
  end if;
  raise exception 'Action inconnue.' using errcode = '22023';
end;
$$;
revoke all on function public.portal_lms_member_command(text, text) from public;
grant execute on function public.portal_lms_member_command(text, text) to authenticated;
