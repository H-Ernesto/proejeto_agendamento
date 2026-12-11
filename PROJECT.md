r# Sistema de Gerenciamento de Clinica

## Objetivo

Plataforma profissional para agendamento de consultas e gestao operacional de uma clinica medica, com perfis de administrador, medico e paciente.

## Tecnologias

- Frontend web: React, TypeScript e Vite
- Frontend mobile: React Native com Expo
- Backend: Node.js, Express e TypeScript
- Dados e autenticacao: Supabase, PostgreSQL e Supabase Auth
- Contratos compartilhados: pacote TypeScript interno

## Arquitetura

Monorepo simples com separacao por aplicacao:

- `apps/web`: interface responsiva para administradores, medicos e pacientes; o administrador gerencia agenda, cadastros, financeiro, configuracoes, auditoria e usuarios
- `apps/mobile`: aplicacao React Native Expo com autenticacao Supabase e area administrativa conectada a API
- `apps/api`: API REST e regras de negocio
- `packages/shared`: tipos, constantes e contratos compartilhados
- `supabase/migrations`: migrações e políticas RLS

O frontend deve chamar a API com a sessao do Supabase. Validacoes criticas devem permanecer no backend e no banco.

## Modulos planejados

- Autenticacao, perfis e permissoes
- Pacientes, medicos e especialidades
- Agenda e agendamentos
- Dashboards por perfil
- Administracao web: agenda, pacientes, medicos, especialidades, financeiro, configuracoes, auditoria e usuarios
- Prontuario, receitas, exames e documentos privados
- Pagamentos manuais e notificacoes
- Relatorios administrativos

## Banco de dados

Entidades previstas: `users`, `profiles`, `patients`, `doctors`, `specialties`, `doctor_specialties`, `clinic_settings`, `clinic_working_hours`, `appointment_settings`, `doctor_blocked_days`, `appointments`, `appointment_history`, `medical_records`, `medical_documents`, `prescriptions`, `exams`, `payments`, `notifications`, `notification_preferences` e `audit_logs`.

O banco usara chaves estrangeiras, restricoes, indices e campos de auditoria. RLS sera aplicado a prontuario, documentos e dados pessoais.

## Regras principais

- Apenas o administrador gerencia medicos, especialidades e configuracoes
- O paciente solicita consultas e acompanha seus proprios registros
- O medico aprova, recusa e registra atendimentos apenas de consultas autorizadas
- Agendamentos passam por PENDENTE, CONFIRMADO, RECUSADO, CANCELADO, CONCLUIDO ou NAO_COMPARECEU
- Historico de alteracoes do agendamento sera preservado
- Nunca armazenar senhas em texto puro
- Contas novas sao criadas pelo administrador via Supabase Auth; a senha e validada e nunca persistida pela API ou pelo app
- Documentos medicos devem usar Storage privado e URLs assinadas
- A chave `service_role` fica somente na API; o banco concede a ela os privilegios necessarios sem abrir acesso a `anon`
- O perfil `admin` gerencia cadastros, agenda, pagamentos, configuracoes e auditoria por endpoints protegidos; as telas mobile usam o token da sessao, nunca a chave administrativa

## Variaveis de ambiente

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_API_URL`
- `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY` em `apps/mobile/.env`
- `EXPO_PUBLIC_API_URL` em `apps/mobile/.env`, com o IP local do computador para testes no Expo Go
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `PORT`

Credenciais administrativas nunca devem ser expostas ao frontend.

## Execucao

1. Instale dependencias com `npm install`
2. Configure os arquivos `.env`
3. Execute `npm run dev`
4. Execute `npm run dev:api` para a API
