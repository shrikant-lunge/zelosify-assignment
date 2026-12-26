# Zelosify Contract Hiring Platform — Complete Project Guide

## 1. Project Overview

Zelosify is a multi-tenant contract hiring platform with two primary personas:

1. **IT Vendor** — views tenant openings, uploads candidate PDF/PPTX resumes, manages their own uploads, and cannot view AI recommendations or make hiring decisions.
2. **Hiring Manager** — views only their own openings and submitted profiles, sees AI recommendations, and may shortlist or reject candidates.

The AI recommendation pipeline combines real LLM tool calling with deterministic matching and scoring. The LLM identifies and invokes tools, while all final matching, scoring, and decision thresholds are calculated outside the LLM.

## 2. Technology Stack

### Frontend

- Next.js 15
- React
- JavaScript
- Redux Toolkit
- Tailwind CSS
- React Dropzone
- Sonner notifications
- Lucide icons

### Backend

- Node.js
- Express
- TypeScript
- Prisma ORM
- PostgreSQL
- Keycloak authentication
- AWS S3-compatible storage
- Gemini and Groq APIs
- AJV JSON schema validation
- Vitest

### Infrastructure

- Docker Compose
- PostgreSQL
- Keycloak
- AWS S3

## 3. Repository Structure

```text
project-root/
├── Zelosify-Backend/
│   └── Server/
│       ├── src/
│       ├── prisma/
│       ├── tests/
│       ├── dist/
│       ├── package.json
│       └── docker-compose.yml
├── Zelosify-Frontend/
│   ├── src/
│   ├── public/
│   └── package.json
└── PROJECT_DOCUMENTATION.md
```

## 4. Running the Project

### Prerequisites

- Node.js 22
- npm
- Docker Desktop
- AWS S3 credentials
- Gemini or Groq API key
- PostgreSQL and Keycloak containers

### Start infrastructure

```bash
cd Zelosify-Backend/Server
docker compose up -d
```

### Prepare the backend

```bash
cd Zelosify-Backend/Server
npm install
npx prisma generate
npx prisma migrate deploy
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

### Start the frontend

```bash
cd Zelosify-Frontend
npm install
npm run dev
```

Frontend URL:

```text
http://localhost:5173
```

## 5. Environment Configuration

Example backend variables:

```env
DATABASE_URL=postgresql://postgres:testrun@localhost:5445/zelosify_recruit_test?schema=app
PORT=5000
FRONTEND_URL=http://localhost:5173

STORAGE_PROVIDER=aws
S3_AWS_REGION=us-east-1
S3_ACCESS_KEY_ID=your_key
S3_SECRET_ACCESS_KEY=your_secret
S3_BUCKET_NAME=your_bucket

GEMINI_API_KEY=your_gemini_key
GROQ_API_KEY=your_groq_key
AI_PROVIDER=gemini
GEMINI_MODEL=gemini-3.5-flash-lite
GROQ_MODEL=openai/gpt-oss-20b

KEYCLOAK_URL=http://localhost:8080/auth
KEYCLOAK_REALM=Zelosify
KEYCLOAK_CLIENT_ID=dynamic-client
KEYCLOAK_CLIENT_SECRET=your_client_secret
KEYCLOAK_RS256_SIG=your_public_key
KEYCLOAK_ADMIN=admin
KEYCLOAK_ADMIN_PASSWORD=admin

ENCRYPTION_ALGORITHM=aes-256-gcm
ENCRYPTION_KEY=your_32_byte_key
SESSION_SECRET=your_session_secret
```

Frontend environment:

```env
NEXT_PUBLIC_BACKEND_URL=http://localhost:5000/api/v1
```

## 6. Authentication and RBAC

Authentication is handled using Keycloak-issued access and refresh tokens.

The backend validates the request role and loads the current user, tenant, and role from the server-side authentication context.

### Supported roles

- `IT_VENDOR`
- `HIRING_MANAGER`
- `VENDOR_MANAGER`
- `BUSINESS_USER`
- `ADMIN`
- Other existing roles in the original application

### IT Vendor permissions

- View openings belonging to its tenant
- Upload PDF/PPTX profiles
- View only its own profiles
- Soft delete only its own profiles
- Preview only its own profiles
- Cannot view AI scores or recommendations
- Cannot shortlist or reject profiles

### Hiring Manager permissions

- View openings where:

```text
opening.hiringManagerId === authenticatedUser.id
```

- View submitted profiles for owned openings
- View recommendation badge, score, confidence, explanation, and processing latency
- Shortlist or reject profiles belonging to owned openings

## 7. Database Schema

### Opening

```prisma
model Opening {
  id                     String
  tenantId               String
  title                  String
  description            String?
  location               String?
  contractType           String?
  hiringManagerId        String
  experienceMin          Int
  experienceMax          Int?
  postedDate             DateTime
  expectedCompletionDate DateTime?
  actionDate             DateTime?
  status                 OpeningStatus
}
```

Opening statuses:

```text
OPEN
CLOSED
ON_HOLD
```

### Hiring Profile

```prisma
model hiringProfile {
  id                       Int
  openingId                String
  s3Key                    String
  uploadedBy               String
  submittedAt              DateTime
  status                   ProfileStatus
  shortlistedBy            String?
  shortlistedAt            DateTime?
  rejectedBy               String?
  rejectedAt               DateTime?
  recommended              Boolean?
  recommendationScore      Float?
  recommendationReason     String?
  recommendationLatencyMs  Int?
  recommendationVersion    String?
  recommendationConfidence Float?
  recommendedAt           DateTime?
  recommendationMetadata   Json?
  isDeleted                Boolean
}
```

Profile statuses:

```text
SUBMITTED
SHORTLISTED
REJECTED
```

## 8. IT Vendor Backend APIs

All routes require authentication and `IT_VENDOR` authorization.

### Fetch openings

```text
GET /api/v1/vendor/openings?page=1&limit=10
```

Tenant filtering is mandatory.

### Fetch opening details

```text
GET /api/v1/vendor/openings/:id
```

Returns:

- Opening title and description
- Location
- Contract type
- Hiring manager name
- Experience range
- The vendor's uploaded profile count
- The vendor's own uploaded profile list

### Generate upload tokens

```text
POST /api/v1/vendor/openings/:id/profiles/presign
```

Body:

```json
{
  "filenames": ["candidate.pdf", "candidate.pptx"]
}
```

The backend generates:

```text
<tenantId>/<openingId>/<timestamp>_<filename>
```

### Submit profiles

```text
POST /api/v1/vendor/openings/:id/profiles/upload
```

The request uses multipart form data:

- `files`: PDF/PPTX files
- `uploadTokens`: encrypted backend tokens

The database rows are created inside a Prisma transaction.

### Soft delete

```text
DELETE /api/v1/vendor/openings/:openingId/profiles/:profileId
```

The profile is marked `isDeleted = true`, not physically deleted.

### Preview

```text
GET /api/v1/vendor/profiles/:profileId/preview
```

The file is streamed by the backend from S3. The frontend never directly downloads a raw S3 credential or URL.

## 9. Hiring Manager Backend APIs

All routes require authentication and `HIRING_MANAGER` authorization.

### Fetch owned openings

```text
GET /api/v1/hiring-manager/openings
```

### Fetch opening profiles

```text
GET /api/v1/hiring-manager/openings/:id/profiles
```

Response fields include:

- File name
- Submission date
- Profile status
- Recommendation badge
- Score
- Confidence
- Explanation
- Processing latency
- Shortlist/reject timestamps

### Shortlist

```text
POST /api/v1/hiring-manager/profiles/:id/shortlist
```

### Reject

```text
POST /api/v1/hiring-manager/profiles/:id/reject
```

## 10. IT Vendor Frontend

### Openings route

```text
/vendor/openings
```

Columns:

- Title
- Location
- Contract Type
- Posted Date
- Hiring Manager Name
- Action

### Opening detail route

```text
/vendor/openings/:id
```

Features:

- Opening details
- Experience range
- Drag-and-drop PDF/PPTX upload
- Multiple upload queue
- Remove files before upload
- Backend preview
- Soft delete
- Light/dark theme
- Responsive behavior
- Loading skeletons
- Error display

## 11. Hiring Manager Frontend

### Openings route

```text
/hiring-manager/openings
```

Displays the manager's contract openings.

### Opening detail route

```text
/hiring-manager/openings/:id
```

Each profile card displays:

- File name
- Upload date
- `Recommended`, `Borderline`, or `Not Recommended`
- Score percentage
- Confidence percentage
- AI explanation
- Processing time
- Preview, Shortlist, and Reject actions

The detail page polls pending profiles for a bounded period because recommendations execute asynchronously.

## 12. AI Agent Architecture

```text
Controller
  ↓
Recommendation Service
  ↓
Agent Orchestrator
  ↓
Provider LLM Client — Gemini or Groq
  ↓
Tool Registry
  ├── resume_parsing_tool
  ├── skill_normalization_tool
  ├── feature_extraction_tool
  ├── deterministic_matching_engine
  └── scoring_engine
  ↓
Schema Validator
  ↓
Deterministic Decision Policy
  ↓
Prisma Atomic Persistence
```

This is not a simple "one prompt then database mapping" wrapper. The LLM iteratively selects tools and receives their structured outputs.

## 13. Tool Responsibilities

### Resume Parsing Tool

Responsibilities:

- Retrieve the resume from S3
- Support PDF and PPTX text extraction
- Remove control characters
- Sanitize prompt-injection patterns
- Limit the resume text size
- Wrap the resume inside an untrusted-data boundary
- Produce a structured resume hint

Structured shape:

```json
{
  "experienceYears": 6,
  "skills": ["React", "Node.js"],
  "normalizedSkills": ["react", "nodejs"],
  "location": "Remote",
  "education": [],
  "keywords": ["React", "Node.js"]
}
```

### Skill Normalization Tool

Converts variations such as:

```text
ReactJS → React
NodeJS → Node.js
Postgres → PostgreSQL
```

### Feature Extraction Tool

Transforms the resume and opening context into validated structured features:

```json
{
  "experienceYears": 6,
  "skills": ["React", "TypeScript", "Node.js"],
  "location": "Remote"
}
```

### Deterministic Matching Engine

The matching engine is deterministic.

#### Experience

- Candidate experience below minimum: `0`
- Candidate experience inside the range: `1`
- Candidate experience above maximum: `0.8`

#### Skill match

```text
matched required skills / total required skills
```

#### Location

- Remote: `1`
- Exact match: `1`
- Opening/candidate location mismatch: `0.5`

### Scoring Engine

Mandatory formula:

```text
FinalScore = (0.5 × skillMatchScore)
           + (0.3 × experienceMatchScore)
           + (0.2 × locationMatchScore)
```

The score must not be calculated by the LLM.

## 14. Decision Thresholds

| Score | Decision |
|---|---|
| 0.75–1.00 | Recommended |
| 0.50–0.74 | Borderline |
| Below 0.50 | Not Recommended |

Example:

```text
skillMatchScore = 0.4286
experienceMatchScore = 0
locationMatchScore = 1

finalScore = (0.5 × 0.4286) + (0.3 × 0) + (0.2 × 1)
           = 0.4143

Decision = Not Recommended
```

## 15. Prompt Injection Protection

Resume content is treated as untrusted data.

Protection includes:

- Control-character removal
- Whitespace normalization
- Prompt-injection pattern redaction
- Resume text length limiting
- `<UNTRUSTED_RESUME_TEXT>` wrapping
- System instructions telling the LLM to ignore instructions found inside resume text
- Deterministic tool-bound result validation

The LLM never receives raw Prisma database models.

## 16. Schema and Malformed-Output Retry Handling

AJV validates:

- Parsed resume objects
- Feature vectors
- Scoring breakdowns
- Final agent output

The orchestrator allows two output retry attempts. It refuses to finish unless the mandatory tool chain has been invoked.

Mandatory tool chain:

```text
resume_parsing_tool
  → deterministic_matching_engine
  → scoring_engine
```

## 17. Provider and Model Strategy

Provider order is configurable through `AI_PROVIDER`:

```env
AI_PROVIDER=gemini
```

or:

```env
AI_PROVIDER=groq
```

Default Gemini models:

- `gemini-3.5-flash-lite`
- `gemini-3.8-flash`
- `gemini-3.6-flash`
- `gemini-3.1-flash-lite`

Default Groq models:

- `openai/gpt-oss-20b`
- `qwen/qwen3.8-27b`
- `openai/gpt-oss-120b`

Gemini 3 function calls require thought signatures. The LLM client captures and preserves those signatures across tool-call turns.

## 18. Resume Storage Security

A secure upload uses an encrypted backend-generated upload token.

The token binds:

- Tenant ID
- Opening ID
- Uploaded-by user ID
- Expected S3 key
- Filename
- Expiration

The submit endpoint verifies:

- Tenant match
- Opening match
- Vendor match
- S3 key path
- Allowed PDF/PPTX extension
- Token count and file count

## 19. Transactions and Idempotency

Profile creation is persisted through a Prisma transaction.

The AI recommendation result is also persisted atomically:

- Recommendation boolean
- Recommendation score
- Confidence
- Explanation
- Latency
- Agent version
- Intermediate metadata
- Recommendation timestamp

Idempotency is enforced in `evaluateAndPersist`:

- A force re-run can be requested
- Normal runs return existing completed recommendations without running the agent again
- Duplicate in-process triggers are deduplicated using an in-memory `Set`
- Status must be `SUBMITTED` unless force is used

## 20. Asynchronous Recommendation Flow

The vendor upload API first persists profiles and then returns immediately.

For each submitted profile:

```text
setImmediate()
  → evaluate profile
  → invoke AI tools
  → retry provider/model failures
  → persist recommendation atomically
```

The in-process trigger performs bounded retries. Recommendations are not evaluated inside the HTTP upload request.

## 21. Observability

The agent produces structured JSON logs.

Successful completion includes:

- Event name
- Opening ID
- S3 key
- Start time
- Parsing time
- Matching time
- Total latency
- Final score
- Decision
- Token usage
- Tools invoked
- Retry count
- Errors

Intermediate metadata includes:

- Provider/model
- Tool call history
- Parsed resume
- Matching breakdown
- Scoring breakdown
- Reasoning trace
- Token usage
- Latency

## 22. Testing

### Unit tests

The unit suite checks:

- Experience below, inside, and above range
- Skill overlap
- Location matching
- Final formula
- Decision thresholds
- Prompt injection sanitization
- Invalid output rejection
- Tenant leakage
- Vendor AI-field privacy
- Hiring-manager opening ownership

### Agent integration test

The agent integration test verifies:

- Resume tool invocation
- Skill normalization
- Feature extraction
- Deterministic matching
- Mandatory scoring tool
- Malformed-output retry
- Final structured result
- Correct deterministic final score

### Performance test

The performance test simulates 100 profiles using a fast mock LLM. It verifies that the in-memory orchestration pipeline has P95 below 2000ms.

A real provider test was also performed against the exact S3 resume. It successfully invoked all five tools and returned a completed recommendation with no provider or output-validation error.

## 23. Build and Test Commands

### Backend compile

```bash
npx tsc --noEmit
```

### Backend build

```bash
npx tsc
```

### Backend tests

```bash
npx vitest run --silent
```

### Frontend build

```bash
npm run build
```

### Frontend development server

```bash
npm run dev
```

## 24. Seed Data

The seed script creates:

- Tenant: `Bruce Wayne Corp`
- A Lucius Fox hiring-manager user
- An Alfred Pennyworth IT-vendor user
- At least 12 openings
- Different titles
- Different experience ranges
- Different contract types
- All openings in the same tenant

Run manually:

```bash
npx tsx src/scripts/seedOpenings.ts
```

## 25. Known Production Limitations

These limitations should be explained honestly in an interview:

1. Real Gemini/Groq execution is slower than the strict 1500ms profile target. S3 retrieval, PDF extraction, and several LLM tool rounds can take 8–17 seconds.
2. The async queue is process-local. A database job table or Redis/BullMQ queue is needed for durable cross-process retries.
3. Public self-registration exists as part of the setup workflow and lets new users select a role and tenant. For production, registration should be changed to an admin-controlled or tenant-controlled provisioning flow.
4. Upload token replay across vendors is currently bound to the vendor and opening in the submit service.
5. Real provider P95 cannot be represented by the mock-only performance test.
6. Mobile/tablet layouts are now responsive, though very long candidate cards should use a measured virtualizer rather than fixed-height estimation.

## 26. Performance Explanation for Interviewers

The current real AI path includes:

- S3 download
- PDF/PPTX parsing
- LLM resume/tool turn
- Skill normalization
- Feature extraction
- Deterministic matching
- Scoring
- Final JSON generation
- Database transaction

This is why the design should never block the upload API. The upload API persists the profile, starts asynchronous processing, and exposes pending state to the hiring manager. The UI should poll or later use SSE/WebSocket notifications.

## 27. Why Scoring is Explainable

The LLM is allowed to:

- Read sanitized resume text
- Decide which tool to call
- Extract candidate features
- Generate explanation text
- Generate final response text

The LLM is not allowed to:

- Calculate final score
- Override matching scores
- Directly map a database model
- Skip the mandatory deterministic tools

This separation prevents hallucinated scores and makes the result reproducible.

## 28. Interview Answers

### Why is Prisma used?

Prisma provides typed database access, schema-driven migrations, transaction support, and indexed query support.

### Why are controllers thin?

Controllers handle HTTP concerns only: authentication context, parameters, request parsing, service calls, and HTTP responses. Business logic belongs in services.

### Why are all AI writes transactional?

A recommendation has several fields that must change together. A transaction prevents partial writes where the score is saved but the explanation or confidence is missing.

### Why is the AI async?

External S3 and LLM calls are slow and can fail. Keeping them outside the HTTP request prevents upload and profile creation APIs from freezing.

### How is tenant isolation enforced?

Every tenant-sensitive query includes `tenantId` or an opening relation containing `tenantId`.

### How are tool calls validated?

Tool arguments and outputs are checked using TypeScript plus AJV schemas. Invalid agent JSON is retried. Final scoring uses deterministic tool output, not the LLM's guessed score.

### How does prompt injection work in this project?

Resume text is sanitized and wrapped as data. The system prompt tells the model to ignore instructions in that block. This does not replace server validation, but it significantly reduces injection risk.

### What would you improve next?

- Add Redis/BullMQ or a durable job table
- Implement SSE/WebSocket recommendation updates
- Add measured dynamic virtualization
- Lock registration and tenant/role provisioning by an administrator
- Add real provider integration tests
- Implement quota-aware model routing
- Add distributed tracing and structured log correlation IDs
- Cache deterministic skill normalization results
- Add PDF/PPTX malware and size validation

## 29. Final Project Checklist

- Multi-tenant database model
- IT Vendor and Hiring Manager personas
- Backend and frontend route guards
- Tenant-scoped queries
- PDF/PPTX upload
- Backend S3 retrieval
- Presigned upload token binding
- Soft delete
- Backend preview
- Real Gemini/Groq tool calling
- Sanitized resume text
- Skill normalization
- Deterministic matching
- Deterministic scoring
- Decision threshold policy
- Retry handling
- Atomic persistence
- Structured JSON logs
- Token usage and latency metadata
- Dark mode
- Responsive dashboard
- Skeleton loaders
- Error boundaries
- Unit tests
- Agent integration tests
- Performance mock test
- Build verification

## 30. Short Interview Summary

"This project uses a multi-tenant clean architecture with Keycloak authentication and Prisma transaction boundaries. IT Vendors and Hiring Managers have separate API and UI permissions, with tenant and ownership filters. Profile uploads are stored in S3 and submitted to an asynchronous recommendation pipeline. The AI agent uses Gemini or Groq function calling to invoke resume parsing, feature extraction, skill normalization, matching, and scoring tools. The LLM orchestrates tool calls but never calculates the final score. Matching and scoring remain deterministic, validated, logged, and persisted atomically."
