# Plan y casos de pruebas de aceptación
# {{product.name}}

[[TOC]]

[[TABLAS]]

## 1. Objetivo y alcance

<!-- guía: Defina el propósito del plan de aceptación, el producto y commit exactos bajo prueba y qué roles o módulos cubre y excluye. Evidencia necesaria: handover.yaml (product, source, dates, environments), alcance acordado con el cliente y procedimientos vigentes del manual de usuario. Nota: las variables docs.manual-usuario.* requieren que manual-usuario exista en documents: en handover.yaml; el resto de los documentos del paquete se listan con [[DOCUMENTOS]]. -->

### 1.1 Propósito

Este documento define el plan, los criterios de aceptación y los casos de prueba que permiten a **{{client.organization}}** validar **{{product.name}}**, versión {{product.version}} (rama {{source.branch}}, commit {{source.commit}}), con fecha de entrega {{dates.delivery}}. Los casos se derivan de los procedimientos documentados en el Manual de usuario ({{docs.manual-usuario.code}}, versión {{docs.manual-usuario.version}}). La estructura está basada en los elementos de especificación de pruebas de ISO/IEC/IEEE 29119-3 (diseño de pruebas, casos, procedimiento y registro de ejecución); no declara conformidad con la norma.

Una vez ejecutados y firmados, los resultados de las secciones 6 y 8 sirven como registro formal de aceptación del sistema.

### 1.2 Alcance

Tabla: Alcance de las pruebas de aceptación
| Incluye | No incluye |
|---|---|
| <Módulos y flujos operativos principales por rol en la interfaz web o aplicación móvil; contrastar con {{docs.manual-usuario.code}}> | <Infraestructura de producción definitiva aún no aprovisionada, pruebas de carga masiva o plataformas no comprometidas> |
| <Validación de permisos por rol y documentos generados por el sistema> | <Nuevos requisitos o mejoras fuera del alcance acordado para esta entrega> |

### 1.3 Documentos relacionados

[[DOCUMENTOS]]

## 2. Roles, participantes y entorno de prueba

<!-- guía: Indique en qué entorno aislado se ejecutan las pruebas y quién prueba cada rol. Los entornos provienen de delivery.environments en handover.yaml. No incluya contraseñas, llaves ni datos personales reales en este documento. -->

### 2.1 Entorno de prueba

[[ENTORNOS]]

Tabla: Elementos técnicos del entorno de prueba
| Elemento | Detalle |
|---|---|
| Navegador o dispositivo cliente | <Navegadores web y versiones soportadas, o versión mínima del sistema operativo móvil y requisito de cámara si aplica> |
| Cuentas de prueba | <Roles requeridos para ejecutar los casos; las credenciales se entregan por un canal seguro independiente y no figuran aquí> |
| Conjunto de datos | <Confirmar que se utilizan datos ficticios o anonimizados que no se trasladan a producción> |
| Conectividad | <Requisitos de red; indicar si algún caso se ejecuta sin conexión> |

> **Atención:** No utilice datos personales reales ni contraseñas personales en el entorno de pruebas.

### 2.2 Participantes y roles evaluados

Tabla: Participantes de las pruebas de aceptación
| Participación | Nombre | Rol evaluado | Casos asignados |
|---|---|---|---|
| Coordinación y conformidad | {{client.representative.name}} ({{client.representative.role}}) | Supervisión general y firma | Todos |
| Probador por rol | <Nombre designado por {{client.organization}}> | <Rol operativo principal> | <Rango, p. ej., PA-001 a PA-002> |
| Probador por rol | <Nombre designado por {{client.organization}}> | <Rol administrador o supervisor> | <Rango, p. ej., PA-003 en adelante> |
| Apoyo técnico | {{provider.name}} | Resolución de dudas y registro de observaciones | — |

Período acordado de ejecución: <Fecha de inicio> a <Fecha de cierre>.

## 3. Criterios de entrada, salida y ejecución

<!-- guía: Establezca los requisitos previos para iniciar las pruebas, la escala de calificación que completará el cliente, las condiciones que bloquean o habilitan la aceptación y las reglas de suspensión y reanudación. Evidencia necesaria: estado de despliegue del entorno, hallazgos abiertos en findings.yaml y datos semilla preparados. -->

### 3.1 Criterios de entrada

Tabla: Criterios de entrada antes de iniciar la ejecución
| Criterio | Verificación | Estado |
|---|---|---|
| Entorno de prueba operativo sobre el commit {{source.commit}} | <Acceso verificado a la aplicación y servicios asociados> | ☐ Sí ☐ No |
| Manual de usuario ({{docs.manual-usuario.code}}) disponible para los probadores | <Confirmar entrega de la versión {{docs.manual-usuario.version}}> | ☐ Sí ☐ No |
| Cuentas y datos de prueba ficticios preparados | <Confirmar entrega de accesos por canal seguro> | ☐ Sí ☐ No |
| Verificación interna previa del equipo proveedor concluida | <Confirmar disponibilidad de la evidencia o informe de verificación> | ☐ Sí ☐ No |

### 3.2 Escala de resultados y criterios de salida

Marque exactamente una opción por cada caso de prueba:

Tabla: Resultados posibles por caso de prueba
| Resultado | Cuándo se marca |
|---|---|
| ☐ Conforme | El comportamiento real coincide con el resultado esperado sin impedir la operación |
| ☐ No conforme | No se alcanza el resultado esperado, se pierden datos, se expone un permiso indebido o se genera un documento incorrecto |
| ☐ No aplica | El caso no corresponde al alcance o entorno acordado para esta ejecución; indique el motivo en la columna «Observación» |

Los casos se clasifican como **Crítico** (sostienen el flujo principal de negocio, la integridad de datos o la seguridad por rol) o **Normal**.

**Criterios que bloquean la aceptación:**

- Cualquier caso **Crítico** marcado como **No conforme**.
- Pérdida de información registrada o alteración indebida de datos.
- Un documento emitido por el sistema con datos incorrectos o pertenecientes a otro registro.
- Un rol que logra ejecutar acciones o visualizar información fuera de sus permisos.

**Criterios de salida y aprobación:**

- Todos los casos aplicables han sido ejecutados y calificados.
- No existe ningún criterio bloqueante activo.
- Cada caso **No conforme** o con observación menor está registrado en la sección 7 con acción acordada, responsable y plazo.

**Suspensión y reanudación:** las pruebas se suspenden si el entorno deja de responder o un defecto bloqueante impide continuar los casos dependientes; se reanudan una vez corregido y verificado el incidente en el mismo entorno.

### 3.3 Hallazgos abiertos conocidos

Actualmente `findings.yaml` registra **{{findings.open}}** hallazgo(s) abierto(s). Si usted observa alguno de ellos durante la prueba, cítelo por su identificador en la columna «Observación» sin registrarlo como una falla nueva.

[[HALLAZGOS estado=abierto]]

### 3.4 Procedimiento de prueba: preparación y orden de ejecución

Tabla: Datos de prueba requeridos
| Dato | Detalle |
|---|---|
| <Registro base o entidad principal> | <Ejemplo: cliente ficticio, solicitud o expediente necesario para encadenar los casos> |
| <Archivos de prueba> | <Tipos y tamaños permitidos, más un archivo inválido si se prueba la validación> |
| <Usuario de prueba adicional> | <Cuenta auxiliar para probar restricciones de rol o bloqueo de acceso, si aplica> |

1. Ejecute los casos **en el orden indicado**: los casos posteriores pueden depender de los datos creados en casos previos.
2. Siga los pasos exactos de cada caso (sección 5) y consulte el procedimiento completo en el Manual de usuario ({{docs.manual-usuario.code}}) mediante el ancla indicada en cada caso.
3. Compare el resultado real con el resultado esperado, anótelo en el registro de ejecución (sección 6) y marque **Conforme**, **No conforme** o **No aplica**.
4. Si un caso resulta **No conforme**, anote el detalle y el código de seguimiento (por ejemplo, `OBS-001`) en la columna «Observación», regístrelo en la sección 7 y adjunte evidencia (captura o archivo generado).
5. Si un caso no puede ejecutarse debido al fallo de un caso previo, márquelo como **No conforme** e indique el ID del caso bloqueante.

## 4. Diseño de pruebas

<!-- guía: Enumere las características (funciones, flujos, reglas de permiso) que el cliente validará y las condiciones de prueba que las ejercitan. Derívelas del manual de usuario ({{docs.manual-usuario.code}}) y del alcance acordado; no incluya funciones que no estén implementadas ni documentadas. Cada característica debe quedar cubierta por al menos un caso de la sección 5. -->

Tabla: Características a probar y condiciones de prueba
| ID | Característica a probar | Rol | Condiciones de prueba | Trazabilidad (requisito o manual) | Casos |
|---|---|---|---|---|---|
| CP-01 | <Función o flujo, p. ej., inicio de sesión y menú por rol> | <Rol> | <Situaciones que se ejercitan: dato válido, dato inválido, permiso denegado> | <Requisito acordado o apartado de {{docs.manual-usuario.code}}> | <PA-001> |
| CP-02 | <Función o flujo principal del rol> | <Rol> | <Condiciones: datos mínimos, campos obligatorios, estados posibles> | <Requisito acordado o apartado de {{docs.manual-usuario.code}}> | <PA-002> |

Las características que quedan fuera de esta ejecución se consignan en el alcance (sección 1.2).

## 5. Casos de prueba de aceptación

<!-- guía: Derive cada caso directamente de los procedimientos del manual de usuario ({{docs.manual-usuario.code}}), nunca invente flujos que no estén implementados ni documentados. Cada caso tiene identificador, objetivo, prioridad, trazabilidad hacia una característica de la sección 4 o un apartado del manual, precondiciones, datos de entrada, pasos y resultado esperado. El resultado real y el estado se registran en la sección 6, no aquí. Use identificadores correlativos PA-001, PA-002, PA-003... y repita el patrón de subsección y tabla para cada rol o módulo del sistema. Indique en la columna «Objetivo y referencia» el ancla o título del apartado del manual de usuario, sin usar números de página fijos. -->

Tabla: Grupos de casos de prueba
| Grupo | Rol o módulo | Rango de ID | Total | Críticos |
|---|---|---|---|---|
| 5.1 | <Rol o módulo 1> | PA-001 a PA-002 | 2 | 1 |
| 5.2 | <Rol o módulo 2> | PA-003 | 1 | 1 |

### 5.1 <Rol o módulo 1: nombre del flujo>

<!-- guía: Reemplace las filas de ejemplo por los casos reales derivados de los procedimientos de este rol o módulo en {{docs.manual-usuario.code}}. Mantenga IDs únicos correlativos (PA-001, PA-002...). -->

Tabla: Casos de prueba — <Rol o módulo 1>
| ID | Objetivo y prioridad | Trazabilidad | Precondiciones y datos de entrada | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PA-001 | <Crítico. Verificar ingreso y visibilidad de opciones según el rol.> | <Característica CP-0X. Ref.: {{docs.manual-usuario.code}}, apartado «Iniciar sesión» (ancla #<ancla>)> | <Cuenta de prueba activa entregada por canal seguro; datos de entrada: indique los valores concretos a ingresar> | 1. <Abra la dirección del entorno de pruebas>. 2. <Ingrese usuario y contraseña>. 3. <Pulse «Ingresar» y verifique el menú>. | <El sistema abre la vista inicial del rol y oculta opciones de otros roles> |
| PA-002 | <Normal. Verificar operación frecuente principal del rol.> | <Característica CP-0X. Ref.: {{docs.manual-usuario.code}}, apartado «<Título>» (ancla #<ancla>)> | <PA-001 Conforme; datos semilla cargados; datos de entrada: indique los valores concretos a ingresar> | 1. <Navegue al módulo correspondiente>. 2. <Complete los campos obligatorios>. 3. <Guarde y verifique el listado>. | <El registro se guarda con el estado esperado y aparece en la consulta> |

### 5.2 <Rol o módulo 2: nombre del flujo>

<!-- guía: Duplique esta subsección para cada rol o módulo adicional (5.3, 5.4, etc.), manteniendo la numeración correlativa de encabezados y de IDs (PA-003, PA-004...). Actualice la tabla de resumen en la sección 8.1 para que los totales coincidan. -->

Tabla: Casos de prueba — <Rol o módulo 2>
| ID | Objetivo y prioridad | Trazabilidad | Precondiciones y datos de entrada | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PA-003 | <Crítico. Verificar control de permisos o flujo de cierre/aprobación.> | <Característica CP-0X. Ref.: {{docs.manual-usuario.code}}, apartado «<Título>» (ancla #<ancla>)> | <PA-002 Conforme; cuenta del rol 2 activa; datos de entrada: indique los valores concretos a ingresar> | 1. <Ingrese con el rol correspondiente>. 2. <Intente ejecutar la acción autorizada y una acción restringida>. 3. <Verifique el resultado y el registro generado>. | <La acción autorizada se completa; la acción restringida se bloquea y el estado queda registrado correctamente> |

## 6. Registro de ejecución

<!-- guía: Lo completa el cliente durante la ejecución, una fila por caso de la sección 5 (mismos identificadores). Nunca marque «Conforme» un caso que no se ejecutó: use «No aplica» con motivo o deje sin marcar. Adjunte evidencia (captura o archivo generado) con nombre estable. Agregue una fila por cada caso al duplicar grupos. -->

Tabla: Registro de ejecución de los casos de prueba
| Caso | Resultado real obtenido | Estado | Probador y fecha | Evidencia u observación |
|---|---|---|---|---|
| PA-001 | <Completar por el cliente: qué ocurrió realmente> | ☐ Conforme ☐ No conforme ☐ No aplica | <Nombre y fecha> | <Evidencia, ID de observación OBS-XXX> |
| PA-002 | <Completar por el cliente> | ☐ Conforme ☐ No conforme ☐ No aplica | <Nombre y fecha> | <Evidencia u observación> |
| PA-003 | <Completar por el cliente> | ☐ Conforme ☐ No conforme ☐ No aplica | <Nombre y fecha> | <Evidencia u observación> |

## 7. Registro de no conformidades y observaciones

<!-- guía: Consigne aquí cada resultado «No conforme» o diferencia menor detectada durante la ejecución. Evidencia necesaria: identificador PA-XXX, captura o archivo adjunto, criticidad acordada, acción correctiva y plazo. Si no se registran incidencias, conserve la primera fila indicando «Sin observaciones». -->

Tabla: Registro de no conformidades y observaciones
| ID obs. | Caso PA | Descripción y evidencia | Criticidad | Acción acordada y plazo | Estado |
|---|---|---|---|---|---|
| OBS-001 | <PA-XXX> | <Qué ocurrió, mensaje exacto y referencia a captura o archivo> | <Crítica / Media / Baja> | <Corrección o aceptación acordada, responsable y fecha objetivo> | <Abierta / Resuelta> |

## 8. Resumen de resultados, aceptación y firmas

<!-- guía: Consolide los conteos finales desde el registro de la sección 6, marque una sola decisión de aceptación y recopile las firmas de las partes. La tabla de firmas se genera automáticamente desde delivery.client.representative y delivery.provider en handover.yaml. -->

### 8.1 Resumen cuantitativo

Tabla: Resumen de resultados por grupo
| Grupo | Total | Conforme | No conforme | No aplica | Sin ejecutar |
|---|---|---|---|---|---|
| 5.1 <Rol o módulo 1> | 2 | | | | |
| 5.2 <Rol o módulo 2> | 1 | | | | |
| **Total** | **3** | | | | |

### 8.2 Decisión de aceptación

Tabla: Verificación de criterios de salida
| Pregunta | Respuesta |
|---|---|
| ¿Existe algún caso crítico marcado como «No conforme»? | ☐ No ☐ Sí |
| ¿Se detectó pérdida de datos, documentos incorrectos o permisos indebidos? | ☐ No ☐ Sí |
| ¿Todas las no conformidades y observaciones están registradas en la sección 7 con acuerdo de atención? | ☐ Sí ☐ No |

Resultado final de las pruebas de aceptación (marque una opción):

- ☐ **Aceptado**, sin observaciones pendientes.
- ☐ **Aceptado con observaciones acordadas**, según los compromisos registrados en la sección 7.
- ☐ **No aceptado**, por los incumplimientos bloqueantes registrados en la sección 7.

Observaciones adicionales al cierre: <Dejar en blanco o consignar acuerdos adicionales de las partes.>

### 8.3 Firmas de conformidad

En señal de conformidad con los resultados registrados en este documento, las partes suscriben:

[[PARTES]]

## Historial de versiones

<!-- guía: Registre cada edición del documento. La versión vigente debe coincidir con handover.yaml. -->

Tabla: Historial de versiones del documento
| Versión | Fecha | Autor | Descripción de cambios |
|---|---|---|---|
| {{doc.version}} | {{dates.delivery}} | {{provider.name}} | Versión inicial del plan y casos de pruebas de aceptación para {{product.name}} v{{product.version}} |
