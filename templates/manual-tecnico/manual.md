# Manual técnico
# {{product.name}}

[[TOC]]

[[TABLAS]]

## 1. Introducción

### 1.1 Objeto y destinatarios

<!-- guía: Diga a quién va dirigido (el equipo que mantendrá o ampliará el sistema) y qué conocimientos supone. Este manual explica cómo está construido el sistema y cómo cambiarlo sin romperlo; la instalación está en el manual de despliegue y el significado de los datos en el diccionario de datos. -->

Este manual describe cómo está construido **{{product.name}}** v{{product.version}} (rama {{source.branch}}, commit {{source.commitShort}}) y cómo mantenerlo y ampliarlo. Está dirigido al equipo técnico de **{{client.organization}}** o a quien este designe.

### 1.2 Documentos relacionados

[[DOCUMENTOS]]

### 1.3 Qué hace el sistema

<Describa en un párrafo qué hace el sistema y quién lo usa, sin repetir el manual de usuario.>

## 2. Tecnologías y versiones

<!-- guía: Liste lenguajes, entornos de ejecución, marcos y servicios con la versión exacta que usa el commit entregado (package.json, Dockerfile, docker-compose). La tabla de dependencias directas sale del inventario extraído; si no extrajo dependencias, elimine el bloque y escriba la tabla a partir de los archivos del repositorio. -->

[[DEPENDENCIAS directas]]

<Complete con el entorno de ejecución, la base de datos, la cola, el almacenamiento y demás servicios, con su versión.>

## 3. Arquitectura general

<!-- guía: Componentes (aplicaciones, servicios, base de datos, almacenamiento) y cómo se comunican; los principios de diseño que el código respeta (por ejemplo, arquitectura hexagonal, validación en el borde, contratos compartidos) y la estructura del repositorio. Tómelo del código, no de documentos de diseño anteriores. Un diagrama ayuda: agréguelo como figura. -->

### 3.1 Componentes

<Describa los componentes y su comunicación.>

### 3.2 Estructura del repositorio

<Explique las carpetas principales y qué contiene cada una.>

## 4. Arquitectura del servidor

<!-- guía: Cómo arranca la aplicación y qué configura de forma global, cómo se organizan los módulos y sus capas, cómo se registra un caso de uso nuevo y cómo se accede a los datos. Cite archivos y símbolos reales del repositorio con su ruta. -->

<Describa el arranque, los módulos, las capas y el acceso a datos.>

## 5. Autenticación y autorización

<!-- guía: Cómo se obtiene y valida la sesión, cuánto dura, qué roles existen, dónde se aplican las reglas de acceso y qué protecciones hay (bloqueo por intentos, límites). La columna «Acceso» del catálogo de endpoints sale del OpenAPI o de notes/api.yaml; aquí explique la lógica y los roles. -->

<Describa la sesión, los roles y dónde se verifican los permisos.>

## 6. Flujos principales

<!-- guía: Los recorridos técnicos que más cuesta entender leyendo el código: sincronización, máquinas de estados, generación de archivos, colas y tareas programadas. Para cada uno, qué componentes intervienen, en qué orden y qué garantiza. -->

<Describa cada flujo principal.>

## 7. Catálogo de endpoints

<!-- guía: Las tablas salen de data/api.json, extraído del OpenAPI con "handover extract api"; no las escriba a mano. Indique dónde se consulta la referencia interactiva completa (por ejemplo /docs) y el prefijo común de las rutas si se omitió con api.basePath. Las descripciones y los roles que el OpenAPI no declara se completan en notes/api.yaml. -->

Las tablas siguientes resumen las operaciones de la API extraídas de su especificación OpenAPI. La referencia completa, con los esquemas de petición y respuesta, está en la documentación interactiva del servidor.

[[ENDPOINTS resumen]]

[[ENDPOINTS]]

## 8. Pruebas

<!-- guía: Tipos de prueba, cómo se ejecutan localmente y en la integración continua, y qué cubre cada suite. Los conteos salen de results/ (`handover test`). -->

[[PRUEBAS]]

<Explique cómo ejecutar cada suite y qué cubre.>

## 9. Convenciones y cómo agregar una funcionalidad

<!-- guía: Nombres, formato, ramas, commits, migraciones; y los pasos concretos para agregar una funcionalidad de punta a punta (contrato, migración, caso de uso, endpoint, interfaz, pruebas), con un ejemplo real del repositorio. -->

<Describa las convenciones y el procedimiento para agregar una funcionalidad.>

## 10. Variables de entorno de desarrollo

<!-- guía: Las variables necesarias para trabajar en local, con su propósito y un valor de ejemplo no secreto. Las de producción están en el manual de despliegue. Nunca escriba secretos reales. -->

<Liste las variables de entorno de desarrollo.>

## 11. Deuda técnica y limitaciones conocidas

<!-- guía: Los hallazgos abiertos salen de findings.yaml. Agregue debajo solo limitaciones de diseño que no sean hallazgos, comprobadas en el código del commit entregado. No liste como deuda algo que ya se corrigió. -->

[[HALLAZGOS estado=abierto]]

<Agregue las limitaciones de diseño conocidas que no sean hallazgos.>
