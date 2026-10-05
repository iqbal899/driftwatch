# DriftWatch

DriftWatch is an API Reliability & Testing Platform for automated API testing, contract validation, scheduled testing, and reliability monitoring.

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

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Tailwind CSS |
| Backend | Node.js, Express, TypeScript |
| ORM | Drizzle ORM |
| Database | PostgreSQL |
| Local Database | Docker |
| Scheduling | node-cron |
| Package Manager | pnpm |

## Project Structure

```text
driftwatch/
├── backend/
│   ├── src/
│   └── package.json
├── frontend/
├── docker/
├── docker-compose.yml
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

## Prerequisites

Make sure the following are installed:

- Node.js
- pnpm
- Docker
- Git

## Getting Started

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

DriftWatch uses the following local database configuration:

```text
Database: driftwatch
User: driftwatch
Password: driftwatch_dev
Host: localhost
Port: 5434
```

Docker maps:

```text
localhost:5434 → PostgreSQL:5432
```

Each developer runs their own local PostgreSQL database.

### 4. Configure environment variables

Create:

```text
backend/.env
```

Add:

```env
DATABASE_URL=postgresql://driftwatch:driftwatch_dev@localhost:5434/driftwatch
```

> Do not commit `.env` to Git.

### 5. Run database migrations

Run from the `backend/` directory:

```bash
pnpm db:migrate
```

This creates the database tables from the committed Drizzle migrations.

### 6. Start the backend

Run from the `backend/` directory:

```bash
pnpm dev
```

## Database

DriftWatch uses **Drizzle ORM** for PostgreSQL schema management and migrations.

### Database Tables

The MVP database contains five core tables:

```text
users
projects
project_members
endpoints
test_runs
```

### Database Workflow

When the database schema is changed:

1. Modify the Drizzle schema.
2. Generate a migration.
3. Commit the migration to Git.
4. Push it to GitHub.
5. Other developers pull the changes.
6. Other developers apply the migration locally.

Generate a migration from the `backend/` directory:

```bash
pnpm db:generate
```

Apply migrations from the `backend/` directory:

```bash
pnpm db:migrate
```

### Inspect the Database

To connect to PostgreSQL, run from the project root:

```bash
docker exec -it driftwatch-postgres psql -U driftwatch -d driftwatch
```

Inside `psql`:

```sql
\dt
```

Inspect a table:

```sql
\d users
```

Exit:

```sql
\q
```

## Team Development Workflow

Each developer has their own local database. Database structure is synchronized through Drizzle migrations.

### First-time setup

Run from the project root:

```bash
git clone <REPOSITORY_URL>
cd driftwatch
pnpm install
docker compose up -d
```

Create `backend/.env`, then run from the `backend/` directory:

```bash
pnpm db:migrate
pnpm dev
```

### When another developer changes the database

After pulling the changes, run from the project root:

```bash
git pull
```

Then from the `backend/` directory:

```bash
pnpm db:migrate
```

Do not manually create or modify database tables. Database structure should be managed through Drizzle schemas and migrations.

## Development Commands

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

### Generate Database Migration

Run from the `backend/` directory:

```bash
pnpm db:generate
```

### Apply Database Migration

Run from the `backend/` directory:

```bash
pnpm db:migrate
```

## Team

- Jinnatul Iqbal
- Priyam Nath
- Ansuma Boro
- Shristi Saha
