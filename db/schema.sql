-- Kashf schema. Run with the owner role: `npm run db:migrate`.
-- The app connects as a separate role that does not own the tables, so every row-level
-- policy below applies to it. A query that forgets its clinic gets no rows, not everyone's.

create table clinics (
  id            uuid primary key default gen_random_uuid(),
  doctor_ar     text not null,
  doctor_en     text not null,
  specialty_ar  text not null,
  specialty_en  text not null,
  address_ar    text not null,
  address_en    text not null,
  phone         text not null,
  map_url       text check (map_url like 'https://%'),
  tz            text not null default 'Africa/Cairo',
  slot_min      int  not null default 20 check (slot_min between 5 and 120),
  fee_new       int  not null check (fee_new between 0 and 100000),
  fee_followup  int  not null check (fee_followup between 0 and 100000),
  -- Seven entries, Sunday first. Each is [from, to] in minutes after midnight, or null when closed.
  hours         jsonb not null check (jsonb_array_length(hours) = 7),
  demo_expires_at timestamptz,          -- null for a real clinic
  demo_seeded_at  timestamptz
);

-- One day that differs from the weekly hours: a holiday, other hours, or a running delay.
create table day_changes (
  clinic_id  uuid not null references clinics on delete cascade,
  day        date not null,
  closed     boolean not null default false,
  from_min   int check (from_min between 0 and 1440),
  to_min     int check (to_min between 0 and 1440),
  delay_min  int not null default 0 check (delay_min between 0 and 300),
  primary key (clinic_id, day),
  check ((from_min is null) = (to_min is null)),
  check (from_min < to_min)
);

create table users (
  id             uuid primary key default gen_random_uuid(),
  clinic_id      uuid not null references clinics on delete cascade,
  role           text not null check (role in ('doctor', 'reception')),
  name           text not null,
  email          text unique check (email = lower(email)),   -- null for demo users: they cannot sign in with a password
  password_hash  text,
  totp_secret    bytea,                                       -- encrypted
  totp_last_step bigint not null default 0                    -- a code works once
);
create index on users (clinic_id);

create table sessions (
  token_hash   bytea primary key,
  user_id      uuid not null references users on delete cascade,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  device       text not null default ''
);
create index on sessions (user_id);

create table patients (
  id          uuid primary key default gen_random_uuid(),
  clinic_id   uuid not null references clinics on delete cascade,
  name        text not null check (length(name) between 2 and 80),
  name_key    text not null,             -- spelling variants of one name share a key
  phone       text not null check (phone ~ '^01[0125][0-9]{8}$'),
  birth_year  int check (birth_year between 1900 and 2100),
  created_at  timestamptz not null default now(),
  unique (clinic_id, phone, name_key),
  unique (clinic_id, id)   -- lets the tables below require a patient of the same clinic
);

-- Allergies, conditions and regular medicines, encrypted. Doctor only.
create table medical (
  patient_id uuid primary key,
  clinic_id  uuid not null,
  record     bytea not null,
  foreign key (clinic_id, patient_id) references patients (clinic_id, id) on delete cascade
);
create index on medical (clinic_id);

create table appointments (
  id           uuid primary key default gen_random_uuid(),
  clinic_id    uuid not null references clinics on delete cascade,
  patient_id   uuid not null,
  day          date not null,
  slot         int  not null check (slot between 0 and 1439),
  number       int  not null check (number > 0),
  kind         text not null check (kind in ('new', 'followup')),
  status       text not null default 'booked'
               check (status in ('booked', 'arrived', 'in_room', 'done', 'cancelled', 'no_show')),
  urgent       boolean not null default false,
  source       text not null check (source in ('online', 'desk')),
  code         text not null,
  reason       bytea,                    -- encrypted, shown to the doctor only
  fee          int  not null check (fee >= 0),
  paid         int  check (paid >= 0),
  paid_method  text check (paid_method in ('cash', 'instapay', 'card')),
  paid_at      timestamptz,
  arrived_at   timestamptz,
  started_at   timestamptz,
  finished_at  timestamptz,
  created_at   timestamptz not null default now(),
  check ((paid is null) = (paid_at is null) and (paid is null) = (paid_method is null)),
  unique (clinic_id, id),
  foreign key (clinic_id, patient_id) references patients (clinic_id, id) on delete cascade
);
-- Two people can press "book" on the same time together. Only one of them can win.
create unique index one_booking_per_slot on appointments (clinic_id, day, slot)
  where status not in ('cancelled', 'no_show');
create unique index one_patient_in_room on appointments (clinic_id, day) where status = 'in_room';
create unique index one_number_per_day on appointments (clinic_id, day, number)
  where status not in ('cancelled', 'no_show');
create unique index one_code on appointments (clinic_id, code);
create index on appointments (patient_id, day);

-- Complaint, findings, diagnosis, notes and prescription, encrypted.
create table visits (
  appointment_id uuid primary key,
  clinic_id      uuid not null,
  patient_id     uuid not null,
  record         bytea not null,
  signed         boolean not null default false,   -- a draft until the doctor finishes; patients never see drafts
  updated_at     timestamptz not null default now(),
  foreign key (clinic_id, appointment_id) references appointments (clinic_id, id) on delete cascade,
  foreign key (clinic_id, patient_id) references patients (clinic_id, id) on delete cascade
);
create index on visits (patient_id);
create index on visits (clinic_id);

-- When a patient should come back. Reception needs this date without seeing the visit.
create table followups (
  patient_id uuid primary key,
  clinic_id  uuid not null,
  due_on     date not null,
  foreign key (clinic_id, patient_id) references patients (clinic_id, id) on delete cascade
);
create index on followups (clinic_id, due_on);

-- The doctor's own medicine list, built from what they prescribe. No patient data.
create table medicines (
  clinic_id uuid not null references clinics on delete cascade,
  name      text not null,
  dose      text not null default '',
  uses      int  not null default 1,
  primary key (clinic_id, name)
);

-- A patient's private link. Only the hash is stored, so a leaked database opens no link.
create table links (
  token_hash     bytea primary key,
  clinic_id      uuid not null,
  appointment_id uuid not null,
  expires_at     timestamptz not null,
  foreign key (clinic_id, appointment_id) references appointments (clinic_id, id) on delete cascade
);
create index on links (appointment_id);

create table audit (
  id         bigint generated always as identity primary key,
  clinic_id  uuid not null references clinics on delete cascade,
  at         timestamptz not null default now(),
  actor      text not null,
  action     text not null,
  patient_id uuid,
  detail     text not null default ''
);
create index on audit (clinic_id, id desc);

create table rate_limits (
  key       text primary key,
  hits      int not null,
  resets_at timestamptz not null
);

-- Row-level security ---------------------------------------------------------------------------

create function app_clinic() returns uuid language sql stable
  as $$ select nullif(current_setting('app.clinic', true), '')::uuid $$;
create function app_role() returns text language sql stable
  as $$ select coalesce(current_setting('app.role', true), '') $$;
create function app_appointment() returns uuid language sql stable
  as $$ select nullif(current_setting('app.appointment', true), '')::uuid $$;

do $$
declare t text;
begin
  foreach t in array array['day_changes', 'patients', 'appointments', 'followups', 'medicines', 'audit'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own_clinic on %I using (clinic_id = app_clinic()) with check (clinic_id = app_clinic())', t);
  end loop;
end $$;

-- Reception cannot read medical data, even through a bug in the app.
alter table medical enable row level security;
create policy doctor_only on medical
  using (clinic_id = app_clinic() and app_role() = 'doctor')
  with check (clinic_id = app_clinic() and app_role() = 'doctor');

alter table visits enable row level security;
create policy doctor_all on visits
  using (clinic_id = app_clinic() and app_role() = 'doctor')
  with check (clinic_id = app_clinic() and app_role() = 'doctor');
create policy patient_own on visits for select
  using (clinic_id = app_clinic() and app_role() = 'patient' and appointment_id = app_appointment() and signed);

alter table clinics enable row level security;
create policy read_all on clinics for select using (true);
create policy add on clinics for insert with check (demo_expires_at is not null);   -- the app may only add demos
create policy change_own on clinics for update
  using (id = app_clinic() and app_role() in ('doctor', 'system')) with check (id = app_clinic());
create policy drop_expired_demo on clinics for delete using (demo_expires_at < now());

-- Privileges -------------------------------------------------------------------------------------

grant usage on schema public to kashf_app;
grant select, insert, update, delete on
  clinics, day_changes, users, sessions, patients, medical, appointments, visits, followups,
  medicines, links, rate_limits to kashf_app;
grant select, insert on audit to kashf_app;   -- no update, no delete: the log cannot be rewritten
