# Zelosify Contract Hiring Platform

A production-oriented, multi-tenant contract hiring platform for IT Vendors and Hiring Managers. The project combines secure profile uploads, Keycloak authentication, tenant-isolated backend APIs, and an LLM tool-calling recommendation agent built with Gemini or Groq.

## Key Features

- Multi-tenant architecture
- IT Vendor and Hiring Manager personas
- API-level and UI-level role-based access control
- Tenant ownership verification on data queries
- PDF and PPTX candidate profile uploads
- Secure AWS S3 storage
- Backend-generated and encrypted upload tokens
- Vendor profile ownership, soft deletion, and backend preview
- Hiring-manager profile review, shortlist, and reject workflows
- Real Gemini/Groq function-calling agent
- Deterministic candidate matching and scoring
- Prompt-injection mitigation
- Structured JSON output validation
- Retry and provider/model fallback handling
- Atomic Prisma recommendation persistence
- Structured recommendation logs and persisted metadata
- Responsive Next.js frontend with dark mode
- Skeleton loaders and virtualized candidate-card rendering

## Personas

### IT Vendor

An IT Vendor can:

- View openings belonging to the tenant
- View opening details
- Upload one or multiple PDF/PPTX files
- View only their own uploaded profiles
- Soft delete only their own profiles
- Preview their own uploaded files

An IT Vendor cannot:

- View AI recommendation scores or explanations
- See other vendors' uploaded profiles
- Shortlist or reject a profile
- Use hiring-manager APIs

### Hiring Manager

A Hiring Manager can:

- View only their own openings
- View profiles submitted for their openings
- View AI recommendation badges, score, confidence, explanation, and processing latency
- Shortlist or reject profiles

A Hiring Manager cannot:

- View another manager's openings
- Shortlist or reject another manager's profiles
- Upload profiles

## Technology Stack

### Frontend

- Next.js 15
- React 19
- Redux Toolkit
- Tailwind CSS
- React Dropzone
- Lucide React
- Sonner
- Next Themes

### Backend

- Node.js 22
- Express
- TypeScript
- Prisma
- PostgreSQL
- Keycloak
- AWS S3 SDK
- Gemini API
- Groq OpenAI-compatible API
- AJV schema validation
- Vitest

### Infrastructure

- Docker Compose
- PostgreSQL container
- Keycloak container
- AWS S3

## Repository Structure

```text
zelosify-contract-hiring/
├── Zelosify-Backend/
│   └── Server/
│       ├── src/
│       ├── prisma/
│       ├── tests/
│       ├── dist/
│       ├── docker-compose.yml
│       ├── package.json
│       └── .env.example
├── Zelosify-Frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── .env.example
└── README.md
```

## System Architecture

```text
Frontend
  → Express Router
  → Authentication Middleware
  → Role Authorization Middleware
  → Thin Controller
  → Hiring or Vendor Service
  → Prisma Transaction
  → AWS S3

Recommendation Pipeline
  → Recommendation Service
  → Agent Orchestrator
  → Gemini or Groq Tool-Calling LLM
  → Resume Parsing Tool
  → Skill Normalization Tool
  → Feature Extraction Tool
  → Deterministic Matching Engine
  → Scoring Engine
  → AJV Schema Validation
  → Decision Policy
  → Atomic Prisma Persistence
```

## Prerequisites

Install:

- Node.js 22 or later
- npm
- Docker Desktop
- Docker Compose v2
- Git
- AWS S3 access credentials
- Gemini or Groq API credentials

## Environment Variables

### Backend

Copy the example file:

```powershell
cd Zelosify-Backend\Server
Copy-Item .env.example .env
```

Configure database, Keycloak, AWS S3, and LLM credentials in `.env`.

Important variables:

```env
DATABASE_URL=postgresql://postgres:testrun@localhost:5445/zelosify_recruit_test?schema=app
PORT=5000
FRONTEND_URL=http://localhost:5173

STORAGE_PROVIDER=aws
S3_AWS_REGION=us-east-1
S3_ACCESS_KEY_ID=<your-aws-access-key>
S3_SECRET_ACCESS_KEY=<your-aws-secret-key>
S3_BUCKET_NAME=<your-s3-bucket>

GEMINI_API_KEY=<your-gemini-key>
GROQ_API_KEY=<your-groq-key>
AI_PROVIDER=gemini

KEYCLOAK_URL=http://localhost:8080/auth
KEYCLOAK_REALM=Zelosify
KEYCLOAK_CLIENT_ID=dynamic-client
KEYCLOAK_CLIENT_SECRET=<your-keycloak-secret>
KEYCLOAK_RS256_SIG=<your-rs256-public-key>

ENCRYPTION_ALGORITHM=aes-256-gcm
ENCRYPTION_KEY=<your-encryption-key>
SESSION_SECRET=<your-session-secret>
```

Never commit `.env`.

### Frontend

Create:

```text
Zelosify-Frontend/.env
```

```env
NEXT_PUBLIC_BACKEND_URL=http://localhost:5000/api/v1
```

## Running the Project

### 1. Start Docker services

```powershell
cd Zelosify-Backend\Server
docker compose up -d
```

This starts:

- PostgreSQL on host port `5445`
- Keycloak on host port `8080`

Check status:

```powershell
docker compose ps
```

### 2. Configure and prepare the database

```powershell
cd Zelosify-Backend\Server
npm install
npx prisma generate
npx prisma migrate deploy
```

For development migration creation:

```powershell
npx prisma migrate dev
```

Optional database UI:

```powershell
npx prisma studio
```

Prisma Studio is available at:

```text
http://localhost:5555
```

### 3. Start Keycloak configuration

Open:

```text
http://localhost:8080
```

Default development administrator:

```text
Username: admin
Password: admin
```

Create or verify:

1. Realm: `Zelosify`
2. Client: `dynamic-client`
3. Direct Access Grants enabled
4. Realm roles:
   - `IT_VENDOR`
   - `HIRING_MANAGER`
   - `VENDOR_MANAGER`
   - `BUSINESS_USER`
5. Public RS256 key copied into `KEYCLOAK_RS256_SIG`

### 4. Start the backend

```powershell
cd Zelosify-Backend\Server
npm run dev
```

Backend URL:

```text
http://localhost:5000
```

API base URL:

```text
http://localhost:5000/api/v1
```

### 5. Start the frontend

Open another terminal:

```powershell
cd Zelosify-Frontend
npm install
npm run dev
```

Frontend URL:

```text
http://localhost:5173
```

Login page:

```text
http://localhost:5173/login
```

## Seed Data

The seed script creates:

- Tenant named `Bruce Wayne Corp`
- 12 varied openings
- Different roles and experience ranges
- Multiple contract types
- One hiring-manager account
- One IT-vendor account

Run:

```powershell
cd Zelosify-Backend\Server
npx tsx src/scripts/seedOpenings.ts
```

## User Registration

Self-registration is available through the backend API:

```text
POST /api/v1/auth/register
```

Example body:

```json
{
  "username": "vendor1",
  "email": "vendor1@example.com",
  "password": "StrongPassword123!",
  "firstName": "Test",
  "lastName": "Vendor",
  "phoneNumber": "+1234567890",
  "tenantId": "your-tenant-id",
  "department": "IT",
  "role": "IT_VENDOR"
}
```

Successful registration returns a TOTP QR code and setup URL. Configure TOTP in an authenticator app before login.

## Vendor APIs

### Fetch tenant openings

```text
GET /api/v1/vendor/openings?page=1&limit=10
```

### Fetch opening details

```text
GET /api/v1/vendor/openings/:id
```

### Generate profile upload tokens

```text
POST /api/v1/vendor/openings/:id/profiles/presign
```

Example body:

```json
{
  "filenames": ["candidate.pdf", "candidate.pptx"]
}
```

### Submit profile files

```text
POST /api/v1/vendor/openings/:id/profiles/upload
```

The upload is multipart form data containing:

- `files`
- `uploadTokens`

### Soft delete a profile

```text
DELETE /api/v1/vendor/openings/:openingId/profiles/:profileId
```

### Preview a profile

```text
GET /api/v1/vendor/profiles/:profileId/preview
```

## Hiring Manager APIs

### Fetch owned openings

```text
GET /api/v1/hiring-manager/openings
```

### Fetch profiles for one opening

```text
GET /api/v1/hiring-manager/openings/:id/profiles
```

### Shortlist a profile

```text
POST /api/v1/hiring-manager/profiles/:id/shortlist
```

### Reject a profile

```text
POST /api/v1/hiring-manager/profiles/:id/reject
```

## Frontend Routes

### IT Vendor

```text
/vendor/openings
/vendor/openings/:id
```

### Hiring Manager

```text
/hiring-manager/openings
/hiring-manager/openings/:id
```

## Database Schema

### Opening

Fields include:

- Tenant ID
- Title
- Description
- Location
- Contract type
- Hiring-manager ID
- Minimum experience
- Maximum experience
- Posting date
- Completion/action dates
- Opening status

Opening statuses:

```text
OPEN
CLOSED
ON_HOLD
```

### Hiring Profile

Fields include:

- Opening ID
- Unique S3 key
- Uploaded-by user ID
- Submission time
- Profile status
- Shortlist/reject metadata
- Recommendation boolean
- Score
- Confidence
- Explanation
- Processing latency
- Agent version
- Recommendation metadata
- Recommended timestamp
- Soft-delete flag

Profile statuses:

```text
SUBMITTED
SHORTLISTED
REJECTED
```

## AI Agent

The AI recommendation pipeline dynamically invokes five tools.

```text
resume_parsing_tool
skill_normalization_tool
feature_extraction_tool
deterministic_matching_engine
scoring_engine
```

### Resume Parsing Tool

- Retrieves the profile securely from S3
- Supports PDF and PPTX files
- Extracts text
- Removes control characters
- Redacts prompt-injection patterns
- Limits text size
- Wraps resume content as untrusted data

### Skill Normalization Tool

Normalizes aliases such as:

```text
ReactJS  → React
NodeJS   → Node.js
Postgres → PostgreSQL
```

### Deterministic Matching Engine

#### Experience

- Below minimum: `0`
- Inside range: `1`
- Above maximum: `0.8`

#### Skills

```text
Skill Match = matched required skills / all required skills
```

#### Location

- Remote: `1`
- Exact location: `1`
- On-site mismatch: `0.5`

### Scoring Engine

```text
FinalScore = (0.5 × skillMatchScore)
           + (0.3 × experienceMatchScore)
           + (0.2 × locationMatchScore)
```

### Decision Thresholds

| Final Score | Decision |
|---|---|
| 0.75–1.00 | Recommended |
| 0.50–0.74 | Borderline |
| Below 0.50 | Not Recommended |

The LLM generates explanations and invokes tools, but it does not calculate or override the deterministic final score.

## Provider Configuration

Gemini is preferred by default:

```env
AI_PROVIDER=gemini
GEMINI_MODEL=gemini-3.5-flash-lite
```

Groq can be preferred instead:

```env
AI_PROVIDER=groq
GROQ_MODEL=openai/gpt-oss-20b
```

Fallback models and provider failover are implemented in `src/services/ai/llmClient.ts`.

## Prompt Injection Protection

Resume content is:

- Sanitized
- Length limited
- Injection patterns redacted
- Wrapped inside an `<UNTRUSTED_RESUME_TEXT>` boundary
- Never passed to the LLM as raw database model data

The system prompt explicitly tells the LLM to ignore instructions found inside resume content.

## Recommendation Persistence

Each completed recommendation is atomically persisted with:

- Recommended flag
- Score
- Confidence
- Explanation
- Latency
- Agent version
- Provider/model metadata
- Tool invocation history
- Parsed resume metadata
- Matching and scoring breakdown
- Retry count
- Recommendation timestamp

Idempotency prevents already-completed profiles from being evaluated repeatedly unless a force re-run is requested.

## Security

- Keycloak JWT authentication
- Role authorization middleware
- Tenant-scoped Prisma queries
- Hiring-manager ownership verification
- Vendor upload ownership verification
- S3 key and tenant path validation
- Encrypted upload tokens
- Upload token expiration
- Upload file count and extension validation
- Vendor AI-field filtering
- Resume prompt-injection sanitization
- Backend file preview and download
- Soft deletion instead of destructive profile removal

## Testing

Run backend tests:

```powershell
cd Zelosify-Backend\Server
npx vitest run --silent
```

Run backend TypeScript compilation:

```powershell
npx tsc --noEmit
```

Run frontend production build:

```powershell
cd Zelosify-Frontend
npm run build
```

Test coverage includes:

- Experience boundary scoring
- Skill overlap
- Location logic
- Final formula correctness
- Decision thresholds
- Prompt sanitization
- Invalid output validation
- Tenant leakage
- Vendor AI-field privacy
- Hiring-manager ownership protection
- Agent tool orchestration
- Mocked 100-profile performance test

## Production Build

### Backend

```powershell
cd Zelosify-Backend\Server
npm run build
npm start
```

### Frontend

```powershell
cd Zelosify-Frontend
npm run build
npm start
```

## Stop the Project

Stop backend and frontend using `Ctrl+C` in their terminals.

Stop Docker services:

```powershell
cd Zelosify-Backend\Server
docker compose stop
```

Remove Docker containers and network:

```powershell
docker compose down
```

## Current Known Production Considerations

- Real external LLM and S3 processing can exceed the strict 1500ms profile target. Recommendations run asynchronously.
- The in-process retry queue should be replaced by Redis/BullMQ or a durable database job table for multi-process production deployments.
- Public self-registration is suitable for the provided setup workflow but should become administrator-controlled in production.
- Real provider P95 testing should include S3 parsing, database writes, and external API round trips.
- Dynamic card virtualization should use measured card heights instead of fixed-height estimation for very long explanations.

## Interview Summary

This project demonstrates clean separation of concerns, multi-tenant security, real tool-calling AI orchestration, deterministic hiring logic, S3 file security, Prisma transactions, and asynchronous processing.

The LLM is used to decide and invoke tools and to produce explanations, but all tenant security, matching rules, final scores, decision thresholds, and database writes remain under application control.
