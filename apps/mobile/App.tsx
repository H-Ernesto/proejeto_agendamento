import { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
import {
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

type Role = 'admin' | 'doctor' | 'patient';
type AdminPage = 'dashboard' | 'appointments' | 'patients' | 'doctors' | 'specialties' | 'payments' | 'settings' | 'audit' | 'users';
type Patient = { id: string; full_name: string; cpf: string; phone?: string; active: boolean };
type Doctor = { id: string; full_name: string; crm: string; crm_state: string; active: boolean };
type Specialty = { id: string; name: string; description?: string; active: boolean };
type Appointment = {
  id: string;
  patient_id: string;
  starts_at: string;
  status: string;
  patients?: { full_name: string };
  doctors?: { full_name: string };
};
type Payment = { id: string; amount: number; method: string; status: string; patients?: { full_name: string } };
type Overview = {
  patients: number;
  doctors: number;
  specialties: number;
  appointmentsToday: number;
  appointmentsByStatus: Record<string, number>;
  pendingPayments: number;
  paidTotal: number;
};
type AuditEntry = { id: string; action: string; entity: string; created_at: string };
type UserProfile = { id: string; role: Role; full_name: string; created_at: string };
type AdminSettings = {
  clinic: {
    name: string;
    appointment_duration: number;
    min_advance_hours: number;
    max_future_days: number;
    cancellation_hours: number;
  } | null;
};

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const apiUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: {
          getItem: (key) => SecureStore.getItemAsync(key),
          setItem: (key, value) => SecureStore.setItemAsync(key, value),
          removeItem: (key) => SecureStore.deleteItemAsync(key),
        },
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

async function apiRequest<T>(path: string, method = 'GET', payload?: unknown): Promise<T> {
  if (!supabase || !apiUrl) {
    throw new Error('Configure as variaveis Supabase e EXPO_PUBLIC_API_URL no app mobile.');
  }
  const { data, error: sessionError } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (sessionError || !token) throw new Error('Sessao expirada. Entre novamente.');

  const response = await fetch(`${apiUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(payload ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error?.message ?? 'Falha ao carregar os dados.');
  return body as T;
}

export default function App() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  const [role, setRole] = useState<Role>('patient');
  const [displayName, setDisplayName] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState<AdminPage>('dashboard');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [clinicSettings, setClinicSettings] = useState<AdminSettings['clinic']>(null);
  const [patientName, setPatientName] = useState('');
  const [patientCpf, setPatientCpf] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [doctorCpf, setDoctorCpf] = useState('');
  const [doctorCrm, setDoctorCrm] = useState('');
  const [doctorCrmState, setDoctorCrmState] = useState('');
  const [specialtyName, setSpecialtyName] = useState('');
  const [patientUserId, setPatientUserId] = useState('');
  const [doctorUserId, setDoctorUserId] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [invitePasswordConfirm, setInvitePasswordConfirm] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('patient');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [settingsDuration, setSettingsDuration] = useState('30');
  const [settingsAdvance, setSettingsAdvance] = useState('24');
  const [settingsFuture, setSettingsFuture] = useState('60');
  const [settingsCancellation, setSettingsCancellation] = useState('24');

  async function loadPage(nextPage: AdminPage) {
    setPage(nextPage);
    setMessage('');
    setLoading(true);
    try {
      if (nextPage === 'dashboard') setOverview(await apiRequest<Overview>('/api/admin/overview'));
      if (nextPage === 'patients') setPatients(await apiRequest<Patient[]>('/api/patients'));
      if (nextPage === 'doctors') setDoctors(await apiRequest<Doctor[]>('/api/doctors'));
      if (nextPage === 'specialties') setSpecialties(await apiRequest<Specialty[]>('/api/specialties'));
      if (nextPage === 'appointments') setAppointments(await apiRequest<Appointment[]>('/api/appointments'));
      if (nextPage === 'payments') setPayments(await apiRequest<Payment[]>('/api/admin/payments'));
      if (nextPage === 'audit') setAuditLogs(await apiRequest<AuditEntry[]>('/api/admin/audit-logs'));
      if (nextPage === 'users') setUsers(await apiRequest<UserProfile[]>('/api/admin/users'));
      if (nextPage === 'payments') setAppointments(await apiRequest<Appointment[]>('/api/appointments'));
      if (nextPage === 'settings') {
        const settings = await apiRequest<AdminSettings>('/api/admin/settings');
        setClinicSettings(settings.clinic);
        setSettingsDuration(String(settings.clinic?.appointment_duration ?? 30));
        setSettingsAdvance(String(settings.clinic?.min_advance_hours ?? 24));
        setSettingsFuture(String(settings.clinic?.max_future_days ?? 60));
        setSettingsCancellation(String(settings.clinic?.cancellation_hours ?? 24));
      }
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : 'Erro inesperado ao carregar a area administrativa.');
    } finally {
      setLoading(false);
    }
  }

  async function login() {
    setMessage('');
    if (!supabase) {
      setMessage('Configure EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_ANON_KEY para autenticar.');
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        setMessage(error.message === 'Invalid login credentials'
          ? 'E-mail ou senha incorretos.'
          : `Falha no login: ${error.message}`);
        return;
      }
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role, full_name')
        .eq('id', data.user.id)
        .maybeSingle();
      if (profileError) {
        await supabase.auth.signOut();
        setMessage(`Login autenticado, mas nao foi possivel carregar o perfil: ${profileError.message}`);
        return;
      }
      if (!profile || !['admin', 'doctor', 'patient'].includes(profile.role)) {
        await supabase.auth.signOut();
        setMessage('Esta conta ainda nao possui um perfil valido no sistema.');
        return;
      }
      setRole(profile.role as Role);
      setDisplayName(profile.full_name ?? '');
      setAuthenticated(true);
      if (profile.role === 'admin') void loadPage('dashboard');
    } catch (loginError) {
      setMessage(loginError instanceof Error
        ? `Nao foi possivel conectar ao Supabase: ${loginError.message}`
        : 'Nao foi possivel conectar ao Supabase. Verifique a rede e as variaveis do Expo.');
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    await supabase?.auth.signOut();
    setAuthenticated(false);
    setRole('patient');
    setDisplayName('');
    setMessage('');
  }

  async function createRecord(path: string, payload: unknown, onSuccess: () => void) {
    setLoading(true);
    setMessage('');
    try {
      await apiRequest(path, 'POST', payload);
      onSuccess();
      await loadPage(page);
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : 'Falha ao salvar.');
    } finally {
      setLoading(false);
    }
  }

  async function updateStatus(id: string, status: string) {
    setLoading(true);
    setMessage('');
    try {
      await apiRequest(`/api/appointments/${id}/status`, 'PATCH', { status });
      setAppointments(await apiRequest<Appointment[]>('/api/appointments'));
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : 'Falha ao atualizar consulta.');
    } finally {
      setLoading(false);
    }
  }

  async function toggleActive(kind: 'patients' | 'doctors' | 'specialties', id: string, active: boolean) {
    setLoading(true);
    setMessage('');
    try {
      await apiRequest(`/api/${kind}/${id}`, 'PATCH', { active: !active });
      if (kind === 'patients') setPatients(await apiRequest<Patient[]>('/api/patients'));
      if (kind === 'doctors') setDoctors(await apiRequest<Doctor[]>('/api/doctors'));
      if (kind === 'specialties') setSpecialties(await apiRequest<Specialty[]>('/api/specialties'));
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : 'Falha ao atualizar cadastro.');
    } finally {
      setLoading(false);
    }
  }

  async function changeUserRole(id: string, nextRole: Role) {
    setLoading(true);
    setMessage('');
    try {
      await apiRequest(`/api/admin/users/${id}/role`, 'PATCH', { role: nextRole });
      setUsers(await apiRequest<UserProfile[]>('/api/admin/users'));
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : 'Falha ao alterar perfil.');
    } finally {
      setLoading(false);
    }
  }

  async function createUser() {
    if (invitePassword !== invitePasswordConfirm) {
      setMessage('As senhas nao conferem.');
      return;
    }
    if (invitePassword.length < 12) {
      setMessage('A senha inicial deve ter pelo menos 12 caracteres.');
      return;
    }
    await createRecord('/api/admin/users', {
      full_name: inviteName,
      email: inviteEmail,
      role: inviteRole,
      password: invitePassword,
    }, () => {
      setInviteName('');
      setInviteEmail('');
      setInvitePassword('');
      setInvitePasswordConfirm('');
    });
  }

  async function saveSettings() {
    setLoading(true);
    setMessage('');
    try {
      const saved = await apiRequest<AdminSettings['clinic']>('/api/admin/settings', 'PUT', {
        appointment_duration: Number(settingsDuration),
        min_advance_hours: Number(settingsAdvance),
        max_future_days: Number(settingsFuture),
        cancellation_hours: Number(settingsCancellation),
      });
      setClinicSettings(saved);
      setMessage('Configuracoes salvas.');
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : 'Falha ao salvar configuracoes.');
    } finally {
      setLoading(false);
    }
  }

  if (!authenticated) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar style="dark" />
        <ScrollView contentContainerStyle={styles.loginContent} keyboardShouldPersistTaps="handled">
          <View style={styles.loginLogo}><Text style={styles.loginLogoText}>CA</Text></View>
          <Text style={styles.loginTitle}>Acesse sua conta</Text>
          <Text style={styles.loginSubtitle}>Entre com seu e-mail e senha</Text>
          <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="E-mail" keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          <TextInput style={styles.input} value={password} onChangeText={setPassword} placeholder="Senha" secureTextEntry autoComplete="current-password" />
          {message ? <Text style={styles.notice}>{message}</Text> : null}
          <TouchableOpacity style={styles.primaryButton} onPress={login} disabled={loading}>
            {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.primaryButtonText}>Entrar</Text>}
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const adminNavigation: { key: AdminPage; title: string }[] = [
    { key: 'dashboard', title: 'Painel' },
    { key: 'appointments', title: 'Agenda' },
    { key: 'patients', title: 'Pacientes' },
    { key: 'doctors', title: 'Medicos' },
    { key: 'specialties', title: 'Especialidades' },
    { key: 'payments', title: 'Financeiro' },
    { key: 'settings', title: 'Configuracoes' },
    { key: 'audit', title: 'Auditoria' },
    { key: 'users', title: 'Usuarios' },
  ];

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <View style={styles.mobileHeader}>
        <View style={styles.logo}><Text style={styles.logoText}>CA</Text></View>
        <View style={styles.headerText}>
          <Text style={styles.brand}>CliniAgenda</Text>
          <Text style={styles.role}>{displayName || (role === 'admin' ? 'Administrador' : role === 'doctor' ? 'Medico' : 'Paciente')}</Text>
        </View>
        <TouchableOpacity onPress={logout} style={styles.logoutButton}><Text style={styles.logoutText}>Sair</Text></TouchableOpacity>
      </View>

      {role === 'admin' ? (
        <ScrollView horizontal style={styles.navScroll} contentContainerStyle={styles.navContent} showsHorizontalScrollIndicator={false}>
          {adminNavigation.map((item) => (
            <TouchableOpacity key={item.key} onPress={() => loadPage(item.key)} style={[styles.navButton, page === item.key && styles.navButtonActive]}>
              <Text style={[styles.navText, page === item.key && styles.navTextActive]}>{item.title}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : null}

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {message ? <Text style={styles.notice}>{message}</Text> : null}
        {loading ? <ActivityIndicator color="#0B66C3" style={styles.loader} /> : null}

        {role !== 'admin' ? (
          <View>
            <Text style={styles.eyebrow}>BEM-VINDO(A)</Text>
            <Text style={styles.title}>Sua clinica</Text>
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>{role === 'doctor' ? 'Area do medico' : 'Area do paciente'}</Text>
              <Text style={styles.sectionText}>Seu perfil esta autenticado. Os modulos mobile para este perfil ainda estao em desenvolvimento.</Text>
            </View>
          </View>
        ) : null}

        {role === 'admin' && page === 'dashboard' ? (
          <View>
            <Text style={styles.eyebrow}>ADMINISTRACAO</Text>
            <Text style={styles.title}>Painel da clinica</Text>
            <View style={styles.metricsGrid}>
              <Metric label="Consultas hoje" value={overview?.appointmentsToday ?? 0} />
              <Metric label="Pacientes" value={overview?.patients ?? 0} />
              <Metric label="Medicos ativos" value={overview?.doctors ?? 0} />
              <Metric label="Especialidades" value={overview?.specialties ?? 0} />
              <Metric label="Pagamentos pendentes" value={overview?.pendingPayments ?? 0} />
              <Metric label="Faturamento recebido" value={`R$ ${(overview?.paidTotal ?? 0).toFixed(2)}`} />
            </View>
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Consultas por status</Text>
              {Object.entries(overview?.appointmentsByStatus ?? {}).map(([status, total]) => (
                <Text key={status} style={styles.listText}>{status.replaceAll('_', ' ')}: {total}</Text>
              ))}
              {Object.keys(overview?.appointmentsByStatus ?? {}).length === 0 ? <Text style={styles.sectionText}>Nenhuma consulta cadastrada.</Text> : null}
            </View>
          </View>
        ) : null}

        {role === 'admin' && page === 'patients' ? (
          <View>
            <Text style={styles.title}>Pacientes</Text>
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Cadastrar paciente</Text>
              <TextInput style={styles.input} value={patientName} onChangeText={setPatientName} placeholder="Nome completo" />
              <TextInput style={styles.input} value={patientCpf} onChangeText={setPatientCpf} placeholder="CPF (11 numeros)" keyboardType="number-pad" />
              <TextInput style={styles.input} value={patientUserId} onChangeText={setPatientUserId} placeholder="ID do usuario Auth (opcional)" autoCapitalize="none" />
              <TouchableOpacity style={styles.primaryButton} onPress={() => createRecord('/api/patients', { full_name: patientName, cpf: patientCpf.replace(/\D/g, ''), user_id: patientUserId || null }, () => { setPatientName(''); setPatientCpf(''); setPatientUserId(''); })} disabled={loading}>
                <Text style={styles.primaryButtonText}>Cadastrar paciente</Text>
              </TouchableOpacity>
            </View>
            {patients.map((patient) => <View key={patient.id} style={styles.listCard}>
              <Text style={styles.sectionTitle}>{patient.full_name}</Text>
              <Text style={styles.sectionText}>CPF: {patient.cpf}</Text>
              <TouchableOpacity onPress={() => toggleActive('patients', patient.id, patient.active)}><Text style={styles.actionText}>{patient.active ? 'Desativar paciente' : 'Reativar paciente'}</Text></TouchableOpacity>
            </View>)}
          </View>
        ) : null}

        {role === 'admin' && page === 'doctors' ? (
          <View>
            <Text style={styles.title}>Medicos</Text>
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Cadastrar medico</Text>
              <TextInput style={styles.input} value={doctorName} onChangeText={setDoctorName} placeholder="Nome completo" />
              <TextInput style={styles.input} value={doctorCpf} onChangeText={setDoctorCpf} placeholder="CPF (11 numeros)" keyboardType="number-pad" />
              <TextInput style={styles.input} value={doctorUserId} onChangeText={setDoctorUserId} placeholder="ID do usuario Auth (opcional)" autoCapitalize="none" />
              <View style={styles.inlineInputs}>
                <TextInput style={[styles.input, styles.flexInput]} value={doctorCrm} onChangeText={setDoctorCrm} placeholder="CRM" />
                <TextInput style={[styles.input, styles.stateInput]} value={doctorCrmState} onChangeText={(value) => setDoctorCrmState(value.toUpperCase())} placeholder="UF" maxLength={2} autoCapitalize="characters" />
              </View>
              <TouchableOpacity style={styles.primaryButton} onPress={() => createRecord('/api/doctors', { full_name: doctorName, cpf: doctorCpf.replace(/\D/g, ''), user_id: doctorUserId || null, crm: doctorCrm, crm_state: doctorCrmState }, () => { setDoctorName(''); setDoctorCpf(''); setDoctorUserId(''); setDoctorCrm(''); setDoctorCrmState(''); })} disabled={loading}>
                <Text style={styles.primaryButtonText}>Cadastrar medico</Text>
              </TouchableOpacity>
            </View>
            {doctors.map((doctor) => <View key={doctor.id} style={styles.listCard}>
              <Text style={styles.sectionTitle}>{doctor.full_name}</Text>
              <Text style={styles.sectionText}>CRM {doctor.crm}/{doctor.crm_state}</Text>
              <TouchableOpacity onPress={() => toggleActive('doctors', doctor.id, doctor.active)}><Text style={styles.actionText}>{doctor.active ? 'Desativar medico' : 'Reativar medico'}</Text></TouchableOpacity>
            </View>)}
          </View>
        ) : null}

        {role === 'admin' && page === 'specialties' ? (
          <View>
            <Text style={styles.title}>Especialidades</Text>
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Cadastrar especialidade</Text>
              <TextInput style={styles.input} value={specialtyName} onChangeText={setSpecialtyName} placeholder="Nome da especialidade" />
              <TouchableOpacity style={styles.primaryButton} onPress={() => createRecord('/api/specialties', { name: specialtyName }, () => setSpecialtyName(''))} disabled={loading}>
                <Text style={styles.primaryButtonText}>Cadastrar especialidade</Text>
              </TouchableOpacity>
            </View>
            {specialties.map((specialty) => <View key={specialty.id} style={styles.listCard}>
              <Text style={styles.sectionTitle}>{specialty.name}</Text>
              <TouchableOpacity onPress={() => toggleActive('specialties', specialty.id, specialty.active)}><Text style={styles.actionText}>{specialty.active ? 'Desativar especialidade' : 'Reativar especialidade'}</Text></TouchableOpacity>
            </View>)}
          </View>
        ) : null}

        {role === 'admin' && page === 'appointments' ? (
          <View>
            <Text style={styles.title}>Agendamentos</Text>
            {appointments.map((appointment) => <View key={appointment.id} style={styles.listCard}>
              <Text style={styles.sectionTitle}>{new Date(appointment.starts_at).toLocaleString()}</Text>
              <Text style={styles.sectionText}>{appointment.patients?.full_name ?? 'Paciente'} · {appointment.doctors?.full_name ?? 'Medico'}</Text>
              <Text style={styles.statusText}>Status: {appointment.status.replaceAll('_', ' ')}</Text>
              {appointment.status === 'pendente' ? <View style={styles.inlineActions}>
                <TouchableOpacity style={styles.smallAction} onPress={() => updateStatus(appointment.id, 'confirmado')}><Text style={styles.smallActionText}>Confirmar</Text></TouchableOpacity>
                <TouchableOpacity style={styles.smallAction} onPress={() => updateStatus(appointment.id, 'recusado')}><Text style={styles.smallActionText}>Recusar</Text></TouchableOpacity>
              </View> : null}
            </View>)}
            {appointments.length === 0 ? <Text style={styles.sectionText}>Nenhum agendamento cadastrado.</Text> : null}
          </View>
        ) : null}

        {role === 'admin' && page === 'payments' ? (
          <View>
            <Text style={styles.title}>Financeiro</Text>
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Registrar pagamento presencial</Text>
              <TextInput style={styles.input} value={paymentAmount} onChangeText={setPaymentAmount} placeholder="Valor em reais" keyboardType="decimal-pad" />
              {appointments.map((appointment) => <View key={appointment.id} style={styles.paymentAction}>
                <Text style={styles.sectionText}>{appointment.patients?.full_name ?? 'Paciente'} · {new Date(appointment.starts_at).toLocaleDateString()}</Text>
                <TouchableOpacity style={styles.smallAction} onPress={() => createRecord('/api/payments', {
                  appointment_id: appointment.id,
                  patient_id: appointment.patient_id,
                  amount: Number(paymentAmount.replace(',', '.')),
                  method: 'presencial',
                  status: 'pago',
                }, () => setPaymentAmount(''))} disabled={loading || !paymentAmount}>
                  <Text style={styles.smallActionText}>Registrar recebido</Text>
                </TouchableOpacity>
              </View>)}
              {appointments.length === 0 ? <Text style={styles.sectionText}>Cadastre um agendamento antes de registrar pagamento.</Text> : null}
            </View>
            {payments.map((payment) => <View key={payment.id} style={styles.listCard}>
              <Text style={styles.sectionTitle}>{payment.patients?.full_name ?? 'Paciente'} · R$ {Number(payment.amount).toFixed(2)}</Text>
              <Text style={styles.sectionText}>{payment.method} · {payment.status}</Text>
            </View>)}
            {payments.length === 0 ? <Text style={styles.sectionText}>Nenhum pagamento cadastrado.</Text> : null}
          </View>
        ) : null}

        {role === 'admin' && page === 'settings' ? (
          <View>
            <Text style={styles.title}>Configuracoes</Text>
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>{clinicSettings?.name ?? 'Clinica'}</Text>
              <Text style={styles.fieldLabel}>Duracao da consulta (minutos)</Text>
              <TextInput style={styles.input} value={settingsDuration} onChangeText={setSettingsDuration} keyboardType="number-pad" />
              <Text style={styles.fieldLabel}>Antecedencia minima (horas)</Text>
              <TextInput style={styles.input} value={settingsAdvance} onChangeText={setSettingsAdvance} keyboardType="number-pad" />
              <Text style={styles.fieldLabel}>Maximo de dias futuros</Text>
              <TextInput style={styles.input} value={settingsFuture} onChangeText={setSettingsFuture} keyboardType="number-pad" />
              <Text style={styles.fieldLabel}>Prazo de cancelamento (horas)</Text>
              <TextInput style={styles.input} value={settingsCancellation} onChangeText={setSettingsCancellation} keyboardType="number-pad" />
              <TouchableOpacity style={styles.primaryButton} onPress={saveSettings} disabled={loading}><Text style={styles.primaryButtonText}>Salvar configuracoes</Text></TouchableOpacity>
            </View>
          </View>
        ) : null}

        {role === 'admin' && page === 'audit' ? (
          <View>
            <Text style={styles.title}>Auditoria recente</Text>
            {auditLogs.map((entry) => <View key={entry.id} style={styles.listCard}>
              <Text style={styles.sectionTitle}>{entry.action} · {entry.entity}</Text>
              <Text style={styles.sectionText}>{new Date(entry.created_at).toLocaleString()}</Text>
            </View>)}
            {auditLogs.length === 0 ? <Text style={styles.sectionText}>Nenhum registro de auditoria.</Text> : null}
          </View>
        ) : null}

        {role === 'admin' && page === 'users' ? (
          <View>
            <Text style={styles.title}>Usuarios e perfis</Text>
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Criar conta</Text>
              <TextInput style={styles.input} value={inviteName} onChangeText={setInviteName} placeholder="Nome completo" />
              <TextInput style={styles.input} value={inviteEmail} onChangeText={setInviteEmail} placeholder="E-mail" keyboardType="email-address" autoCapitalize="none" />
              <TextInput style={styles.input} value={invitePassword} onChangeText={setInvitePassword} placeholder="Senha inicial (minimo 12 caracteres)" secureTextEntry autoComplete="new-password" />
              <TextInput style={styles.input} value={invitePasswordConfirm} onChangeText={setInvitePasswordConfirm} placeholder="Confirme a senha inicial" secureTextEntry autoComplete="new-password" />
              <View style={styles.inlineActions}>
                {(['patient', 'doctor', 'admin'] as Role[]).map((value) => <TouchableOpacity key={value} onPress={() => setInviteRole(value)} style={[styles.smallAction, inviteRole === value && styles.smallActionSelected]}><Text style={[styles.smallActionText, inviteRole === value && styles.smallActionTextSelected]}>{value === 'patient' ? 'Paciente' : value === 'doctor' ? 'Medico' : 'Admin'}</Text></TouchableOpacity>)}
              </View>
              <Text style={styles.sectionText}>A senha e enviada ao Supabase Auth e nao e armazenada no aplicativo ou no banco da clinica.</Text>
              <TouchableOpacity style={styles.primaryButton} onPress={createUser} disabled={loading}>
                <Text style={styles.primaryButtonText}>Criar conta</Text>
              </TouchableOpacity>
            </View>
            {users.map((user) => <View key={user.id} style={styles.listCard}>
              <Text style={styles.sectionTitle}>{user.full_name}</Text>
              <Text style={styles.sectionText}>Perfil: {user.role} · ID: {user.id}</Text>
              <View style={styles.inlineActions}>
                {(['admin', 'doctor', 'patient'] as Role[]).filter((value) => value !== user.role).map((value) => <TouchableOpacity key={value} style={styles.smallAction} onPress={() => changeUserRole(user.id, value)} disabled={loading}>
                  <Text style={styles.smallActionText}>{value === 'admin' ? 'Definir admin' : value === 'doctor' ? 'Definir medico' : 'Definir paciente'}</Text>
                </TouchableOpacity>)}
              </View>
            </View>)}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return <View style={styles.metric}><Text style={styles.metricLabel}>{label}</Text><Text style={styles.metricValue}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F4F7FB' },
  loginContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 40 },
  loginLogo: { width: 56, height: 56, borderRadius: 16, backgroundColor: '#0B66C3', alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  loginLogoText: { color: '#FFF', fontWeight: '800', fontSize: 18 },
  loginTitle: { fontSize: 28, fontWeight: '800', color: '#1D2A3B' },
  loginSubtitle: { marginTop: 6, marginBottom: 24, color: '#7D8A9B' },
  input: { height: 48, borderWidth: 1, borderColor: '#DDE5EF', borderRadius: 9, backgroundColor: '#FFF', paddingHorizontal: 12, marginTop: 10, color: '#243449' },
  primaryButton: { minHeight: 48, borderRadius: 9, backgroundColor: '#0B66C3', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginTop: 12 },
  primaryButtonText: { color: '#FFF', fontWeight: '800', fontSize: 15 },
  notice: { borderRadius: 8, backgroundColor: '#FFF1F1', color: '#A82B2B', padding: 12, marginBottom: 8, fontSize: 13 },
  mobileHeader: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#E7ECF3' },
  logo: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#0B66C3', alignItems: 'center', justifyContent: 'center' },
  logoText: { color: '#FFF', fontWeight: '800' },
  headerText: { flex: 1 },
  brand: { color: '#1D2A3B', fontWeight: '800', fontSize: 16 },
  role: { color: '#8794A5', fontSize: 12, marginTop: 2 },
  logoutButton: { paddingHorizontal: 12, paddingVertical: 8 },
  logoutText: { color: '#A64D4D', fontWeight: '700' },
  navScroll: { flexGrow: 0, backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#E7ECF3' },
  navContent: { paddingHorizontal: 10, paddingVertical: 9, gap: 7 },
  navButton: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: '#F2F5F9' },
  navButtonActive: { backgroundColor: '#0B66C3' },
  navText: { fontSize: 12, color: '#546579', fontWeight: '700' },
  navTextActive: { color: '#FFF' },
  content: { padding: 18, gap: 12 },
  eyebrow: { color: '#8794A5', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  title: { color: '#1D2A3B', fontSize: 25, fontWeight: '800', marginBottom: 8 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metric: { width: '48%', minHeight: 104, borderRadius: 11, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E7ECF3', padding: 13, flexGrow: 1 },
  metricLabel: { color: '#8794A5', fontSize: 12 },
  metricValue: { color: '#1E3045', fontSize: 23, fontWeight: '800', marginTop: 12 },
  sectionCard: { borderRadius: 11, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E7ECF3', padding: 15, marginBottom: 11 },
  listCard: { borderRadius: 10, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E7ECF3', padding: 14, marginBottom: 9 },
  sectionTitle: { color: '#1D2A3B', fontSize: 15, fontWeight: '800' },
  sectionText: { color: '#7C8999', marginTop: 6, lineHeight: 19, fontSize: 13 },
  listText: { color: '#536276', marginTop: 8, fontSize: 13 },
  actionText: { color: '#0B66C3', fontWeight: '700', marginTop: 12, fontSize: 13 },
  statusText: { color: '#526276', marginTop: 7, fontSize: 12, textTransform: 'capitalize' },
  inlineInputs: { flexDirection: 'row', gap: 9 },
  flexInput: { flex: 1 },
  stateInput: { width: 76 },
  inlineActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  smallAction: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 7, backgroundColor: '#EDF5FF' },
  smallActionText: { color: '#0B66C3', fontSize: 12, fontWeight: '800' },
  smallActionSelected: { backgroundColor: '#0B66C3' },
  smallActionTextSelected: { color: '#FFF' },
  paymentAction: { borderTopWidth: 1, borderTopColor: '#EDF1F5', paddingTop: 9, marginTop: 9 },
  fieldLabel: { color: '#536276', fontSize: 12, fontWeight: '700', marginTop: 10 },
  loader: { marginVertical: 4 },
});
