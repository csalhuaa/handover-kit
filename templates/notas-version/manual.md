# Notas de versión
# {{product.name}}

[[TOC]]

## 1. Identificación de la versión

<!-- guía: Construya estas notas a partir de `git log <prev>..{{source.commit}}` y los PR fusionados en la rama {{source.branch}}. Si es la primera entrega y no existe una etiqueta anterior, indíquelo explícitamente y resuma los hitos hasta {{source.commit}}. Evidencia necesaria: historial Git, PR fusionados, versiones de paquetes/manifiestos y handover.yaml. -->

Este documento describe los cambios incluidos en la versión **{{product.version}}** de **{{product.name}}**, entregada a **{{client.organization}}** el {{dates.delivery}}, así como los hallazgos corregidos, los problemas conocidos y las consideraciones para actualizar desde la versión anterior.

Tabla: Datos de la versión entregada
| Dato | Detalle |
|---|---|
| Producto | {{product.name}} |
| Versión | {{product.version}} |
| Fecha | {{dates.delivery}} |
| Rama y commit | Rama {{source.branch}}, commit {{source.commit}} |
| Referencia de comparación | <Etiqueta o commit anterior utilizado en `git log`, o «Entrega inicial»> |
| Esquema de versionado | <Versionado Semántico (MAYOR.MENOR.PARCHE) o convenio acordado para el proyecto> |

### 1.1 Componentes y versiones

<!-- guía: Liste cada componente desplegable del sistema y su versión real en el repositorio (package.json, app.json, pyproject.toml, migraciones, imágenes base). Aclare si algún componente mantiene un número interno distinto de la versión global del producto. -->

Tabla: Componentes incluidos en la versión
| Componente | Tecnología | Versión o referencia | Notas |
|---|---|---|---|
| <Ej.: API / backend> | <Tecnología y versión> | <Versión del paquete o etiqueta> | <Migración o nota relevante> |
| <Ej.: Aplicación web> | <Tecnología y versión> | <Versión del paquete o etiqueta> | <Compatibilidad de navegadores> |
| <Ej.: Base de datos / cola / almacenamiento> | <Motor y versión> | <Versión de esquema o imagen> | <Cantidad o última migración> |

## 2. Resumen ejecutivo

<!-- guía: Redacte un párrafo breve dirigido al cliente y al equipo operativo con el objetivo principal de la versión, el impacto visible para los usuarios y si existen cambios incompatibles o acciones previas obligatorias. -->

<Resuma en tres o cuatro líneas qué aporta la versión {{product.version}} de {{product.name}}, si corresponde a una entrega inicial o actualización y si incluye cambios incompatibles con la versión anterior.>

- **Alcance principal:** <Principales módulos o mejoras incluidas en esta versión.>
- **Cambios incompatibles:** <Indicar «Ninguno» o enumerar los cambios que requieren ajuste de configuración, datos o clientes.>
- **Acción requerida al actualizar:** <Indicar «Ninguna» o remitir a los pasos de la sección 5.>

## 3. Cambios de esta versión

<!-- guía: La lista literal de commits de la versión está en la sección 3.6 ([[CAMBIOS]]); úsela como materia prima y no la copie. Organice los cambios siguiendo Keep a Changelog en cinco categorías en español: Agregado, Cambiado, Corregido, Eliminado y Seguridad. Obtenga cada elemento desde `git log <prev>..{{source.commit}}` y los PR fusionados; incluya la referencia exacta (PR #N o commit corto). Redacte cada entrada desde la perspectiva del usuario u operador. Si una categoría no aplica, escriba «Sin cambios en esta versión». -->

### 3.1 Agregado

- <Descripción breve de la nueva función o capacidad disponible (PR #<N>, commit <hash corto>).>

### 3.2 Cambiado

- <Descripción breve de la modificación en un comportamiento, pantalla o contrato existente (PR #<N>, commit <hash corto>).>

### 3.3 Corregido

- <Descripción breve del defecto corregido y su impacto para el usuario (PR #<N>, commit <hash corto>).>

### 3.4 Eliminado

- <Función, parámetro, endpoint o compatibilidad retirada; si no aplica, escriba «Sin cambios en esta versión» (PR #<N>, commit <hash corto>).>

### 3.5 Seguridad

- <Mejora de autenticación, autorización, rotación de secretos o actualización de dependencias por vulnerabilidades; si no aplica, escriba «Sin cambios en esta versión» (PR #<N>, commit <hash corto>).>

### 3.6 Lista de commits de la versión (referencia)

<!-- guía: [[CAMBIOS]] es la lista LITERAL de commits entre `delivery.previousCommit` (o la última etiqueta) y {{source.commit}}, agrupada por tipo de Conventional Commits; los mensajes que no siguen el convenio van en «otros» sin modificar. NO es el resumen para el cliente: las secciones 3.1 a 3.5 las redacta usted a partir de esta lista, leyendo el código de los cambios relevantes. Filtre con `[[CAMBIOS tipos=feat,fix]]` o elimine esta lista si el cliente no necesita el detalle. Si el bloque está vacío, falta `delivery.previousCommit` en handover.yaml y no hay etiqueta anterior. En una primera entrega escriba `previousCommit: root` en handover.yaml: la lista abarca todo el historial hasta {{source.commit}} (sin incertidumbre por falta de base). Si la lista pasa de 60 filas se corta y termina con «y N cambios más; lista completa: git log <rango>»; ajuste con `[[CAMBIOS max=<n>]]`. En una primera entrega resuma por hitos en las secciones 3.1 a 3.5 y trate este bloque como opcional (elimínelo o limítelo con `max=`). -->

[[CAMBIOS]]

## 4. Hallazgos corregidos y problemas conocidos

<!-- guía: La fuente única de hallazgos es findings.yaml; no duplique ni reescriba manualmente filas ni invente identificadores. Los bloques [[HALLAZGOS estado=corregido]] y [[HALLAZGOS estado=abierto]] se generan automáticamente. Use la lista final solo para limitaciones de plataforma o entorno no registradas en findings.yaml. -->

Estado consolidado en `findings.yaml`: **{{findings.total}}** hallazgo(s) registrados, **{{findings.fixed}}** corregido(s) y **{{findings.open}}** abierto(s).

### 4.1 Hallazgos corregidos

[[HALLAZGOS estado=corregido]]

### 4.2 Problemas conocidos

[[HALLAZGOS estado=abierto]]

Limitaciones operativas o de entorno adicionales (no registradas como hallazgos en `findings.yaml`):

- <Ejemplo: plataformas no soportadas, entorno provisional o validaciones pendientes; si no hay limitaciones adicionales, elimine esta lista.>

## 5. Notas de actualización y compatibilidad

<!-- guía: Documente los cambios de base de datos, variables de entorno, contratos de API y clientes que deben actualizarse en orden. Evidencia necesaria: diff de archivos de ejemplo de entorno, migraciones agregadas desde el commit anterior y verificación ejecutada en el entorno de pruebas. -->

### 5.1 Requisitos previos y compatibilidad

Tabla: Impacto de compatibilidad al actualizar
| Aspecto | ¿Requiere acción? | Detalle |
|---|---|---|
| Base de datos y migraciones | <Sí / No> | <Migraciones nuevas desde la versión anterior y si son reversibles> |
| Variables de entorno y secretos | <Sí / No> | <Variables agregadas, renombradas o eliminadas (nunca incluya valores secretos)> |
| API y contratos compartidos | <Sí / No> | <Cambios incompatibles o retrocompatibilidad mantenida> |
| Clientes web / aplicación móvil | <Sí / No> | <Versión mínima requerida o si conviene sincronizar envíos pendientes antes de actualizar> |

### 5.2 Pasos de actualización

Si esta entrega es una instalación nueva, omita estos pasos y consulte el manual de despliegue disponible en el paquete (sección 6.1). Para actualizar desde la versión anterior, ejecute en este orden:

1. <Tome una copia de seguridad verificada de la base de datos y de los archivos persistentes antes de iniciar.>
2. <Actualice la configuración y las variables de entorno requeridas, si aplica.>
3. <Despliegue los servicios de backend y aplique las migraciones de base de datos pendientes.>
4. <Publique la nueva versión de la interfaz web y/o distribuya la nueva compilación móvil una vez operativo el backend.>
5. <Ejecute una verificación rápida de inicio de sesión, consultas principales y generación de documentos o tareas en cola.>

> **Atención:** No actualice los clientes web o móviles antes de que el backend y sus migraciones estén operativos, ni ejecute migraciones sin respaldo previo cuando existan datos reales.

## 6. Referencias y contactos

<!-- guía: Los documentos del paquete y los contactos de soporte se generan automáticamente desde handover.yaml. No fije códigos de documentos opcionales que puedan no existir en el paquete. -->

### 6.1 Documentos del paquete

[[DOCUMENTOS]]

### 6.2 Historial de versiones del producto

Tabla: Versiones anteriores del producto
| Versión | Fecha | Rango Git o etiqueta | Resumen de hitos |
|---|---|---|---|
| {{product.version}} | {{dates.delivery}} | <Etiqueta o rango hasta {{source.commit}}> | <Resumen breve de esta versión> |

### 6.3 Contactos de soporte

[[CONTACTOS]]

## Historial de versiones

<!-- guía: Registre cada revisión del documento. La versión vigente debe coincidir con handover.yaml. -->

Tabla: Historial de versiones del documento
| Versión | Fecha | Autor | Descripción de cambios |
|---|---|---|---|
| {{doc.version}} | {{dates.delivery}} | {{provider.name}} | Versión inicial de las notas de versión para {{product.name}} v{{product.version}} |
