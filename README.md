# PulseWatch

**Uptime monitoring and incident management for small DevOps teams**

PulseWatch is a MERN-stack application that monitors HTTP/HTTPS services, detects outages, and helps engineers track and resolve incidents. It replaces the need to manually check multiple endpoints and coordinate service failures separately.

Built by **Tanishka Muttha** for the Frigga Cloud Labs Software Developer Intern take-home assignment.

**Live demo:** [pulsewatch-eight.vercel.app](https://pulsewatch-eight.vercel.app)  
**Source code:** [GitHub repository](https://github.com/Tanishka-Muttha/PulseWatch)

## Features

- **Service monitoring:** Add services, assign owners and severity, pause or resume monitoring, and view their health.
- **Automatic incident management:** Open an incident after three consecutive failed checks, assign it to the service owner, and resolve it automatically on recovery.
- **Manual incidents:** Create, filter, assign and investigate incidents with a timestamped activity timeline.
- **Analytics:** View 24-hour uptime, response-time charts, service health, incident counts and mean time to resolve (MTTR).
- **Authentication and access control:** JWT authentication, hashed passwords and Admin/Engineer roles.
- **Controlled downtime simulation:** A demo endpoint can return HTTP 200 or 503 so the incident lifecycle can be tested without affecting a real service.

## How it works

```mermaid
flowchart TD
    A[Admin adds service] --> B[MongoDB stores configuration]
    B --> C[Scheduler checks active URLs]
    C --> D[Record check result and response time]
    D --> E{Service healthy?}
    E -->|Yes| F[Reset failure counter]
    F --> G[Resolve active automatic incident]
    E -->|No| H[Increment failure counter]
    H --> I{Three or more failures?}
    I -->|Yes| J[Create incident if none is active]
    J --> K[Assign service owner]
    D --> L[Update analytics and history]
```

The backend checks active services using Axios, normally once per minute, with a five-second request timeout. HTTP status codes 200–399 are considered successful. HTTP errors, timeouts and network failures are recorded as unsuccessful checks. Automatic recovery applies to automatic incidents, not manually created ones.

## User roles

| Action | Admin | Engineer |
| --- | --- | --- |
| View dashboard, services and incidents | Yes | Yes |
| Create, update, delete or pause services | Yes | No |
| Create manual incidents and add comments | Yes | Yes |
| Reassign incidents | Yes | No |
| Update incident status | Yes | Assigned incidents |
| Toggle simulated downtime | Yes | No |

New registrations receive the Engineer role. Admin credentials for evaluation can be shared separately; no passwords are stored in this repository.

## Architecture and tech stack

```mermaid
flowchart LR
    UI[React / Vite<br/>Vercel] <-->|REST API / JWT| API[Node.js / Express<br/>Render]
    API <--> DB[(MongoDB Atlas)]
    JOB[node-cron scheduler] --> PING[Axios health checks]
    PING --> TARGET[Monitored HTTP services]
    JOB --> DB
    JOB --> INCIDENT[Incident lifecycle logic]
    INCIDENT --> DB
```

| Layer | Technologies |
| --- | --- |
| Frontend | React, Vite, plain CSS, Recharts, Lucide React |
| Backend | Node.js, Express, Mongoose |
| Database | MongoDB |
| Security and validation | JWT, bcryptjs, Joi, URL validation |
| Scheduling and monitoring | node-cron, Axios |
| Testing | Jest, Supertest, mongodb-memory-server |
| Deployment | Vercel, Render, MongoDB Atlas |

The backend separates routes, controllers, services, validators, models and middleware. The four main data models are User, Service, CheckResult and Incident. Check history expires after seven days using a MongoDB TTL index.

## Running locally

### Prerequisites

- Node.js 24 (the development environment used for this project)
- npm
- A MongoDB Atlas database or local MongoDB instance

### 1. Clone and configure the backend

```bash
git clone https://github.com/Tanishka-Muttha/PulseWatch.git
cd PulseWatch/server
npm ci
```

Copy `.env.example` to `.env` and configure the following:

```dotenv
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/pulsewatch
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
PING_INTERVAL_MINUTES=1
ENABLE_DEMO_MODE=false
```

Use your own MongoDB URI and a strong JWT secret. Never commit the actual `.env` file.

### 2. Populate optional demonstration data

For a dedicated development database, add the following to the server's `.env`. Choose your own passwords.

```dotenv
SEED_ADMIN_EMAIL=arjun.mehta@example.com
SEED_ADMIN_PASSWORD=replace_with_dev_admin_password
SEED_ENGINEER1_EMAIL=priya.nair@example.com
SEED_ENGINEER2_EMAIL=rohan.kapoor@example.com
SEED_ENGINEER_PASSWORD=replace_with_dev_engineer_password
```

```bash
npm run seed
npm run dev
```

The seed script is optional and idempotent. It creates sample services, users, incidents and synthetic historical checks without dropping collections or resetting existing users' passwords.

### 3. Start the frontend

Open a second terminal from the repository root:

```bash
cd client
npm ci
```

Create `client/.env` with:

```dotenv
VITE_API_URL=http://localhost:5000/api
```

```bash
npm run dev
```

Open http://localhost:5173. The API health endpoint is http://localhost:5000/api/health.

## Demo workflow

1. Sign in as the demo administrator.
2. Open Services and inspect a monitored endpoint and its check history.
3. For the local outage simulation, add or resume a service pointing to `http://127.0.0.1:5000/api/demo/flaky` (use the server's configured port).
4. Confirm that the service is healthy, then click **Toggle Demo Outage**.
5. Wait for three failed scheduled checks and inspect the automatic incident and its assignee.
6. Toggle the endpoint back to healthy and verify that the next successful check resolves the automatic incident.

For a hosted demo, the backend must explicitly enable demo mode and the frontend must be built with `VITE_ENABLE_DEMO_MODE=true`. Monitor the deployed backend's public demo endpoint rather than a localhost URL. The full hosted outage/recovery workflow is pending final verification.

## Screenshots

## Screenshots

### Dashboard
![Dashboard](docs/screenshots/dashboard.png)
![Dashboard Analytics](docs/screenshots/dashboard2.png)

### Services
![Services](docs/screenshots/services.png)

### Incidents
![Incidents](docs/screenshots/incidents.png)

### Automated Tests
![Tests](docs/screenshots/tests.png)

## Testing and bug fixes

From the server directory:

```bash
npm test
npm audit --omit=dev
```

From the client directory:

```bash
npm run build
```

All 49 backend tests across 8 test suites passed.
The frontend production build also completed successfully.

During final testing, I corrected a Joi validation error, a timing-dependent overlap test, inconsistent chart aggregation, a service form that reset during refresh, and an unstable refresh callback that caused repeated API requests. Individual check logs are now kept separate from aggregated chart data.

The production dependency audit reported zero vulnerabilities.
A MongoDB driver and Jest compatibility issue was resolved,
and all 49 backend tests passed after the dependency upgrades.

## My Code0 development experience

I used the Frigga Code0 VS Code extension for focused repository-aware tasks. I reviewed the generated code, checked responses and ran tests rather than accepting every suggestion automatically. Antigravity/Gemini and ChatGPT were also used for scaffolding, debugging, frontend implementation and deployment assistance.

| Code0 task | How it helped | What I verified and the outcome |
| --- | --- | --- |
| Authentication review | Identified possible JWT configuration and error-message improvements. | Reviewed the suggestions and ran the authentication workflow and integration tests. |
| Service request validation | Added Joi schemas and connected validation middleware to service routes. | Found an incorrect duplicate use of Joi's validation result that caused HTTP 500. Removed the redundant validation and tested invalid inputs. |
| Automatic incident lifecycle | Assisted with automatic incident creation and recovery logic in the monitoring cycle. | Reviewed the integration with service failure counters; regression tests covered auto-creation, owner assignment and recovery. |
| Security testing | Helped create focused security regression tests. | Ran the security suite and reviewed the results; the standalone suite initially passed all 14 tests. |

The main lesson was that AI-generated code is a starting point, not proof of correctness. Reviewing changes and testing real application behaviour was especially important when different tools modified the same files.

## Known limitations

- The application is a single-organization demo: registered users share the same monitored workspace. It is not a multi-tenant production platform.
- The free hosting backend may sleep during inactivity, so continuous 24/7 monitoring and instant responses are not guaranteed.
- Scheduling uses a single Node.js process; the overlap guard does not coordinate multiple server replicas.
- Historical demo data is synthetic; live checks are generated by the running scheduler.
- Demo downtime state is stored in memory and resets when the server restarts.
- Email and external notification integrations are not implemented.

## Author

Tanishka Muttha — Final-year Information Technology student

