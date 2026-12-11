grant select, insert, update, delete on table
  public.profiles,
  public.specialties,
  public.patients,
  public.doctors,
  public.doctor_specialties,
  public.clinic_settings,
  public.clinic_working_hours,
  public.appointment_settings,
  public.doctor_blocked_days,
  public.appointments,
  public.appointment_history,
  public.medical_records,
  public.medical_documents,
  public.payments,
  public.notifications,
  public.audit_logs
to authenticated;

create policy "profiles_admin_read"
  on public.profiles for select
  using (public.current_user_role() = 'admin');

create policy "doctor_specialties_admin"
  on public.doctor_specialties for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "clinic_settings_admin"
  on public.clinic_settings for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "clinic_working_hours_admin"
  on public.clinic_working_hours for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "appointment_settings_admin"
  on public.appointment_settings for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "doctor_blocked_days_admin"
  on public.doctor_blocked_days for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "medical_documents_admin"
  on public.medical_documents for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "notifications_admin"
  on public.notifications for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "appointment_history_admin_read"
  on public.appointment_history for select
  using (public.current_user_role() = 'admin');

create policy "audit_logs_admin_read"
  on public.audit_logs for select
  using (public.current_user_role() = 'admin');

create policy "medical_documents_storage_admin"
  on storage.objects for all
  using (
    bucket_id = 'medical-documents'
    and public.current_user_role() = 'admin'
  )
  with check (
    bucket_id = 'medical-documents'
    and public.current_user_role() = 'admin'
  );
