---
name: diccionario-datos
description: Prepara el diccionario de datos de una base relacional (tablas, columnas con tipo, nulabilidad y valor por defecto, claves, relaciones, disparadores y funciones), extraído aplicando las migraciones del commit entregado y explicado con notas del equipo. Úsalo cuando pidan un diccionario de datos, la documentación del esquema o del modelo de datos, o la descripción de la base de datos para el cliente.
---

# Data dictionary

Whoever maintains the system needs to know what each table stores, what each column means, and which rules the database enforces on its own. The machine extracts the structure; you explain its meaning. Never write a type, a column or a count by hand: they come from the database.

It is part of the delivery package (skill `entrega`). Engines: PostgreSQL, SQLite (database file, SQL files or Android Room) and MySQL.

## 1. Extract

1. In `handover.yaml`, set the `schema` section:
   - `migrate`: the project's own migration command (`pnpm db:migrate`, `npx prisma migrate deploy`, …). It runs from the repository root with `DATABASE_URL` and `PG*` pointing to the database. If the project reads other variables, map them in `schema.env` with `{host}` `{port}` `{user}` `{password}` `{database}` `{url}`.
   - `engine`: where the migrations run. `pglite` (default; Postgres embedded in Node, no Docker or install needed, PostgreSQL 17+ semantics and common contrib extensions such as pgcrypto, uuid-ossp, citext, pg_trgm), `docker` (a disposable container; use it for unsupported extensions like PostGIS or to match the exact production version) or `url` (an existing database, see `urlEnv` below). Existing manifests with `engine: postgres` keep working: pglite, or url when `urlEnv` is set.
   - `image`: only for `engine: docker`: the PostgreSQL version used in production (default `postgres:16-alpine`). Use the same major version: defaults and generated SQL change between versions.
   - `excludeTables`: the migration tool's own tables (for example `_prisma_migrations`, `__drizzle_migrations`), if you do not want them in the document.
   - **SQLite** (`engine: sqlite`, no Docker, read-only): `database: <file>` reads an existing database file; `sql: [<files or globs>]` applies SQL files in order to an in-memory database; `room: <module dir>` reads an Android Room module (see below). Paths are relative to the repository.
   - **MySQL** (`engine: mysql`): `urlEnv` with the name of an environment variable holding the URL of an existing database you may read, or no `urlEnv` and a disposable `mysql:8` container (override with `image`) where `migrate` runs; the container needs Docker. `schemas` lists the databases to read (default: the connected one).
   - **Android Room** (`engine: sqlite`, `room: app`): the preferred input is the exported schema JSON (`<module>/schemas/<Database>/<version>.json`, the highest version is used). If the project does not export it, suggest to the user enabling `exportSchema = true` and the `room.schemaLocation` option as an option; **never edit their build files without approval**. Without the JSON the fallback reads the generated `*_Impl` classes, which requires a prior build of the module (`handover init` hints at Room when it detects `androidx.room`).
2. Check out the delivered commit with the dependencies installed, so the migration command works.
3. `handover extract schema`. It starts a disposable database on a random local port (embedded PGlite by default, a Docker container with `engine: docker`), applies the migrations through the project's own command, reads the catalog and removes the database. Docker is required only for `engine: docker`. If the migration fails under pglite, retry with `schema.engine: docker`. If the project cannot migrate against an empty database, use `schema.urlEnv` with the name of an environment variable holding the URL of a database **you are allowed to read**, already migrated to the delivered commit. Never write the URL or its password in a file.

If the migration fails, the error is the project's, not the kit's: report it to the user with the output. Do not edit the migrations to make it pass.

## 2. Explain

In `docs/handover/notes/schema.yaml` (next to `data/schema.json`; not inside `documents/<type>/`):

- `groups`: the functional areas (people and access, clients, operations, documents, audit…), each with its tables in reading order. They set the order of the tables in the document.
- `tables.<table>.description` and `tables.<table>.columns.<column>`: what it stores, in business terms. Take the meaning from the code that writes and reads it (validation schemas, services, the UI labels), not from the column name. State units, formats, allowed values and what a null means.
- `functions.<function>`: what it does and which triggers use it.
- `undocumented`: `table.column` entries that are deliberately left without a description. Use it sparingly; "Sin descripción" in the delivered document must be a conscious decision.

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

With more than 25 tables and no `groups`, the ER diagram is auto-grouped by foreign keys (tables without relations are listed under the figure) and `handover check` warns with `er-auto-grouped`: define `groups` for a grouping that makes business sense.

Comments in the database (`COMMENT ON`) are used when there is no note; the note wins when both exist. **SQLite (and Room) has no column or table comments**, so every description comes from the code: entities, DAOs, repositories and the UI that shows the data. For Room, read the `@Entity`/`@ColumnInfo` classes and the DAO queries to state meaning, units and what a null means.

## 3. Write and check

1. `handover new diccionario-datos`. The tables come from the blocks:
   - `[[ESQUEMA resumen]]`;
   - `[[ESQUEMA tablas]]`: every table in the order of the groups; or `[[ESQUEMA tabla=<nombre>]]` for one table with its own explanation;
   - `[[ESQUEMA relaciones]]`: the foreign keys;
   - `[[ESQUEMA funciones]]`.
   Hand-written tables need a caption line `Tabla: <título>` right before them, or lint fails with `table-missing-caption`. Your prose covers the method, each functional area, the rules the database enforces (insert-only tables, frozen data, validations), the content of JSON columns taken from the code's validation schemas, and the conventions.
2. `handover check`:
   - the extraction comes from the delivered commit without uncommitted changes;
   - each table with undescribed columns is reported, with their names;
   - a note about a table or column that no longer exists is an error: the note is stale, fix or remove it.
3. For PostgreSQL, the schema extracted with PGlite reflects the migrations, not the version of the production server: write the production PostgreSQL version as `[por confirmar]` unless the user gives it.
4. After regrouping tables in `groups`, run `handover diagrams --prune` to remove the orphaned generated ER diagrams.
5. Look at the PDF. Long types and defaults must not break the tables.

## Never

- Copy the structure from the migrations, an ORM model or an earlier document: it drifts. Extract it.
- Invent the meaning of a column you could not trace in the code; leave it undescribed and tell the user.
- Run the migrations against a database that is not disposable, or print connection strings.
