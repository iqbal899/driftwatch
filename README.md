# DriftWatch

**DriftWatch** is an API Reliability & Testing Platform for automated API testing, contract validation, scheduled testing, and reliability monitoring.

## Features

- Project and API endpoint management
- HTTP request execution
- Status code, latency, and field assertions
- API contract validation
- Contract/schema drift detection
- Scheduled API testing
- Test run history
- API health monitoring
- Team-based project access

## Tech Stack

- **Frontend:** React, TypeScript, Tailwind CSS
- **Backend:** Node.js, Express, TypeScript
- **ORM:** Drizzle ORM
- **Database:** PostgreSQL
- **Local Database:** Docker
- **Scheduling:** node-cron
- **Package Manager:** pnpm

## Project Structure

```text
driftwatch/
├── backend/
├── frontend/
├── docker/
├── docker-compose.yml
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

## Prerequisites

Make sure you have installed:

- Node.js
- pnpm
- Docker
- Git

## Setup

### 1. Clone the repository

Run from your desired directory:

```bash
git clone <REPOSITORY_URL>
cd driftwatch
```

### 2. Install dependencies

Run from the project root:

```bash
pnpm install
```

### 3. Start PostgreSQL

Run from the project root:

```bash
docker compose up -d
```

DriftWatch uses:

```text
Database: driftwatch
User: driftwatch
Password: driftwatch_dev
Host: localhost
Port: 5434
```

Docker maps the host port to PostgreSQL as:

```text
localhost:5434 → PostgreSQL:5432
```

### 4. Verify PostgreSQL Connection

Check that the PostgreSQL container is running:

```bash
docker ps
```

Connect to the DriftWatch database:

```bash
docker exec -it driftwatch-postgres psql -U driftwatch -d driftwatch
```

A successful connection should show:

```text
psql (17.x)
Type "help" for help.

driftwatch=#
```

Check the existing tables:

```sql
\dt
```

Inspect the `users` table:

```sql
\d users
```

Exit `psql`:

```sql
\q
```

### 5. Configure Environment Variables

Create `backend/.env`:

```env
DATABASE_URL=postgresql://driftwatch:driftwatch_dev@localhost:5434/driftwatch
```

### 6. Run Database Migrations

Run from the `backend/` directory:

```bash
pnpm db:migrate
```

### 7. Start the Backend

Run from the `backend/` directory:

```bash
pnpm dev
```

## Database

DriftWatch uses **Drizzle ORM** for database schema management and migrations.

Generate a migration after changing the schema:

```bash
pnpm db:generate
```

Apply migrations:

```bash
pnpm db:migrate
```

The MVP database consists of:

```text
users
projects
project_members
endpoints
test_runs
```

## Development

### Start PostgreSQL

Run from the project root:

```bash
docker compose up -d
```

### Start Backend

Run from the `backend/` directory:

```bash
pnpm dev
```

### Check TypeScript

Run from the `backend/` directory:

```bash
pnpm exec tsc --noEmit
```

## Team

- Jinnatul Iqbal
- Priyam Nath
- Ansuma Boro
- Shristi Saha