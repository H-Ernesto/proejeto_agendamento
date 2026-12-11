# CliniAgenda

Sistema de agendamento e gestao de clinica com aplicacao web, aplicativo Expo, API REST e Supabase.

## Requisitos

- Node.js 22.12 ou superior e npm
- Conta e projeto no Supabase
- Expo Go no celular para testar o aplicativo mobile
- Supabase CLI para aplicar as migracoes. O Docker Desktop e necessario somente para rodar o Supabase localmente

## 1. Instalar dependencias

Na raiz do projeto:

```powershell
npm install
```

## 2. Configurar o Supabase

Crie um projeto no Supabase e copie a URL base e a chave publica (anon/publishable) em **Project Settings → API**.

Inicialize e vincule a CLI ao projeto remoto:

```powershell
npx supabase init
npx supabase login
npx supabase link --project-ref SEU_PROJECT_REF
npx supabase db push --remote
```

Substitua `SEU_PROJECT_REF` pela referencia do projeto, encontrada na URL do Supabase. O comando `db push --remote` aplica as migracoes que estao em `supabase/migrations`. Ele envia alteracoes ao banco remoto; confira se o projeto vinculado e o correto antes de executar.

### Criar o primeiro administrador

Como a tela de criacao de usuarios exige uma sessao de administrador, crie o primeiro usuario em **Supabase Dashboard → Authentication → Users**. Em seguida, copie o UUID desse usuario e execute no **SQL Editor**:

```sql
insert into public.profiles (id, role, full_name)
values ('UUID_DO_USUARIO_AUTH', 'admin', 'Administrador');
```

Depois disso, entre na aplicacao com esse usuario. Os demais usuarios podem ser criados pela area **Usuarios** da web.

## 3. Configurar variaveis de ambiente

Copie os exemplos na raiz do projeto:

```powershell
Copy-Item .env.example .env
Copy-Item apps/mobile/.env.example apps/mobile/.env
```

Preencha o `.env` da raiz:

| Variavel | Uso |
| --- | --- |
| `VITE_SUPABASE_URL` | URL base do projeto Supabase |
| `VITE_SUPABASE_ANON_KEY` | Chave publica do Supabase usada pelo web |
| `VITE_API_URL` | URL da API para o web; em desenvolvimento, `http://localhost:3001` |
| `CORS_ORIGIN` | Origem do web; em desenvolvimento, `http://localhost:5173` |
| `PORT` | Porta da API; por padrao, `3001` |
| `SUPABASE_URL` | URL base do projeto Supabase usada pela API |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave privada usada somente pela API |

Preencha `apps/mobile/.env`:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://SEU_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=SUA_CHAVE_PUBLICA
EXPO_PUBLIC_API_URL=http://IP_LOCAL_DO_COMPUTADOR:3001
```

Para descobrir o IP local no Windows, execute `ipconfig` e use o endereco IPv4 da rede Wi-Fi. O celular e o computador precisam estar na mesma rede. No mobile, nao use `localhost` para `EXPO_PUBLIC_API_URL`, pois ele apontaria para o proprio celular.

As URLs do Supabase devem ser a URL base, sem `/rest/v1`. Nunca coloque `SUPABASE_SERVICE_ROLE_KEY` em `apps/mobile/.env`, no web ou em qualquer variavel `VITE_`/`EXPO_PUBLIC_`. Os arquivos `.env` nao devem ser enviados ao Git.

## 4. Iniciar as aplicacoes

Abra tres terminais na raiz do projeto.

**Terminal 1 — API:**

```powershell
npm run dev:api
```

A API fica disponivel em `http://localhost:3001`.

**Terminal 2 — web:**

```powershell
npm run dev
```

Abra o endereco mostrado pelo Vite, normalmente `http://localhost:5173`.

**Terminal 3 — Expo:**

```powershell
npm run dev:mobile
```

Escaneie o QR code com o Expo Go. O celular precisa conseguir acessar o computador pela rede local; confira o IP configurado em `EXPO_PUBLIC_API_URL` e as regras do firewall se a API nao responder.

## Supabase local (opcional)

Para desenvolver com uma instancia local do Supabase, inicie o Docker Desktop e execute:

```powershell
npx supabase start
```

Esse modo inicia um banco local; ele e separado do projeto remoto. Para aplicar migracoes no projeto remoto, use `npx supabase db push --remote` depois de vincular o projeto.

## Validacao

```powershell
npm run build
npm test
npm run lint --workspace @clinica/web
```

## Estrutura

- `apps/web` — interface web responsiva para administradores, medicos e pacientes
- `apps/mobile` — aplicativo Expo; a area administrativa usa a API
- `apps/api` — API Express, regras de negocio e integracao com Supabase
- `supabase/migrations` — esquema, grants e politicas de acesso do banco
- `PROJECT.md` — objetivo, arquitetura e regras do projeto

Os modulos de prontuario, receitas, exames e documentos ainda estao em desenvolvimento. Consulte `TASK.md` para o estado das fases.
