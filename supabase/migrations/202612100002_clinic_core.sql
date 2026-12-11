create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.specialties (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  cpf text not null unique,
  birth_date date,
  sex text,
  phone text,
  email text,
  address text,
  health_insurance text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.doctors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  cpf text not null unique,
  crm text not null,
  crm_state text not null,
  phone text,
  email text,
  photo_url text,
  bio text,
  appointment_type text not null default 'presencial'
    check (appointment_type in ('presencial','online','ambos')),
  teleconsultation_url text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (crm, crm_state)
);

create table if not exists public.doctor_specialties (
  doctor_id uuid not null references public.doctors(id) on delete cascade,
  specialty_id uuid not null references public.specialties(id) on delete cascade,
  primary key (doctor_id, specialty_id)
);

create table if not exists public.clinic_settings (
  id integer primary key default 1 check (id = 1),
  name text not null default 'Clinica',
  appointment_duration integer not null default 30,
  min_advance_hours integer not null default 24,
  max_future_days integer not null default 60,
  cancellation_hours integer not null default 24,
  required_patient_fields jsonb not null default '{"cpf":true,"birth_date":false,"phone":true,"email":true,"address":false,"health_insurance":false}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.clinic_working_hours (
  id uuid primary key default gen_random_uuid(),
  weekday integer not null check (weekday between 0 and 6),
  opens_at time not null,
  closes_at time not null,
  interval_start time,
  interval_end time,
  active boolean not null default true,
  unique (weekday)
);

create table if not exists public.appointment_settings (
  id integer primary key default 1 check (id = 1),
  default_duration_minutes integer not null default 30,
  max_future_days integer not null default 60,
  min_advance_minutes integer not null default 60,
  updated_at timestamptz not null default now()
);

create table if not exists public.doctor_blocked_days (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.doctors(id) on delete cascade,
  blocked_date date not null,
  reason text,
  unique (doctor_id, blocked_date)
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id),
  doctor_id uuid not null references public.doctors(id),
  specialty_id uuid references public.specialties(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  appointment_type text not null default 'presencial'
    check (appointment_type in ('presencial','online')),
  status text not null default 'pendente'
    check (status in ('pendente','confirmado','recusado','cancelado','concluido','nao_compareceu')),
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists appointments_doctor_slot_unique
  on public.appointments (doctor_id, starts_at)
  where status in ('pendente','confirmado');

create index if not exists appointments_patient_idx on public.appointments(patient_id, starts_at);
create index if not exists appointments_doctor_idx on public.appointments(doctor_id, starts_at);

create table if not exists public.appointment_history (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  previous_status text,
  status text not null,
  changed_by uuid references auth.users(id),
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.medical_records (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid unique references public.appointments(id) on delete cascade,
  patient_id uuid not null references public.patients(id),
  doctor_id uuid not null references public.doctors(id),
  observations text,
  clinical_information text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.medical_documents (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id),
  doctor_id uuid references public.doctors(id),
  appointment_id uuid references public.appointments(id),
  type text not null check (type in ('receita','exame','documento')),
  title text not null,
  storage_path text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid unique references public.appointments(id),
  patient_id uuid not null references public.patients(id),
  amount numeric(12,2) not null check (amount >= 0),
  method text not null,
  status text not null default 'pendente'
    check (status in ('pendente','pago','estornado')),
  paid_at timestamptz,
  notes text,
  registered_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id),
  action text not null,
  entity text not null,
  entity_id text,
  metadata jsonb,
  created_at timestamptz not null default now()
);

drop trigger if exists set_specialties_updated_at on public.specialties;
create trigger set_specialties_updated_at before update on public.specialties
for each row execute function public.set_updated_at();

drop trigger if exists set_patients_updated_at on public.patients;
create trigger set_patients_updated_at before update on public.patients
for each row execute function public.set_updated_at();

drop trigger if exists set_doctors_updated_at on public.doctors;
create trigger set_doctors_updated_at before update on public.doctors
for each row execute function public.set_updated_at();

alter table public.specialties enable row level security;
alter table public.patients enable row level security;
alter table public.doctors enable row level security;
alter table public.doctor_specialties enable row level security;
alter table public.clinic_settings enable row level security;
alter table public.clinic_working_hours enable row level security;
alter table public.appointment_settings enable row level security;
alter table public.doctor_blocked_days enable row level security;
alter table public.appointments enable row level security;
alter table public.appointment_history enable row level security;
alter table public.medical_records enable row level security;
alter table public.medical_documents enable row level security;
alter table public.payments enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

create policy "specialties_read" on public.specialties for select using (auth.uid() is not null);
create policy "specialties_admin" on public.specialties for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "patients_admin" on public.patients for all
  using (public.current_user_role() = 'admin' or user_id = auth.uid())
  with check (public.current_user_role() = 'admin' or user_id = auth.uid());

create policy "doctors_read" on public.doctors for select using (auth.uid() is not null);
create policy "doctors_admin" on public.doctors for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "notifications_own" on public.notifications for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "appointments_read" on public.appointments for select using (
  public.current_user_role() = 'admin'
  or exists (
    select 1 from public.patients
    where patients.id = appointments.patient_id and patients.user_id = auth.uid()
  )
  or exists (
    select 1 from public.doctors
    where doctors.id = appointments.doctor_id and doctors.user_id = auth.uid()
  )
);
create policy "appointments_admin" on public.appointments for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');
create policy "appointments_patient_create" on public.appointments for insert
  with check (
    public.current_user_role() = 'patient'
    and exists (
      select 1 from public.patients
      where patients.id = appointments.patient_id and patients.user_id = auth.uid()
    )
  );

create policy "appointment_history_read" on public.appointment_history for select using (
  public.current_user_role() = 'admin'
  or exists (
    select 1 from public.appointments a
    join public.patients p on p.id = a.patient_id
    where a.id = appointment_history.appointment_id and p.user_id = auth.uid()
  )
);

create policy "medical_records_restricted" on public.medical_records for all using (
  public.current_user_role() = 'admin'
  or exists (
    select 1 from public.doctors d
    where d.id = medical_records.doctor_id and d.user_id = auth.uid()
  )
);

create policy "medical_documents_restricted" on public.medical_documents for select using (
  public.current_user_role() = 'admin'
  or exists (
    select 1 from public.patients p
    where p.id = medical_documents.patient_id and p.user_id = auth.uid()
  )
  or exists (
    select 1 from public.doctors d
    where d.id = medical_documents.doctor_id and d.user_id = auth.uid()
  )
);

create policy "payments_admin" on public.payments for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

insert into storage.buckets (id, name, public)
values ('medical-documents', 'medical-documents', false)
on conflict (id) do nothing;
