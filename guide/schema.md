---
description: Data dictionary extraction config (schema section, engines pglite/docker/url/sqlite/mysql/Room), notes/schema.yaml example and column comments
---

# Schema extraction and notes

## Configuration

1. In `handover.yaml`, set the `schema` section:
   - `migrate`: the project's own migration command (`pnpm db:migrate`, `npx prisma migrate deploy`, …). It runs from the repository root with `DATABASE_URL` and `PG*` pointing to the database. If the project reads other variables, map them in `schema.env` with `{host}` `{port}` `{user}` `{password}` `{database}` `{url}`.
   - `engine`: where the migrations run. `pglite` (default; Postgres embedded in Node, no Docker or install needed, PostgreSQL 17+ semantics and common contrib extensions such as pgcrypto, uuid-ossp, citext, pg_trgm), `docker` (a disposable container; use it for unsupported extensions like PostGIS or to match the exact production version) or `url` (an existing database, see `urlEnv` below). Existing manifests with `engine: postgres` keep working: pglite, or url when `urlEnv` is set.
   - `image`: only for `engine: docker`: the PostgreSQL version used in production (default `postgres:16-alpine`). Use the same major version: defaults and generated SQL change between versions.
   - `excludeTables`: the migration tool's own tables (for example `_prisma_migrations`, `__drizzle_migrations`), if you do not want them in the document.
   - **SQLite** (`engine: sqlite`, no Docker, read-only): `database: <file>` reads an existing database file; `sql: [<files or globs>]` applies SQL files in order to an in-memory database; `room: <module dir>` reads an Android Room module (see below). Paths are relative to the repository.
   - **MySQL** (`engine: mysql`): `urlEnv` with the name of an environment variable holding the URL of an existing database you may read, or no `urlEnv` and a disposable `mysql:8` container (override with `image`) where `migrate` runs; the container needs Docker. `schemas` lists the databases to read (default: the connected one).
   - **Android Room** (`engine: sqlite`, `room: app`): the preferred input is the exported schema JSON (`<module>/schemas/<Database>/<version>.json`, the highest version is used). If the project does not export it, suggest to the user enabling `exportSchema = true` and the `room.schemaLocation` option as an option; **never edit their build files without approval**. Without the JSON the fallback reads the generated `*_Impl` classes, which requires a prior build of the module (`handover init` hints at Room when it detects `androidx.room`).

## Notes example

Complete example:

```yaml
# docs/handover/notes/schema.yaml
groups:
  - title: Personas y acceso
    description: Usuarios, roles y sesiones.   # opcional
    tables: [usuarios, roles, usuarios_roles, sesiones]
  - title: Documentos
    tables: [documentos, documentos_transiciones, adjuntos]
tables:
  usuarios:
    description: Personas que ingresan al sistema.
    columns:
      estado: "activo, suspendido o baja; un usuario de baja no puede iniciar sesión."
      ultimo_acceso: "Fecha y hora UTC del último inicio de sesión; null si nunca ingresó."
functions:
  fn_auditar: "Registra en auditoria cada cambio; la usan los disparadores de documentos."
undocumented:
  - usuarios.legacy_flag
```

## Comments and SQLite

Comments in the database (`COMMENT ON`) are used when there is no note; the note wins when both exist. **SQLite (and Room) has no column or table comments**, so every description comes from the code: entities, DAOs, repositories and the UI that shows the data. For Room, read the `@Entity`/`@ColumnInfo` classes and the DAO queries to state meaning, units and what a null means.
