---
name: diccionario-datos
description: Prepara el diccionario de datos de una base relacional (tablas, columnas con tipo, nulabilidad y valor por defecto, claves, relaciones, disparadores y funciones), extraído aplicando las migraciones del commit entregado y explicado con notas del equipo. Úsalo cuando pidan un diccionario de datos, la documentación del esquema o del modelo de datos, o la descripción de la base de datos para el cliente.
---

# Data dictionary

Whoever maintains the system needs to know what each table stores, what each column means, and which rules the database enforces on its own. The machine extracts the structure; you explain its meaning. Never write a type, a column or a count by hand: they come from the database.

It is part of the delivery package (skill `entrega`). Engines: PostgreSQL, SQLite (database file, SQL files or Android Room) and MySQL.

## 1. Extract

1. In `handover.yaml`, set the `schema` section: `migrate` (the project's own migration command, run from the repository root with `DATABASE_URL` and `PG*`) and `engine` (`pglite` default, `docker`, `url`, `sqlite`, `mysql`, Room). Every option, with engines, `image`, `excludeTables`, `schema.env` and Android Room: `handover guide schema`.
2. Check out the delivered commit with the dependencies installed, so the migration command works.
3. `handover extract schema`. It starts a disposable database on a random local port (embedded PGlite by default, a Docker container with `engine: docker`), applies the migrations through the project's own command, reads the catalog and removes the database. Docker is required only for `engine: docker`. If the migration fails under pglite, retry with `schema.engine: docker`. If the project cannot migrate against an empty database, use `schema.urlEnv` with the name of an environment variable holding the URL of a database **you are allowed to read**, already migrated to the delivered commit. Never write the URL or its password in a file.

If the migration fails, the error is the project's, not the kit's: report it to the user with the output. Do not edit the migrations to make it pass.

## 2. Explain

In `docs/handover/notes/schema.yaml` (next to `data/schema.json`; not inside `documents/<type>/`):

- `groups`: the functional areas (people and access, clients, operations, documents, audit…), each with its tables in reading order. They set the order of the tables in the document.
- `tables.<table>.description` and `tables.<table>.columns.<column>`: what it stores, in business terms. Take the meaning from the code that writes and reads it (validation schemas, services, the UI labels), not from the column name. State units, formats, allowed values and what a null means.
- `functions.<function>`: what it does and which triggers use it.
- `undocumented`: `table.column` entries that are deliberately left without a description. Use it sparingly; "Sin descripción" in the delivered document must be a conscious decision.

With more than 25 tables and no `groups`, the ER diagram is auto-grouped by foreign keys (tables without relations are listed under the figure) and `handover check` warns with `er-auto-grouped`: define `groups` for a grouping that makes business sense.

Comments in the database (`COMMENT ON`) are used when there is no note; the note wins when both exist. SQLite and Room have no comments: every description comes from the code (`handover guide schema`).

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
3. For PostgreSQL, the schema extracted with PGlite reflects the migrations, not the version of the production server: write the production PostgreSQL version as `[por confirmar: ¿Qué versión de PostgreSQL usa el servidor de producción?]` unless the user gives it.
4. After regrouping tables in `groups`, run `handover diagrams --prune` to remove the orphaned generated ER diagrams.
5. Look at the PDF. Long types and defaults must not break the tables.

## Never

- Copy the structure from the migrations, an ORM model or an earlier document: it drifts. Extract it.
- Invent the meaning of a column you could not trace in the code; leave it undescribed and tell the user.
- Run the migrations against a database that is not disposable, or print connection strings.
- Edit the project's build files (for example to export the Room schema) without approval.
