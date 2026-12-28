# Diccionario de datos
# {{product.name}}

[[TOC]]

[[TABLAS]]

## 1. Introducción y alcance

<!-- guía: Diga para qué sirve el documento y a quién va dirigido (quien mantenga o integre el sistema). Las cantidades salen del bloque de resumen; no las escriba a mano. -->

Este diccionario describe la base de datos de **{{product.name}}** v{{product.version}} en el commit {{source.commitShort}}: qué tablas existen, qué guarda cada columna, cómo se relacionan y qué reglas impone la propia base.

[[ESQUEMA resumen]]

## 2. De dónde sale

<!-- guía: Explique el método. La estructura (tablas, columnas, tipos, claves, índices, disparadores y funciones) se extrae con "handover extract schema" aplicando las migraciones del proyecto en una base temporal y leyendo su catálogo; el significado de cada dato se escribe en docs/handover/notes/schema.yaml. Indique el motor y su versión, y el comando de migraciones usado. -->

La estructura se obtuvo aplicando las migraciones del repositorio en una base de datos temporal y leyendo su catálogo, con `handover extract schema`. El significado de cada tabla y columna proviene de los comentarios de la base y de las notas del equipo de desarrollo. Cuando el significado de una columna no consta en ninguna de esas fuentes, el diccionario lo dice («Sin descripción») en lugar de suponerlo.

<Indique el motor de base de datos y su versión, y el comando de migraciones del proyecto.>

## 3. Áreas funcionales

<!-- guía: Agrupe las tablas por área funcional (por ejemplo, personal y acceso, clientes, operaciones, documentos, auditoría) y describa cada área en uno o dos párrafos. Los grupos se definen en docs/handover/notes/schema.yaml (groups) y determinan el orden de las tablas del capítulo 4. -->

<Describa cada área funcional y las tablas que la componen.>

## 4. Tablas

<!-- guía: Las tablas se generan desde data/schema.json, en el orden de los grupos de docs/handover/notes/schema.yaml. Para presentar una tabla aislada con su propia explicación use [[ESQUEMA tabla=<nombre>]] en lugar del bloque completo. -->

[[ESQUEMA tablas]]

## 5. Relaciones entre tablas

<!-- guía: El diagrama entidad-relación (solo claves primarias y foráneas, para que sea legible) y la tabla de claves foráneas se generan solos. Si hay más de 25 tablas se genera un diagrama por grupo de docs/handover/notes/schema.yaml (si no hay grupos se arman solos por claves foráneas; defina grupos para una agrupación con sentido). El diagrama se dibuja con "handover diagrams" (o al compilar); confirme en git los PNG generados. -->

[[ESQUEMA diagrama]]

[[ESQUEMA relaciones]]

## 6. Funciones y reglas de la base

<!-- guía: Describa en docs/handover/notes/schema.yaml (functions) qué hace cada función y qué disparadores la usan. Explique aquí las reglas que la base impone por sí misma: tablas de solo inserción, datos congelados, validaciones y restricciones relevantes para quien mantenga el sistema. -->

[[ESQUEMA funciones]]

<Describa las reglas que la base de datos impone mediante disparadores y restricciones.>

## 7. Datos semiestructurados y convenciones

<!-- guía: Si hay columnas JSON/JSONB, documente la forma de su contenido a partir de los esquemas de validación del código. Documente también las convenciones (nombres, borrado lógico, fechas con zona horaria, identificadores). Si no aplica, elimine este capítulo. -->

<Documente la estructura de las columnas JSON y las convenciones del esquema.>
