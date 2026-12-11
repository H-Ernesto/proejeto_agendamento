import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  CalendarDays, ChevronRight, ClipboardList, LayoutDashboard, LogOut,
  Menu, Stethoscope, Users, UserRound, Settings, Bell, Search,
  Plus, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, CreditCard,
  History, UserCog,
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import './App.css'

type Role = 'admin' | 'doctor' | 'patient'
type Page = 'dashboard' | 'appointments' | 'patients' | 'doctors' | 'specialties' | 'payments' | 'settings' | 'audit' | 'users'

type Specialty = { id: string; name: string; description?: string; active: boolean }
type Patient = { id: string; full_name: string; cpf: string; email?: string; phone?: string; active: boolean }
type Doctor = { id: string; full_name: string; crm: string; crm_state: string; active: boolean }
type Appointment = {
  id: string
  patient_id: string
  starts_at: string
  ends_at: string
  status: string
  appointment_type: string
  patients?: { full_name: string }
  doctors?: { full_name: string }
  specialties?: { name: string }
}
type Payment = {
  id: string
  appointment_id: string
  amount: number
  method: string
  status: string
  patients?: { full_name: string }
  appointments?: { starts_at: string; doctors?: { full_name: string } }
}
type AuditEntry = { id: string; action: string; entity: string; entity_id: string; created_at: string }
type UserProfile = { id: string; role: Role; full_name: string; created_at: string }
type Overview = {
  patients: number
  doctors: number
  specialties: number
  appointmentsToday: number
  appointmentsByStatus: Record<string, number>
  pendingPayments: number
  paidTotal: number
}
type AdminSettings = {
  clinic: {
    name: string
    appointment_duration: number
    min_advance_hours: number
    max_future_days: number
    cancellation_hours: number
  } | null
}

const apiUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:3001'

function App() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [authenticated, setAuthenticated] = useState(false)
  const [role, setRole] = useState<Role | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [page, setPage] = useState<Page>('dashboard')
  const [mobileMenu, setMobileMenu] = useState(false)
  const [specialties, setSpecialties] = useState<Specialty[]>([])
  const [patients, setPatients] = useState<Patient[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([])
  const [users, setUsers] = useState<UserProfile[]>([])
  const [overview, setOverview] = useState<Overview | null>(null)
  const [clinicSettings, setClinicSettings] = useState<AdminSettings['clinic']>(null)
  const [settingsName, setSettingsName] = useState('')
  const [settingsDuration, setSettingsDuration] = useState('30')
  const [settingsAdvance, setSettingsAdvance] = useState('24')
  const [settingsFuture, setSettingsFuture] = useState('60')
  const [settingsCancellation, setSettingsCancellation] = useState('24')
  const [invitePassword, setInvitePassword] = useState('')
  const [invitePasswordConfirm, setInvitePasswordConfirm] = useState('')

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    client.auth.getSession().then(async ({ data, error: sessionError }) => {
      if (sessionError) {
        setError('Nao foi possivel validar a sessao. Entre novamente.')
        return
      }
      if (!data.session) return
      try {
        const profileLoaded = await loadProfile(data.session.user.id)
        if (!profileLoaded) await client.auth.signOut()
      } catch {
        setError('Nao foi possivel carregar seu perfil. Tente novamente ou contate o administrador.')
      }
    }).catch(() => setError('Nao foi possivel conectar ao servico de autenticacao.'))
  }, [])

  async function loadProfile(userId: string): Promise<boolean> {
    if (!supabase) return false
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role, full_name')
      .eq('id', userId)
      .maybeSingle()
    if (profileError) {
      throw new Error(`Erro Supabase ${profileError.code}: ${profileError.message}`)
    }
    if (!profile) {
      setError('Login autenticado, mas este usuario ainda nao tem perfil cadastrado. Peça ao administrador para criar o perfil no Supabase.')
      return false
    }
    if (!['admin', 'doctor', 'patient'].includes(profile.role)) {
      setError('O perfil desta conta esta invalido. Contate o administrador da clinica.')
      return false
    }

    setRole(profile.role as Role)
    setDisplayName(profile.full_name)
    setAuthenticated(true)
    void (async () => {
      try {
        setAppointments(await apiGet<Appointment[]>('/api/appointments'))
        if (profile.role === 'admin') {
          setOverview(await apiGet<Overview>('/api/admin/overview'))
        }
        setError('')
      } catch {
        setError('Login realizado. O backend ou suas credenciais de servidor ainda nao estao configurados para carregar os dados.')
      }
    })()
    return true
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!isSupabaseConfigured || !supabase) {
      setError('A autenticacao ainda nao foi configurada. Informe as variaveis do Supabase.')
      return
    }
    setLoading(true)
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (authError) {
        setError(authError.message === 'Invalid login credentials'
          ? 'E-mail ou senha incorretos.'
          : `Falha no login: ${authError.message}`)
        return
      }
      const profileLoaded = await loadProfile(data.user.id)
      if (!profileLoaded) await supabase.auth.signOut()
    } catch (loginError) {
      setError(loginError instanceof Error
        ? `Nao foi possivel concluir o login: ${loginError.message}`
        : 'Nao foi possivel conectar ao Supabase. Verifique a URL e a chave publica.')
    } finally {
      setLoading(false)
    }
  }

  async function logout() {
    await supabase?.auth.signOut()
    setAuthenticated(false)
    setRole(null)
  }

  async function apiRequest<T>(path: string, method = 'GET', payload?: unknown): Promise<T> {
    if (!supabase) throw new Error('Supabase nao configurado.')
    const { data, error: sessionError } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (sessionError) throw new Error(sessionError.message)
    if (!token) throw new Error('Sessao expirada.')
    const response = await fetch(`${apiUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(payload ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    })
    const body = await response.json()
    if (!response.ok) throw new Error(body.error?.message ?? 'Erro ao consultar dados.')
    return body as T
  }

  async function apiGet<T>(path: string): Promise<T> {
    return apiRequest<T>(path)
  }

  async function apiPost<T>(path: string, payload: unknown) {
    return apiRequest<T>(path, 'POST', payload)
  }

  async function openPage(nextPage: Page) {
    setPage(nextPage)
    setMobileMenu(false)
    setError('')
    setSuccess('')
    try {
      if (nextPage === 'dashboard') {
        setAppointments(await apiGet<Appointment[]>('/api/appointments'))
        if (role === 'admin') {
          setOverview(await apiGet<Overview>('/api/admin/overview'))
        }
      }
      if (nextPage === 'specialties') setSpecialties(await apiGet<Specialty[]>('/api/specialties'))
      if (nextPage === 'patients') setPatients(await apiGet<Patient[]>('/api/patients'))
      if (nextPage === 'doctors') setDoctors(await apiGet<Doctor[]>('/api/doctors'))
      if (nextPage === 'appointments') {
        setAppointments(await apiGet<Appointment[]>('/api/appointments'))
        if (role === 'patient' || role === 'admin') {
          setDoctors(await apiGet<Doctor[]>('/api/doctors'))
          setSpecialties(await apiGet<Specialty[]>('/api/specialties'))
        }
      }
      if (nextPage === 'payments') {
        setPayments(await apiGet<Payment[]>('/api/admin/payments'))
        setAppointments(await apiGet<Appointment[]>('/api/appointments'))
      }
      if (nextPage === 'audit') setAuditLogs(await apiGet<AuditEntry[]>('/api/admin/audit-logs'))
      if (nextPage === 'users') setUsers(await apiGet<UserProfile[]>('/api/admin/users'))
      if (nextPage === 'settings') {
        const settings = await apiGet<AdminSettings>('/api/admin/settings')
        setClinicSettings(settings.clinic)
        setSettingsName(settings.clinic?.name ?? '')
        setSettingsDuration(String(settings.clinic?.appointment_duration ?? 30))
        setSettingsAdvance(String(settings.clinic?.min_advance_hours ?? 24))
        setSettingsFuture(String(settings.clinic?.max_future_days ?? 60))
        setSettingsCancellation(String(settings.clinic?.cancellation_hours ?? 24))
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Erro ao carregar dados.')
    }
  }

  async function createSpecialty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      const item = await apiPost<Specialty>('/api/specialties', {
        name: String(form.get('name') ?? ''),
        description: String(form.get('description') ?? ''),
        active: true,
      })
      setSpecialties((current) => [...current, item].sort((a, b) => a.name.localeCompare(b.name)))
      event.currentTarget.reset()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Erro ao cadastrar especialidade.')
    }
  }

  async function createPatient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      const item = await apiPost<Patient>('/api/patients', {
        full_name: String(form.get('full_name') ?? ''),
        cpf: String(form.get('cpf') ?? '').replace(/\D/g, ''),
        user_id: String(form.get('user_id') ?? '') || null,
        birth_date: String(form.get('birth_date') ?? '') || null,
        sex: String(form.get('sex') ?? '') || null,
        phone: String(form.get('phone') ?? '') || null,
        email: String(form.get('email') ?? '') || null,
        address: String(form.get('address') ?? '') || null,
        health_insurance: String(form.get('health_insurance') ?? '') || null,
      })
      setPatients((current) => [...current, item].sort((a, b) => a.full_name.localeCompare(b.full_name)))
      event.currentTarget.reset()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Erro ao cadastrar paciente.')
    }
  }

  async function createDoctor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      const item = await apiPost<Doctor>('/api/doctors', {
        full_name: String(form.get('full_name') ?? ''),
        cpf: String(form.get('cpf') ?? '').replace(/\D/g, ''),
        user_id: String(form.get('user_id') ?? '') || null,
        crm: String(form.get('crm') ?? ''),
        crm_state: String(form.get('crm_state') ?? '').toUpperCase(),
        phone: String(form.get('phone') ?? '') || null,
        email: String(form.get('email') ?? '') || null,
        bio: String(form.get('bio') ?? '') || null,
        appointment_type: String(form.get('appointment_type') ?? 'presencial'),
      })
      setDoctors((current) => [...current, item].sort((a, b) => a.full_name.localeCompare(b.full_name)))
      event.currentTarget.reset()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Erro ao cadastrar medico.')
    }
  }

  async function createAppointment(event: FormEvent<HTMLFormElement>) {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      try {
        await apiPost('/api/appointments', {
          doctor_id: String(form.get('doctor_id') ?? ''),
          specialty_id: String(form.get('specialty_id') ?? '') || undefined,
          starts_at: new Date(String(form.get('starts_at') ?? '')).toISOString(),
          appointment_type: String(form.get('appointment_type') ?? 'presencial'),
        })
        setAppointments(await apiGet<Appointment[]>('/api/appointments'))
        event.currentTarget.reset()
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Erro ao solicitar consulta.')
      }
    }

  async function changeAppointmentStatus(id: string, status: 'confirmado' | 'recusado' | 'cancelado' | 'concluido' | 'nao_compareceu') {
      try {
        await apiRequest<Appointment>(`/api/appointments/${id}/status`, 'PATCH', { status })
        setAppointments(await apiGet<Appointment[]>('/api/appointments'))
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Erro ao alterar agendamento.')
      }
  }

  async function toggleActive(kind: 'patients' | 'doctors' | 'specialties', id: string, active: boolean) {
    try {
      await apiRequest(`/api/${kind}/${id}`, 'PATCH', { active: !active })
      if (kind === 'patients') setPatients(await apiGet<Patient[]>('/api/patients'))
      if (kind === 'doctors') setDoctors(await apiGet<Doctor[]>('/api/doctors'))
      if (kind === 'specialties') setSpecialties(await apiGet<Specialty[]>('/api/specialties'))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Erro ao atualizar cadastro.')
    }
  }

  async function changeUserRole(id: string, nextRole: Role) {
    try {
      await apiRequest(`/api/admin/users/${id}/role`, 'PATCH', { role: nextRole })
      setUsers(await apiGet<UserProfile[]>('/api/admin/users'))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Erro ao alterar perfil.')
    }
  }

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    if (invitePassword !== invitePasswordConfirm) {
      setError('As senhas nao conferem.')
      return
    }
    if (invitePassword.length < 12) {
      setError('A senha inicial deve ter pelo menos 12 caracteres.')
      return
    }
    try {
      await apiPost('/api/admin/users', {
        full_name: String(formData.get('full_name') ?? ''),
        email: String(formData.get('email') ?? ''),
        role: String(formData.get('role') ?? 'patient'),
        password: invitePassword,
      })
      form.reset()
      setInvitePassword('')
      setInvitePasswordConfirm('')
      setError('')
      setUsers(await apiGet<UserProfile[]>('/api/admin/users'))
      setSuccess('Conta criada com sucesso.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Erro ao criar usuario.')
    }
  }

  async function createPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const appointment = appointments.find((item) => item.id === String(form.get('appointment_id') ?? ''))
    if (!appointment) {
      setError('Selecione um agendamento valido.')
      return
    }
    try {
      await apiPost('/api/payments', {
        appointment_id: appointment.id,
        patient_id: appointment.patient_id,
        amount: Number(form.get('amount')),
        method: String(form.get('method') ?? ''),
        status: String(form.get('status') ?? 'pago'),
      })
      setPayments(await apiGet<Payment[]>('/api/admin/payments'))
      setOverview(await apiGet<Overview>('/api/admin/overview'))
      formElement.reset()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Erro ao registrar pagamento.')
    }
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSuccess('')
    try {
      const saved = await apiRequest<AdminSettings['clinic']>('/api/admin/settings', 'PUT', {
        name: settingsName,
        appointment_duration: Number(settingsDuration),
        min_advance_hours: Number(settingsAdvance),
        max_future_days: Number(settingsFuture),
        cancellation_hours: Number(settingsCancellation),
      })
      setClinicSettings(saved)
      setError('')
      setSuccess('Configuracoes salvas.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Erro ao salvar configuracoes.')
    }
  }

  if (!authenticated) {
    return (
      <main className="login-page">
        <aside className="brand-panel" aria-label="CliniAgenda">
          <div className="brand-mark"><Stethoscope size={24} strokeWidth={2.2} /></div>
          <div className="brand-copy"><h2>CliniAgenda</h2><p>Gestao simples para cuidar melhor.</p></div>
        </aside>
        <section className="login-content">
          <div className="login-card">
            <div className="login-heading">
              <div className="login-icon"><ShieldCheck size={28} /></div>
              <div><p className="eyebrow">AREA SEGURA</p><h1>Acesse sua conta</h1></div>
            </div>
            <form onSubmit={handleSubmit}>
              <label htmlFor="email">E-mail</label>
              <div className="input-wrap">
                <Mail size={18} aria-hidden="true" />
                <input id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nome@clinica.com.br" autoComplete="email" required />
              </div>
              <div className="password-label">
                <label htmlFor="password">Senha</label>
                <button type="button" className="text-button" onClick={() => setError('Solicite a recuperacao de senha ao administrador da clinica.')}>Esqueci minha senha</button>
              </div>
              <div className="input-wrap">
                <LockKeyhole size={18} aria-hidden="true" />
                <input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Digite sua senha" autoComplete="current-password" required />
                <button type="button" className="icon-button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}>
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {error && <div className="form-error" role="alert">{error}</div>}
              <button type="submit" className="submit-button" disabled={loading}>{loading ? 'Entrando...' : 'Entrar'}</button>
            </form>
            <div className="secure-note"><CalendarDays size={16} /><span>Ambiente protegido e acesso por perfil</span></div>
          </div>
        </section>
      </main>
    )
  }

  const navItems: Array<{ key: Page; label: string; icon: typeof LayoutDashboard }> =
    role === 'admin'
      ? [
          { key: 'dashboard', label: 'Visao geral', icon: LayoutDashboard },
          { key: 'appointments', label: 'Agendamentos', icon: CalendarDays },
          { key: 'patients', label: 'Pacientes', icon: Users },
          { key: 'doctors', label: 'Medicos', icon: Stethoscope },
          { key: 'specialties', label: 'Especialidades', icon: ClipboardList },
          { key: 'payments', label: 'Financeiro', icon: CreditCard },
          { key: 'settings', label: 'Configuracoes', icon: Settings },
          { key: 'audit', label: 'Auditoria', icon: History },
          { key: 'users', label: 'Usuarios', icon: UserCog },
        ]
      : role === 'doctor'
        ? [
            { key: 'dashboard', label: 'Minha agenda', icon: LayoutDashboard },
            { key: 'appointments', label: 'Consultas', icon: CalendarDays },
            { key: 'patients', label: 'Pacientes', icon: Users },
          ]
        : [
            { key: 'dashboard', label: 'Inicio', icon: LayoutDashboard },
            { key: 'appointments', label: 'Minhas consultas', icon: CalendarDays },
          ]

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenu ? 'open' : ''}`}>
        <div className="sidebar-brand"><div className="brand-mark"><Stethoscope size={22} /></div><strong>CliniAgenda</strong></div>
        <nav>
          {navItems.map((item) => {
            const Icon = item.icon
            return <button key={item.key} className={page === item.key ? 'active' : ''} onClick={() => openPage(item.key)}><Icon size={18} /><span>{item.label}</span></button>
          })}
        </nav>
        <button className="logout-button" onClick={logout}><LogOut size={18} /><span>Sair</span></button>
      </aside>
      {mobileMenu && <button className="sidebar-overlay" aria-label="Fechar menu" onClick={() => setMobileMenu(false)} />}

      <main className="workspace">
        <header className="topbar">
          <button className="menu-button" aria-label="Abrir menu" onClick={() => setMobileMenu(true)}><Menu size={22} /></button>
          <div className="search-box"><Search size={17} /><input aria-label="Buscar" placeholder="Buscar no sistema" /></div>
          <button className="notification-button" aria-label="Notificacoes"><Bell size={19} /></button>
          <div className="user-chip"><div className="avatar">{displayName.charAt(0).toUpperCase() || <UserRound size={18} />}</div><div><strong>{displayName || 'Usuario'}</strong><span>{role === 'admin' ? 'Administrador' : role === 'doctor' ? 'Medico' : 'Paciente'}</span></div></div>
        </header>

        <section className="workspace-content">
          {error && <div className="form-error page-error" role="alert">{error}</div>}
          {success && <div className="success-message page-error" role="status">{success}</div>}
          {page === 'dashboard' && (
            <>
              <div className="page-heading"><div><p>Bem-vindo(a)</p><h1>{displayName || 'Usuario'}</h1></div>{role === 'patient' && <button className="primary-button" onClick={() => openPage('appointments')}><Plus size={17} />Nova consulta</button>}</div>
              <div className="stats-grid">
                <article className="stat-card"><span>Consultas do dia</span><strong>{role === 'admin' ? overview?.appointmentsToday ?? 0 : appointments.filter((item) => new Date(item.starts_at).toDateString() === new Date().toDateString()).length}</strong><small>Atualizadas pela agenda</small></article>
                <article className="stat-card"><span>Pendentes</span><strong>{role === 'admin' ? overview?.appointmentsByStatus.pendente ?? 0 : appointments.filter((item) => item.status === 'pendente').length}</strong><small>Solicitacoes aguardando</small></article>
                <article className="stat-card"><span>Confirmadas</span><strong>{role === 'admin' ? overview?.appointmentsByStatus.confirmado ?? 0 : appointments.filter((item) => item.status === 'confirmado').length}</strong><small>Consultas confirmadas</small></article>
                {role === 'admin' && <article className="stat-card"><span>Pacientes</span><strong>{overview?.patients ?? 0}</strong><small>Cadastros da clinica</small></article>}
                {role === 'admin' && <article className="stat-card"><span>Medicos ativos</span><strong>{overview?.doctors ?? 0}</strong><small>Profissionais ativos</small></article>}
                {role === 'admin' && <article className="stat-card"><span>Pagamentos pendentes</span><strong>{overview?.pendingPayments ?? 0}</strong><small>Aguardando recebimento</small></article>}
                {role === 'admin' && <article className="stat-card"><span>Faturamento recebido</span><strong>R$ {(overview?.paidTotal ?? 0).toFixed(2)}</strong><small>Pagamentos registrados</small></article>}
              </div>
              <article className="content-card">
                <div className="card-heading"><div><p>PRXIMOS ATENDIMENTOS</p><h2>Agenda</h2></div><button className="text-button" onClick={() => openPage('appointments')}>Ver agenda <ChevronRight size={15} /></button></div>
                {appointments.length === 0 ? (
                  <div className="empty-state"><CalendarDays size={32} /><h3>Nenhum agendamento carregado</h3><p>Os dados apareceram apos a configuracao e vinculacao das tabelas.</p></div>
                ) : (
                  <div className="table-wrap"><table><thead><tr><th>Data</th><th>Paciente</th><th>Medico</th><th>Status</th></tr></thead><tbody>{appointments.slice(0, 8).map((item) => <tr key={item.id}><td>{new Date(item.starts_at).toLocaleString('pt-BR')}</td><td>{item.patients?.full_name || '-'}</td><td>{item.doctors?.full_name || '-'}</td><td>{item.status}</td></tr>)}</tbody></table></div>
                )}
              </article>
            </>
          )}

          {page === 'specialties' && (
            <>
              <div className="page-heading"><div><p>CADASTROS</p><h1>Especialidades</h1></div></div>
              <article className="content-card">
                <form className="inline-form" onSubmit={createSpecialty}>
                  <label><span>Nome</span><input name="name" required minLength={2} /></label>
                  <label className="wide"><span>Descricao</span><input name="description" /></label>
                  <button className="primary-button" type="submit"><Plus size={16} />Adicionar</button>
                </form>
                <div className="table-wrap"><table><thead><tr><th>Nome</th><th>Descricao</th><th>Status</th><th>Acoes</th></tr></thead><tbody>{specialties.map((item) => <tr key={item.id}><td>{item.name}</td><td>{item.description || '-'}</td><td><span className={item.active ? 'status success' : 'status'}>{item.active ? 'Ativa' : 'Inativa'}</span></td><td><div className="row-actions"><button onClick={() => toggleActive('specialties', item.id, item.active)}>{item.active ? 'Desativar' : 'Reativar'}</button></div></td></tr>)}</tbody></table></div>
              </article>
            </>
          )}

          {page === 'patients' && (
            <>
              <div className="page-heading"><div><p>CADASTROS</p><h1>Pacientes</h1></div></div>
              {role === 'admin' && <article className="content-card form-card"><h2>Adicionar paciente</h2><form className="crud-grid" onSubmit={createPatient}>
                <label><span>Nome completo</span><input name="full_name" required /></label><label><span>CPF</span><input name="cpf" inputMode="numeric" pattern="\d{11}" required /></label>
                <label><span>Data de nascimento</span><input name="birth_date" type="date" /></label><label><span>Sexo</span><select name="sex"><option value="">Selecione</option><option>Feminino</option><option>Masculino</option><option>Outro</option></select></label>
                <label><span>Telefone</span><input name="phone" /></label><label><span>E-mail</span><input name="email" type="email" /></label>
                <label><span>Endereco</span><input name="address" /></label><label><span>Convenio</span><input name="health_insurance" /></label>
                <label><span>ID do usuario Supabase (opcional)</span><input name="user_id" /></label>
                <button className="primary-button" type="submit"><Plus size={16} />Cadastrar</button>
              </form></article>}
              <article className="content-card"><div className="table-wrap"><table><thead><tr><th>Nome</th><th>CPF</th><th>Telefone</th><th>Status</th>{role === 'admin' && <th>Acoes</th>}</tr></thead><tbody>{patients.map((item) => <tr key={item.id}><td>{item.full_name}</td><td>{item.cpf}</td><td>{item.phone || '-'}</td><td><span className={item.active ? 'status success' : 'status'}>{item.active ? 'Ativo' : 'Inativo'}</span></td>{role === 'admin' && <td><div className="row-actions"><button onClick={() => toggleActive('patients', item.id, item.active)}>{item.active ? 'Desativar' : 'Reativar'}</button></div></td>}</tr>)}</tbody></table></div></article>
            </>
          )}

          {page === 'doctors' && (
            <>
              <div className="page-heading"><div><p>CADASTROS</p><h1>Medicos</h1></div></div>
              {role === 'admin' && <article className="content-card form-card"><h2>Adicionar medico</h2><form className="crud-grid" onSubmit={createDoctor}>
                <label><span>Nome completo</span><input name="full_name" required /></label><label><span>CPF</span><input name="cpf" inputMode="numeric" pattern="\d{11}" required /></label>
                <label><span>CRM</span><input name="crm" required /></label><label><span>UF do CRM</span><input name="crm_state" maxLength={2} pattern="[A-Za-z]{2}" required /></label>
                <label><span>Telefone</span><input name="phone" /></label><label><span>E-mail</span><input name="email" type="email" /></label>
                <label><span>Tipo de atendimento</span><select name="appointment_type"><option value="presencial">Presencial</option><option value="online">Online</option><option value="ambos">Ambos</option></select></label><label><span>Descricao profissional</span><input name="bio" /></label>
                <label><span>ID do usuario Supabase (opcional)</span><input name="user_id" /></label>
                <button className="primary-button" type="submit"><Plus size={16} />Cadastrar</button>
              </form></article>}
              <article className="content-card"><div className="table-wrap"><table><thead><tr><th>Nome</th><th>CRM</th><th>UF</th><th>Status</th>{role === 'admin' && <th>Acoes</th>}</tr></thead><tbody>{doctors.map((item) => <tr key={item.id}><td>{item.full_name}</td><td>{item.crm}</td><td>{item.crm_state}</td><td><span className={item.active ? 'status success' : 'status'}>{item.active ? 'Ativo' : 'Inativo'}</span></td>{role === 'admin' && <td><div className="row-actions"><button onClick={() => toggleActive('doctors', item.id, item.active)}>{item.active ? 'Desativar' : 'Reativar'}</button></div></td>}</tr>)}</tbody></table></div></article>
            </>
          )}

          {page === 'appointments' && (
            <>
              <div className="page-heading"><div><p>{role === 'patient' ? 'CONSULTAS' : 'AGENDA'}</p><h1>{role === 'patient' ? 'Minhas consultas' : 'Agendamentos'}</h1></div></div>
              {role === 'patient' && (
                <article className="content-card form-card">
                  <h2>Solicitar consulta</h2>
                  <form className="crud-grid" onSubmit={createAppointment}>
                    <label><span>Especialidade</span><select name="specialty_id"><option value="">Selecione</option>{specialties.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                    <label><span>Medico</span><select name="doctor_id" required><option value="">Selecione</option>{doctors.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.full_name}</option>)}</select></label>
                    <label><span>Data e horario</span><input name="starts_at" type="datetime-local" required /></label>
                    <label><span>Tipo</span><select name="appointment_type"><option value="presencial">Presencial</option><option value="online">Online</option></select></label>
                    <button className="primary-button" type="submit"><Plus size={16} />Solicitar consulta</button>
                  </form>
                </article>
              )}
              <article className="content-card">
                {appointments.length === 0 ? (
                  <div className="empty-state"><CalendarDays size={32} /><h3>Nenhum agendamento</h3><p>Os agendamentos apareceram aqui apos serem cadastrados.</p></div>
                ) : (
                  <div className="table-wrap"><table><thead><tr><th>Data</th><th>Paciente</th><th>Medico</th><th>Status</th>{role !== 'patient' && <th>Acoes</th>}</tr></thead><tbody>{appointments.map((item) => (
                    <tr key={item.id}>
                      <td>{new Date(item.starts_at).toLocaleString('pt-BR')}</td>
                      <td>{item.patients?.full_name || '-'}</td>
                      <td>{item.doctors?.full_name || '-'}</td>
                      <td><span className={`status ${item.status === 'confirmado' || item.status === 'concluido' ? 'success' : ''}`}>{item.status.replace('_', ' ')}</span></td>
                      {role !== 'patient' && <td><div className="row-actions">
                        {item.status === 'pendente' && <><button onClick={() => changeAppointmentStatus(item.id, 'confirmado')}>Confirmar</button><button onClick={() => changeAppointmentStatus(item.id, 'recusado')}>Recusar</button></>}
                        {item.status === 'confirmado' && <><button onClick={() => changeAppointmentStatus(item.id, 'concluido')}>Concluir</button><button onClick={() => changeAppointmentStatus(item.id, 'cancelado')}>Cancelar</button><button onClick={() => changeAppointmentStatus(item.id, 'nao_compareceu')}>Nao compareceu</button></>}
                      </div></td>}
                    </tr>
                  ))}</tbody></table></div>
                )}
              </article>
            </>
          )}

          {page === 'settings' && (
            <><div className="page-heading"><div><p>ADMINISTRACAO</p><h1>Configuracoes da clinica</h1></div></div><article className="content-card form-card"><h2>{clinicSettings?.name || 'Clinica'}</h2><form className="crud-grid" onSubmit={saveSettings}>
              <label><span>Nome da clinica</span><input value={settingsName} onChange={(event) => setSettingsName(event.target.value)} required minLength={2} /></label>
              <label><span>Duracao padrao (minutos)</span><input type="number" value={settingsDuration} onChange={(event) => setSettingsDuration(event.target.value)} min={5} max={240} required /></label>
              <label><span>Antecedencia minima (horas)</span><input type="number" value={settingsAdvance} onChange={(event) => setSettingsAdvance(event.target.value)} min={0} max={720} required /></label>
              <label><span>Maximo de dias futuros</span><input type="number" value={settingsFuture} onChange={(event) => setSettingsFuture(event.target.value)} min={1} max={365} required /></label>
              <label><span>Prazo de cancelamento (horas)</span><input type="number" value={settingsCancellation} onChange={(event) => setSettingsCancellation(event.target.value)} min={0} max={720} required /></label>
              <button className="primary-button" type="submit">Salvar configuracoes</button>
            </form></article></>
          )}

          {role === 'admin' && page === 'payments' && (
            <>
              <div className="page-heading"><div><p>ADMINISTRACAO</p><h1>Financeiro</h1></div></div>
              <article className="content-card form-card">
                <h2>Registrar pagamento</h2>
                <form className="crud-grid" onSubmit={createPayment}>
                  <label><span>Agendamento</span><select name="appointment_id" required defaultValue=""><option value="" disabled>Selecione um agendamento</option>{appointments.map((item) => <option key={item.id} value={item.id}>{item.patients?.full_name || 'Paciente'} · {new Date(item.starts_at).toLocaleString('pt-BR')}</option>)}</select></label>
                  <label><span>Valor (R$)</span><input name="amount" type="number" min={0} step="0.01" required /></label>
                  <label><span>Forma de pagamento</span><select name="method" required><option value="presencial">Presencial</option><option value="pix">PIX</option><option value="cartao">Cartao</option><option value="dinheiro">Dinheiro</option><option value="transferencia">Transferencia</option></select></label>
                  <label><span>Status</span><select name="status"><option value="pago">Pago</option><option value="pendente">Pendente</option><option value="estornado">Estornado</option></select></label>
                  <button className="primary-button" type="submit" disabled={appointments.length === 0}><Plus size={16} />Registrar pagamento</button>
                </form>
              </article>
              <article className="content-card"><div className="table-wrap"><table><thead><tr><th>Paciente</th><th>Data da consulta</th><th>Medico</th><th>Valor</th><th>Forma</th><th>Status</th></tr></thead><tbody>{payments.map((item) => <tr key={item.id}><td>{item.patients?.full_name || '-'}</td><td>{item.appointments?.starts_at ? new Date(item.appointments.starts_at).toLocaleString('pt-BR') : '-'}</td><td>{item.appointments?.doctors?.full_name || '-'}</td><td>R$ {Number(item.amount).toFixed(2)}</td><td>{item.method}</td><td><span className={`status ${item.status === 'pago' ? 'success' : ''}`}>{item.status}</span></td></tr>)}</tbody></table></div></article>
            </>
          )}

          {role === 'admin' && page === 'audit' && (
            <>
              <div className="page-heading"><div><p>ADMINISTRACAO</p><h1>Auditoria recente</h1></div></div>
              <article className="content-card"><div className="table-wrap"><table><thead><tr><th>Data</th><th>Acao</th><th>Entidade</th><th>ID do registro</th></tr></thead><tbody>{auditLogs.map((entry) => <tr key={entry.id}><td>{new Date(entry.created_at).toLocaleString('pt-BR')}</td><td>{entry.action}</td><td>{entry.entity}</td><td>{entry.entity_id}</td></tr>)}</tbody></table></div>{auditLogs.length === 0 && <div className="empty-state"><History size={28} /><h3>Nenhum registro de auditoria</h3></div>}</article>
            </>
          )}

          {role === 'admin' && page === 'users' && (
            <>
              <div className="page-heading"><div><p>ADMINISTRACAO</p><h1>Usuarios e perfis</h1></div></div>
              <article className="content-card form-card">
                <h2>Criar conta</h2>
                <form className="crud-grid" onSubmit={createUser}>
                  <label><span>Nome completo</span><input name="full_name" required minLength={3} maxLength={150} /></label>
                  <label><span>E-mail</span><input name="email" type="email" required autoComplete="email" /></label>
                  <label><span>Senha inicial (minimo 12 caracteres)</span><input type="password" value={invitePassword} onChange={(event) => setInvitePassword(event.target.value)} autoComplete="new-password" minLength={12} maxLength={128} required /></label>
                  <label><span>Confirme a senha</span><input type="password" value={invitePasswordConfirm} onChange={(event) => setInvitePasswordConfirm(event.target.value)} autoComplete="new-password" minLength={12} maxLength={128} required /></label>
                  <label><span>Perfil</span><select name="role" defaultValue="patient"><option value="patient">Paciente</option><option value="doctor">Medico</option><option value="admin">Administrador</option></select></label>
                  <p className="form-hint">A conta podera entrar imediatamente. Compartilhe a senha com a pessoa por um canal seguro.</p>
                  <button className="primary-button" type="submit"><Plus size={16} />Criar conta</button>
                </form>
              </article>
              <article className="content-card"><div className="table-wrap"><table><thead><tr><th>Nome</th><th>Perfil atual</th><th>Criado em</th><th>Alterar perfil</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td>{user.full_name}<small className="user-id">{user.id}</small></td><td>{user.role}</td><td>{new Date(user.created_at).toLocaleDateString('pt-BR')}</td><td><select aria-label={`Alterar perfil de ${user.full_name}`} value={user.role} onChange={(event) => changeUserRole(user.id, event.target.value as Role)}><option value="patient">Paciente</option><option value="doctor">Medico</option><option value="admin">Administrador</option></select></td></tr>)}</tbody></table></div></article>
            </>
          )}
        </section>
      </main>
    </div>
  )
}

export default App
