import dotenv from 'dotenv'
import { resolve } from 'node:path'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'

dotenv.config({ path: resolve(import.meta.dirname, '../../../.env') })

const app = express()
const port = Number(process.env.PORT ?? 3001)

const supabaseUrl = process.env.SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const supabase: SupabaseClient | null =
  supabaseUrl && supabaseServiceKey ? createClient(supabaseUrl, supabaseServiceKey) : null

async function requireAuth(request: express.Request, response: express.Response) {
  const token = request.headers.authorization?.replace(/^Bearer\s+/i, '')
  if (!supabase) {
    response.status(503).json({
      error: { code: 'SUPABASE_NOT_CONFIGURED', message: 'Configuracao do Supabase ausente.' },
    })
    return null
  }
  if (!token) {
    response.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Sessao ausente.' },
    })
    return null
  }
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data.user) {
    response.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Sessao invalida ou expirada.' },
    })
    return null
  }
  return data.user
}

async function requireAdmin(request: express.Request, response: express.Response) {
  const user = await requireAuth(request, response)
  if (!user || !supabase) return null
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()
  if (profile?.role !== 'admin') {
    response.status(403).json({
      error: { code: 'FORBIDDEN', message: 'Requer perfil de administrador.' },
    })
    return null
  }
  return user
}

app.disable('x-powered-by')
app.use(helmet())
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') ?? true }))
app.use(express.json({ limit: '1mb' }))

app.get('/api/health', (_request, response) => {
  response.json({
    status: 'ok',
    service: 'clinica-api',
  })
})

  app.get('/api/specialties', async (request, response) => {
    const user = await requireAuth(request, response)
    if (!user || !supabase) return
    const { data, error } = await supabase
      .from('specialties')
      .select('*')
      .order('name')
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    response.json(data)
  })

  const specialtySchema = z.object({
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(1000).optional(),
    active: z.boolean().optional().default(true),
  })

  app.post('/api/specialties', async (request, response) => {
    const user = await requireAdmin(request, response)
    if (!user || !supabase) return
    const parsed = specialtySchema.safeParse(request.body)
    if (!parsed.success) {
      response.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Dados invalidos.', details: parsed.error.flatten() } })
      return
    }
    const { data, error } = await supabase.from('specialties').insert(parsed.data).select('*').single()
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    await supabase.from('audit_logs').insert({ user_id: user.id, action: 'create', entity: 'specialties', entity_id: data.id })
    response.status(201).json(data)
  })

  const patientSchema = z.object({
    full_name: z.string().trim().min(3).max(150),
    cpf: z.string().trim().regex(/^\d{11}$/),
    user_id: z.string().uuid().optional().nullable(),
    birth_date: z.string().optional().nullable(),
    sex: z.string().optional().nullable(),
    phone: z.string().optional().nullable(),
    email: z.string().email().optional().nullable(),
    address: z.string().optional().nullable(),
    health_insurance: z.string().optional().nullable(),
    active: z.boolean().optional().default(true),
  })

  app.get('/api/patients', async (request, response) => {
    const user = await requireAuth(request, response)
    if (!user || !supabase) return
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    let query = supabase.from('patients').select('*').order('full_name')
    if (profile?.role === 'patient') query = query.eq('user_id', user.id)
    if (profile?.role === 'doctor') {
      const { data: doctor } = await supabase.from('doctors').select('id').eq('user_id', user.id).maybeSingle()
      if (!doctor) {
        response.json([])
        return
      }
      const { data: appointments, error: appointmentsError } = await supabase
        .from('appointments')
        .select('patient_id')
        .eq('doctor_id', doctor.id)
      if (appointmentsError) {
        response.status(400).json({ error: { code: 'DATABASE_ERROR', message: appointmentsError.message } })
        return
      }
      const patientIds = [...new Set((appointments ?? []).map((appointment) => appointment.patient_id))]
      if (patientIds.length === 0) {
        response.json([])
        return
      }
      query = query.in('id', patientIds)
    }
    const { data, error } = await query
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    response.json(data)
  })

  app.post('/api/patients', async (request, response) => {
    const user = await requireAdmin(request, response)
    if (!user || !supabase) return
    const parsed = patientSchema.safeParse(request.body)
    if (!parsed.success) {
      response.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Dados invalidos.', details: parsed.error.flatten() } })
      return
    }
    const { data: duplicate } = await supabase.from('patients').select('id').eq('cpf', parsed.data.cpf).maybeSingle()
    if (duplicate) {
      response.status(409).json({ error: { code: 'DUPLICATE_CPF', message: 'Ja existe um paciente com este CPF.' } })
      return
    }
    const { data, error } = await supabase.from('patients').insert(parsed.data).select('*').single()
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    await supabase.from('audit_logs').insert({ user_id: user.id, action: 'create', entity: 'patients', entity_id: data.id })
    response.status(201).json(data)
  })

  app.patch('/api/patients/:id', async (request, response) => {
    const user = await requireAdmin(request, response)
    if (!user || !supabase) return
    const parsed = patientSchema.partial().safeParse(request.body)
    if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
      response.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Informe dados validos para atualizar.' } })
      return
    }
    const { data, error } = await supabase
      .from('patients')
      .update(parsed.data)
      .eq('id', request.params.id)
      .select('*')
      .maybeSingle()
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    if (!data) {
      response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Paciente nao encontrado.' } })
      return
    }
    await supabase.from('audit_logs').insert({ user_id: user.id, action: 'update', entity: 'patients', entity_id: data.id })
    response.json(data)
  })

  const doctorSchema = z.object({
    full_name: z.string().trim().min(3).max(150),
    cpf: z.string().trim().regex(/^\d{11}$/),
    user_id: z.string().uuid().optional().nullable(),
    crm: z.string().trim().min(3).max(20),
    crm_state: z.string().trim().length(2).toUpperCase(),
    specialty_ids: z.array(z.string().uuid()).optional(),
    phone: z.string().optional().nullable(),
    email: z.string().email().optional().nullable(),
    bio: z.string().optional().nullable(),
    appointment_type: z.enum(['presencial','online','ambos']).default('presencial'),
    teleconsultation_url: z.string().url().optional().nullable(),
    active: z.boolean().optional().default(true),
  })

  app.get('/api/doctors', async (request, response) => {
    const user = await requireAuth(request, response)
    if (!user || !supabase) return
    const { data, error } = await supabase
      .from('doctors')
      .select('*, doctor_specialties(specialty_id, specialties(id,name))')
      .order('full_name')
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    response.json(data)
  })

  app.post('/api/doctors', async (request, response) => {
    const user = await requireAdmin(request, response)
    if (!user || !supabase) return
    const parsed = doctorSchema.safeParse(request.body)
    if (!parsed.success) {
      response.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Dados invalidos.', details: parsed.error.flatten() } })
      return
    }
    const { specialty_ids, ...doctor } = parsed.data
    const { data, error } = await supabase.from('doctors').insert(doctor).select('*').single()
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    if (specialty_ids?.length) {
      await supabase.from('doctor_specialties').insert(
        specialty_ids.map((specialty_id) => ({ doctor_id: data.id, specialty_id })),
      )
    }
    await supabase.from('audit_logs').insert({ user_id: user.id, action: 'create', entity: 'doctors', entity_id: data.id })
    response.status(201).json(data)
  })

  app.patch('/api/doctors/:id', async (request, response) => {
    const user = await requireAdmin(request, response)
    if (!user || !supabase) return
    const parsed = doctorSchema.partial().safeParse(request.body)
    if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
      response.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Informe dados validos para atualizar.' } })
      return
    }
    const { specialty_ids, ...doctor } = parsed.data
    const { data, error } = await supabase
      .from('doctors')
      .update(doctor)
      .eq('id', request.params.id)
      .select('*')
      .maybeSingle()
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    if (!data) {
      response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Medico nao encontrado.' } })
      return
    }
    if (specialty_ids) {
      const { error: deleteError } = await supabase.from('doctor_specialties').delete().eq('doctor_id', data.id)
      if (deleteError) {
        response.status(400).json({ error: { code: 'DATABASE_ERROR', message: deleteError.message } })
        return
      }
      if (specialty_ids.length > 0) {
        const { error: specialtiesError } = await supabase.from('doctor_specialties').insert(
          specialty_ids.map((specialty_id) => ({ doctor_id: data.id, specialty_id })),
        )
        if (specialtiesError) {
          response.status(400).json({ error: { code: 'DATABASE_ERROR', message: specialtiesError.message } })
          return
        }
      }
    }
    await supabase.from('audit_logs').insert({ user_id: user.id, action: 'update', entity: 'doctors', entity_id: data.id })
    response.json(data)
  })

  app.patch('/api/specialties/:id', async (request, response) => {
    const user = await requireAdmin(request, response)
    if (!user || !supabase) return
    const parsed = specialtySchema.partial().safeParse(request.body)
    if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
      response.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Informe dados validos para atualizar.' } })
      return
    }
    const { data, error } = await supabase
      .from('specialties')
      .update(parsed.data)
      .eq('id', request.params.id)
      .select('*')
      .maybeSingle()
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    if (!data) {
      response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Especialidade nao encontrada.' } })
      return
    }
    await supabase.from('audit_logs').insert({ user_id: user.id, action: 'update', entity: 'specialties', entity_id: data.id })
    response.json(data)
  })

  app.get('/api/appointments', async (request, response) => {
    const user = await requireAuth(request, response)
    if (!user || !supabase) return
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    let query = supabase
      .from('appointments')
      .select('*, patients(full_name, cpf), doctors(full_name, crm), specialties(name)')
      .order('starts_at', { ascending: true })

    if (profile?.role === 'patient') {
      const { data: patient } = await supabase.from('patients').select('id').eq('user_id', user.id).maybeSingle()
      if (!patient) {
        response.json([])
        return
      }
      query = query.eq('patient_id', patient.id)
    } else if (profile?.role === 'doctor') {
      const { data: doctor } = await supabase.from('doctors').select('id').eq('user_id', user.id).maybeSingle()
      if (!doctor) {
        response.json([])
        return
      }
      query = query.eq('doctor_id', doctor.id)
    }

    const { data, error } = await query
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    response.json(data)
  })

  const appointmentSchema = z.object({
    patient_id: z.string().uuid().optional(),
    doctor_id: z.string().uuid(),
    specialty_id: z.string().uuid().optional(),
    starts_at: z.string().datetime(),
    appointment_type: z.enum(['presencial', 'online']).default('presencial'),
  })

  app.post('/api/appointments', async (request, response) => {
    const user = await requireAuth(request, response)
    if (!user || !supabase) return

    const parsed = appointmentSchema.safeParse(request.body)
    if (!parsed.success) {
      response.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Dados invalidos.', details: parsed.error.flatten() } })
      return
    }
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    let patientId = parsed.data.patient_id
    if (profile?.role === 'patient') {
      const { data: patient } = await supabase.from('patients').select('id').eq('user_id', user.id).maybeSingle()
      if (!patient) {
        response.status(422).json({ error: { code: 'PATIENT_NOT_LINKED', message: 'A conta nao esta vinculada a um paciente.' } })
        return
      }
      patientId = patient.id
    }
    if (!patientId) {
      response.status(422).json({ error: { code: 'PATIENT_REQUIRED', message: 'Informe o paciente.' } })
      return
    }

    const { data: settings } = await supabase
      .from('appointment_settings')
      .select('default_duration_minutes,min_advance_minutes,max_future_days')
      .eq('id', 1)
      .maybeSingle()
    const duration = settings?.default_duration_minutes ?? 30
    const start = new Date(parsed.data.starts_at)
    const now = new Date()
    const advanceMinutes = settings?.min_advance_minutes ?? 60
    const maxFutureDays = settings?.max_future_days ?? 60

    if (start.getTime() < now.getTime() + advanceMinutes * 60_000) {
      response.status(422).json({ error: { code: 'ADVANCE_REQUIRED', message: 'O horario nao respeita a antecedencia minima.' } })
      return
    }
    if (start.getTime() > now.getTime() + maxFutureDays * 24 * 60 * 60_000) {
      response.status(422).json({ error: { code: 'DATE_LIMIT', message: 'A data excede o limite de agendamento futuro.' } })
      return
    }

    const end = new Date(start.getTime() + duration * 60_000)
    const { data: conflict } = await supabase
      .from('appointments')
      .select('id')
      .eq('doctor_id', parsed.data.doctor_id)
      .in('status', ['pendente', 'confirmado'])
      .lt('starts_at', end.toISOString())
      .gt('ends_at', start.toISOString())
      .maybeSingle()
    if (conflict) {
      response.status(409).json({ error: { code: 'SCHEDULE_CONFLICT', message: 'Este horario nao esta mais disponivel.' } })
      return
    }

    const { data: blocked } = await supabase
      .from('doctor_blocked_days')
      .select('id')
      .eq('doctor_id', parsed.data.doctor_id)
      .eq('blocked_date', start.toISOString().slice(0, 10))
      .maybeSingle()
    if (blocked) {
      response.status(409).json({ error: { code: 'DOCTOR_BLOCKED', message: 'O medico nao atende nesta data.' } })
      return
    }

    const { data, error } = await supabase
      .from('appointments')
      .insert({
        ...parsed.data,
        patient_id: patientId,
        ends_at: end.toISOString(),
        status: 'pendente',
        created_by: user.id,
      })
      .select('*')
      .single()
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    await supabase.from('appointment_history').insert({
      appointment_id: data.id,
      status: 'pendente',
      changed_by: user.id,
    })
    await supabase.from('audit_logs').insert({
      user_id: user.id,
      action: 'create',
      entity: 'appointments',
      entity_id: data.id,
    })
    response.status(201).json(data)
  })

  const appointmentStatusSchema = z.object({
    status: z.enum(['confirmado', 'recusado', 'cancelado', 'concluido', 'nao_compareceu']),
    reason: z.string().trim().max(500).optional(),
  })

  app.patch('/api/appointments/:id/status', async (request, response) => {
    const user = await requireAuth(request, response)
    if (!user || !supabase) return
    const parsed = appointmentStatusSchema.safeParse(request.body)
    if (!parsed.success) {
      response.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Dados invalidos.' } })
      return
    }
    const { data: appointment } = await supabase
      .from('appointments')
      .select('*')
      .eq('id', request.params.id)
      .maybeSingle()
    if (!appointment) {
      response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Agendamento nao encontrado.' } })
      return
    }

    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    if (profile?.role !== 'admin' && profile?.role !== 'doctor') {
      response.status(403).json({ error: { code: 'FORBIDDEN', message: 'Perfil sem permissao para alterar o agendamento.' } })
      return
    }

    const { data, error } = await supabase
      .from('appointments')
      .update({ status: parsed.data.status })
      .eq('id', request.params.id)
      .select('*')
      .single()
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    await supabase.from('appointment_history').insert({
      appointment_id: data.id,
      previous_status: appointment.status,
      status: parsed.data.status,
      changed_by: user.id,
      reason: parsed.data.reason,
    })
    response.json(data)
  })

  const medicalRecordSchema = z.object({
    appointment_id: z.string().uuid(),
    observations: z.string().trim().max(5000).optional(),
    clinical_information: z.string().trim().max(5000).optional(),
  })

  app.post('/api/medical-records', async (request, response) => {
    const user = await requireAuth(request, response)
    if (!user || !supabase) return
    const parsed = medicalRecordSchema.safeParse(request.body)
    if (!parsed.success) {
      response.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Dados invalidos.' } })
      return
    }
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    if (profile?.role !== 'doctor' && profile?.role !== 'admin') {
      response.status(403).json({ error: { code: 'FORBIDDEN', message: 'Perfil sem permissao para registrar atendimento.' } })
      return
    }
    const { data: appointment } = await supabase
      .from('appointments')
      .select('patient_id,doctor_id')
      .eq('id', parsed.data.appointment_id)
      .maybeSingle()
    if (!appointment) {
      response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Agendamento nao encontrado.' } })
      return
    }
    const { data, error } = await supabase
      .from('medical_records')
      .upsert({
        appointment_id: parsed.data.appointment_id,
        patient_id: appointment.patient_id,
        doctor_id: appointment.doctor_id,
        observations: parsed.data.observations,
        clinical_information: parsed.data.clinical_information,
      })
      .select('*')
      .single()
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    response.status(201).json(data)
  })

  const paymentSchema = z.object({
    appointment_id: z.string().uuid(),
    patient_id: z.string().uuid(),
    amount: z.number().nonnegative(),
    method: z.string().trim().min(2).max(50),
    status: z.enum(['pendente', 'pago', 'estornado']).default('pendente'),
    notes: z.string().trim().max(500).optional(),
  })

  app.post('/api/payments', async (request, response) => {
    const user = await requireAdmin(request, response)
    if (!user || !supabase) return
    const parsed = paymentSchema.safeParse(request.body)
    if (!parsed.success) {
      response.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Dados invalidos.' } })
      return
    }
    const payload = {
      ...parsed.data,
      paid_at: parsed.data.status === 'pago' ? new Date().toISOString() : null,
      registered_by: user.id,
    }
    const { data, error } = await supabase.from('payments').upsert(payload).select('*').single()
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    response.status(201).json(data)
  })

  app.get('/api/notifications', async (request, response) => {
    const user = await requireAuth(request, response)
    if (!user || !supabase) return
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    response.json(data)
  })

  app.get('/api/admin/overview', async (request, response) => {
    const user = await requireAdmin(request, response)
    if (!user || !supabase) return

    const [patients, doctors, specialties, appointments, payments] = await Promise.all([
      supabase.from('patients').select('id', { count: 'exact', head: true }),
      supabase.from('doctors').select('id', { count: 'exact', head: true }).eq('active', true),
      supabase.from('specialties').select('id', { count: 'exact', head: true }).eq('active', true),
      supabase.from('appointments').select('status, starts_at'),
      supabase.from('payments').select('status, amount'),
    ])
    const queryError = [patients.error, doctors.error, specialties.error, appointments.error, payments.error]
      .find((error) => error !== null)
    if (queryError) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: queryError.message } })
      return
    }

    const today = new Date().toISOString().slice(0, 10)
    const statusCounts = (appointments.data ?? []).reduce<Record<string, number>>((counts, appointment) => {
      counts[appointment.status] = (counts[appointment.status] ?? 0) + 1
      return counts
    }, {})
    response.json({
      patients: patients.count ?? 0,
      doctors: doctors.count ?? 0,
      specialties: specialties.count ?? 0,
      appointmentsToday: (appointments.data ?? []).filter((appointment) => appointment.starts_at.startsWith(today)).length,
      appointmentsByStatus: statusCounts,
      pendingPayments: (payments.data ?? []).filter((payment) => payment.status === 'pendente').length,
      paidTotal: (payments.data ?? [])
        .filter((payment) => payment.status === 'pago')
        .reduce((total, payment) => total + Number(payment.amount), 0),
    })
  })

  app.get('/api/admin/users', async (request, response) => {
    const user = await requireAdmin(request, response)
    if (!user || !supabase) return
    const { data, error } = await supabase
      .from('profiles')
      .select('id, role, full_name, created_at')
      .order('full_name')
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    response.json(data)
  })

  const createUserSchema = z.object({
    email: z.string().trim().email(),
    full_name: z.string().trim().min(3).max(150),
    role: z.enum(['admin', 'doctor', 'patient']),
    password: z.string().min(12).max(128),
  })

  app.post('/api/admin/users', async (request, response) => {
    const admin = await requireAdmin(request, response)
    if (!admin || !supabase) return
    const parsed = createUserSchema.safeParse(request.body)
    if (!parsed.success) {
      response.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Informe nome, e-mail, perfil e uma senha de 12 a 128 caracteres.' } })
      return
    }
    const { data: created, error: createError } = await supabase.auth.admin.createUser({
      email: parsed.data.email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: { full_name: parsed.data.full_name },
    })
    if (createError) {
      response.status(400).json({ error: { code: 'USER_CREATION_FAILED', message: createError.message } })
      return
    }
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .insert({
        id: created.user.id,
        role: parsed.data.role,
        full_name: parsed.data.full_name,
      })
      .select('id, role, full_name, created_at')
      .single()
    if (profileError) {
      const { error: cleanupError } = await supabase.auth.admin.deleteUser(created.user.id)
      response.status(500).json({
        error: {
          code: 'PROFILE_CREATION_FAILED',
          message: cleanupError
            ? 'A conta Auth foi criada, mas o perfil falhou e a conta nao foi removida. Verifique o usuario no Supabase Auth.'
            : 'Nao foi possivel criar o perfil. A conta Auth foi removida.',
        },
      })
      return
    }
    await supabase.from('audit_logs').insert({
      user_id: admin.id,
      action: 'create',
      entity: 'profiles',
      entity_id: profile.id,
    })
    response.status(201).json(profile)
  })

  const userRoleSchema = z.object({
    role: z.enum(['admin', 'doctor', 'patient']),
  })

  app.patch('/api/admin/users/:id/role', async (request, response) => {
    const admin = await requireAdmin(request, response)
    if (!admin || !supabase) return
    const parsed = userRoleSchema.safeParse(request.body)
    if (!parsed.success) {
      response.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Perfil invalido.' } })
      return
    }

    const { data: target, error: targetError } = await supabase
      .from('profiles')
      .select('id, role')
      .eq('id', request.params.id)
      .maybeSingle()
    if (targetError) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: targetError.message } })
      return
    }
    if (!target) {
      response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Usuario nao encontrado.' } })
      return
    }
    if (target.role === 'admin' && parsed.data.role !== 'admin') {
      const { data: otherAdmins, error: adminsError } = await supabase
        .from('profiles')
        .select('id')
        .eq('role', 'admin')
        .neq('id', target.id)
      if (adminsError) {
        response.status(400).json({ error: { code: 'DATABASE_ERROR', message: adminsError.message } })
        return
      }
      if (!otherAdmins?.length) {
        response.status(409).json({ error: { code: 'LAST_ADMIN', message: 'Nao e possivel remover o ultimo administrador.' } })
        return
      }
    }

    const { data, error } = await supabase
      .from('profiles')
      .update({ role: parsed.data.role })
      .eq('id', target.id)
      .select('id, role, full_name, created_at')
      .single()
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    await supabase.from('audit_logs').insert({
      user_id: admin.id,
      action: 'change_role',
      entity: 'profiles',
      entity_id: data.id,
      metadata: { previous_role: target.role, new_role: data.role },
    })
    response.json(data)
  })

  app.get('/api/admin/payments', async (request, response) => {
    const user = await requireAdmin(request, response)
    if (!user || !supabase) return
    const { data, error } = await supabase
      .from('payments')
      .select('*, patients(full_name), appointments(starts_at, doctors(full_name))')
      .order('created_at', { ascending: false })
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    response.json(data)
  })

  app.get('/api/admin/audit-logs', async (request, response) => {
    const user = await requireAdmin(request, response)
    if (!user || !supabase) return
    const { data, error } = await supabase
      .from('audit_logs')
      .select('id, user_id, action, entity, entity_id, created_at')
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: error.message } })
      return
    }
    response.json(data)
  })

  app.get('/api/admin/settings', async (request, response) => {
    const user = await requireAdmin(request, response)
    if (!user || !supabase) return
    const [clinic, appointments, workingHours] = await Promise.all([
      supabase.from('clinic_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('appointment_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('clinic_working_hours').select('*').order('weekday'),
    ])
    const queryError = [clinic.error, appointments.error, workingHours.error].find((error) => error !== null)
    if (queryError) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: queryError.message } })
      return
    }
    response.json({ clinic: clinic.data, appointments: appointments.data, workingHours: workingHours.data })
  })

  const adminSettingsSchema = z.object({
    name: z.string().trim().min(2).max(150).optional(),
    appointment_duration: z.number().int().min(5).max(240).optional(),
    min_advance_hours: z.number().int().min(0).max(720).optional(),
    max_future_days: z.number().int().min(1).max(365).optional(),
    cancellation_hours: z.number().int().min(0).max(720).optional(),
    required_patient_fields: z.record(z.string(), z.boolean()).optional(),
  })

  app.put('/api/admin/settings', async (request, response) => {
    const user = await requireAdmin(request, response)
    if (!user || !supabase) return
    const parsed = adminSettingsSchema.safeParse(request.body)
    if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
      response.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Informe configuracoes validas.' } })
      return
    }

    const { data: current, error: currentError } = await supabase
      .from('clinic_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle()
    if (currentError) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: currentError.message } })
      return
    }
    const clinicValues = {
      id: 1,
      name: parsed.data.name ?? current?.name ?? 'Clinica',
      appointment_duration: parsed.data.appointment_duration ?? current?.appointment_duration ?? 30,
      min_advance_hours: parsed.data.min_advance_hours ?? current?.min_advance_hours ?? 24,
      max_future_days: parsed.data.max_future_days ?? current?.max_future_days ?? 60,
      cancellation_hours: parsed.data.cancellation_hours ?? current?.cancellation_hours ?? 24,
      required_patient_fields: parsed.data.required_patient_fields ?? current?.required_patient_fields,
    }
    const { data: clinic, error: clinicError } = await supabase
      .from('clinic_settings')
      .upsert(clinicValues)
      .select('*')
      .single()
    if (clinicError) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: clinicError.message } })
      return
    }
    const { error: appointmentError } = await supabase
      .from('appointment_settings')
      .upsert({
        id: 1,
        default_duration_minutes: clinicValues.appointment_duration,
        min_advance_minutes: clinicValues.min_advance_hours * 60,
        max_future_days: clinicValues.max_future_days,
      })
    if (appointmentError) {
      response.status(400).json({ error: { code: 'DATABASE_ERROR', message: appointmentError.message } })
      return
    }
    await supabase.from('audit_logs').insert({
      user_id: user.id,
      action: 'update',
      entity: 'clinic_settings',
      entity_id: '1',
    })
    response.json(clinic)
  })
app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  console.error(error)
  response.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Nao foi possivel concluir a requisicao.',
    },
  })
})

app.listen(port, () => {
  console.log(`API disponivel em http://localhost:${port}`)
})
