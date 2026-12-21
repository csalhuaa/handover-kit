# Informe de verificación funcional
# {{product.name}}

[[TOC]]

[[TABLAS]]

## 1. Objetivo y alcance

<!-- guía: Defina el propósito del informe, la versión exacta verificada (commit) y el alcance funcional evaluado. Evidencia necesaria: handover.yaml (producto, rama, commit, fecha) y lista de módulos/requisitos acordados para la entrega. Nota: las referencias cruzadas docs.acta-entrega.*, docs.manual-usuario.* y docs.manual-despliegue.* requieren que esos documentos existan en documents: en handover.yaml (si alguno no forma parte del paquete, elimine o reemplace la referencia). -->

Este informe deja constancia de la verificación realizada sobre **{{product.name}}** (versión {{product.version}}) antes de su entrega a **{{client.organization}}**, del método empleado, de los resultados obtenidos y de los hallazgos identificados. Sirve de sustento técnico al Acta de entrega y conformidad ({{docs.acta-entrega.code}}, versión {{docs.acta-entrega.version}}).

### 1.1 Versión y código verificados

Tabla: Identificación de la versión verificada
| Elemento | Detalle |
|---|---|
| Producto y versión | {{product.name}} v{{product.version}} |
| Rama y commit verificados | Rama {{source.branch}}, commit {{source.commit}} |
| Fecha de entrega | {{dates.delivery}} |
| Integración continua | <Flujo/pipeline de CI, número de ejecución o enlace y fecha; verificar en el historial de CI del commit entregado> |

[[DOCUMENTOS]]

### 1.2 Alcance funcional verificado

- <Aplicación web o interfaz principal: enumere los módulos incluidos y los roles que los operan.>
- <API, servicios en segundo plano, generación de documentos u otros componentes del backend incluidos.>
- <Aplicación móvil o cliente offline, si aplica.>
- <Controles de seguridad y permisos por rol evaluados.>

### 1.3 Base de pruebas

<!-- guía: La base de pruebas es el conjunto de documentos contra los que se midió el comportamiento esperado. Cite solo los que existan realmente (requisitos o alcance acordado, manual de usuario, criterios de aceptación del contrato). Nota: estructura basada en ISO/IEC/IEEE 29119-3 (informe de finalización de pruebas); no implica conformidad con la norma. -->

Esta estructura está basada en ISO/IEC/IEEE 29119-3 (informe de finalización de pruebas); no declara conformidad con la norma. El comportamiento esperado se tomó de los siguientes documentos:

Tabla: Base de pruebas utilizada
| Fuente | Versión o referencia | Uso en la verificación |
|---|---|---|
| Manual de usuario ({{docs.manual-usuario.code}}) | v{{docs.manual-usuario.version}} | Flujos y resultados esperados por rol |
| <Requisitos, alcance contractual o historias acordadas> | <Versión, fecha o referencia> | <Qué requisitos se verificaron> |

### 1.4 Exclusiones

Lo que no pudo verificarse o quedó fuera de esta ejecución se detalla explícitamente en la sección 7 junto con su motivo y plan de atención.

## 2. Resumen de las pruebas realizadas

<!-- guía: Documente en qué entorno aislado se ejecutaron las pruebas y cómo se combinaron suites automáticas con recorridos manuales por rol. Evidencia necesaria: versiones de runtime/base de datos, datos de prueba utilizados y criterios de calificación acordados. -->

### 2.1 Entorno de verificación

Tabla: Entorno donde se ejecutó la verificación
| Elemento | Configuración o versión | Notas |
|---|---|---|
| Entorno de ejecución | <Local aislado / servidor de pruebas; alinear con delivery.environments de handover.yaml y aclarar que no se alteraron datos de producción> | <Indicar si los datos son ficticios o anonimizados> |
| Base de datos y servicios | <Motor y versión de base de datos, cola, almacenamiento, correo de prueba, generador de PDF> | <Verificar versiones en docker-compose o manifiestos> |
| Runtime y clientes | <Versión de Node/Python/etc., navegador y versión, sistema operativo o dispositivo móvil utilizado> | <Registrar la versión real usada en las pruebas> |
| Conjunto de datos | <Origen de los datos de prueba: seed, fixture o respaldo anonimizado> | <Confirmar ausencia de datos personales reales> |

### 2.2 Estrategia aplicada

1. **Suites automatizadas:** ejecución de las pruebas unitarias, de integración y extremo a extremo sobre el commit {{source.commit}}, cuyos resúmenes se importan con `handover results import` y se presentan en la sección 4.
2. **Recorrido manual por rol:** validación de los flujos críticos siguiendo el manual de usuario ({{docs.manual-usuario.code}}, v{{docs.manual-usuario.version}}) con cada rol configurado en la aplicación.
3. **Verificación de correcciones y controles:** comprobación dirigida de los hallazgos marcados como corregidos en `findings.yaml` y de los controles de autorización y seguridad.

> **Nota:** Para asegurar trazabilidad, no copie conteos de pruebas a mano desde registros antiguos. Importe los reportes generados sobre el commit {{source.commit}} con `handover results import <nombre> <archivo>`.

### 2.3 Criterios de calificación

Tabla: Criterios de resultado aplicados
| Resultado | Significado |
|---|---|
| Conforme | Cumple el comportamiento esperado, respaldado por pruebas automáticas y/o evidencia manual |
| Conforme con observación | Cumple el flujo principal, pero mantiene una observación abierta o requiere confirmación adicional |
| No conforme | Presenta un defecto que impide cumplir el comportamiento esperado |
| Pendiente | No pudo verificarse en esta ejecución; se registra en la sección 7 |

## 3. Desviaciones respecto al plan

<!-- guía: Declare todo lo que se hizo distinto de lo planificado: pruebas añadidas, omitidas, cambios de entorno, de datos o de criterios. Fuente: el plan acordado con el cliente (o el alcance de la sección 1.2) contra lo realmente ejecutado. Si no hubo desviaciones, escriba «Ninguna» y borre la tabla. -->

Tabla: Desviaciones respecto al plan de pruebas
| Aspecto | Planificado | Ejecutado | Motivo e impacto |
|---|---|---|---|
| <Ej.: alcance, entorno, datos, criterio de calificación> | <Qué se había previsto> | <Qué se hizo realmente> | <Por qué y qué efecto tiene sobre la confianza en el resultado> |

## 4. Resultados y evaluación de la finalización de pruebas

<!-- guía: Presente los conteos oficiales desde [[PRUEBAS]] y la cobertura alcanzada por módulo, rol y controles de seguridad. Evidencia necesaria: archivos JSON en results/ importados desde el commit entregado y evidencias de recorridos manuales (capturas, PDF, correos o respuestas API). -->

### 4.1 Medidas de prueba: suites automatizadas

[[PRUEBAS]]

<Opcional: una vez importadas las suites en results/, reemplace este marcador por un resumen narrativo que cite los conteos mediante las variables results.<nombre>.total, results.<nombre>.passed, results.<nombre>.failed, results.<nombre>.skipped, results.<nombre>.commit y results.<nombre>.date (escritas entre llaves dobles, sin comillas invertidas), y explique la causa de cualquier prueba omitida.>

### 4.2 Cobertura por módulo y rol

Tabla: Cobertura de verificación por módulo y rol
| Módulo o flujo | Rol principal | Pruebas automáticas | Recorrido manual | Evidencia | Resultado |
|---|---|---|---|---|---|
| <Nombre del módulo o requisito funcional; contrastar con requisitos y manual de usuario> | <Rol evaluado> | <Suite o archivo de prueba que lo cubre> | <Sí / No / Parcial; indicar escenario> | <Archivo de captura, salida API o referencia al Anexo A> | <Conforme / Conforme con observación / No conforme / Pendiente> |

### 4.3 Seguridad y requisitos no funcionales

Tabla: Verificación de controles de seguridad y requisitos no funcionales
| Control o requisito | Cómo se verificó | Evidencia | Resultado |
|---|---|---|---|
| <Control de acceso y permisos por rol en API y frontend> | <Pruebas automatizadas y recorrido con cada rol> | <Suite o captura de evidencia> | <Conforme / Conforme con observación / No conforme / Pendiente> |
| <Bloqueo por intentos fallidos, gestión de sesiones o recuperación de contraseña> | <Prueba de integración o manual> | <Referencia al Anexo A> | <Estado> |
| <Rendimiento, trabajo offline, idempotencia o generación de documentos, según aplique> | <Prueba específica ejecutada> | <Referencia al Anexo A> | <Estado> |

### 4.4 Despliegue y operación

<!-- guía: Resuma la verificación de los procedimientos del manual de despliegue ({{docs.manual-despliegue.code}}): una fila por procedimiento realmente ejecutado sobre una copia desechable del commit entregado. Evidencia: comando y línea clave de la salida. Lo que no se ejecutó se marca [por confirmar]; si el manual de despliegue no forma parte del paquete, elimine esta sección y renumere. -->

Tabla: Verificación de procedimientos de despliegue y operación
| Procedimiento | Resultado | Evidencia |
|---|---|---|
| <Ej.: validación de variables obligatorias con la plantilla sin completar> | <Verificado / Con desviación / [por confirmar]> | <Comando ejecutado y línea clave de la salida> |
| <Ej.: primer despliegue siguiendo el manual al pie de la letra> | <Verificado / Con desviación / [por confirmar]> | <Comando y resultado; servicios *healthy*, migraciones con código 0> |
| <Ej.: respaldo y restauración de datos> | <Verificado / Con desviación / [por confirmar]> | <Dato modificado, restaurado y comprobado> |

### 4.5 Evaluación de la finalización de pruebas

<!-- guía: Compare lo logrado con los criterios de finalización acordados (cobertura de módulos y roles, casos críticos ejecutados, ausencia de bloqueantes). Evidencia necesaria: secciones 4.1 a 4.4 y hallazgos abiertos. No declare un criterio como cumplido sin que la evidencia de este informe lo respalde. -->

Tabla: Criterios de finalización de pruebas
| Criterio de finalización | Resultado | Evidencia |
|---|---|---|
| <Ej.: todos los módulos y roles del alcance fueron recorridos> | <Cumplido / Parcial / No cumplido> | <Sección o anexo que lo respalda> |
| <Ej.: las suites automatizadas se ejecutaron sobre el commit {{source.commit}} sin fallos> | <Cumplido / Parcial / No cumplido> | <Resultados de la sección 4.1> |
| <Ej.: ningún hallazgo bloqueante abierto> | <Cumplido / Parcial / No cumplido> | <Sección 6> |

## 5. Factores que bloquearon o limitaron el avance

<!-- guía: Registre lo que frenó o limitó la verificación (entorno inestable, datos insuficientes, acceso, dependencia de terceros, defectos bloqueantes). Si no hubo factores, escriba «Ninguno». No invente causas. -->

Tabla: Factores que afectaron el avance de las pruebas
| Factor | Efecto sobre la verificación | Cómo se resolvió o qué queda pendiente |
|---|---|---|
| <Ej.: servicio externo no disponible en el entorno de pruebas> | <Qué no pudo ejecutarse o se retrasó> | <Solución aplicada o pendiente en la sección 7> |

## 6. Hallazgos e incidentes abiertos

<!-- guía: No reescriba ni copie manualmente la lista de defectos: la fuente única es findings.yaml. Use [[HALLAZGOS estado=todos]] y documente únicamente el análisis de impacto operativo de los hallazgos abiertos sin inventar identificadores inexistentes en findings.yaml. Un hallazgo confirmado ejecutando el procedimiento lleva `verified: { date, method }` en findings.yaml. -->

Durante la verificación se registraron **{{findings.total}}** hallazgo(s) en `findings.yaml`: **{{findings.fixed}}** corregido(s) y **{{findings.open}}** abierto(s).

[[HALLAZGOS estado=todos]]

### 6.1 Impacto de los hallazgos abiertos y recomendaciones

Tabla: Análisis de impacto de hallazgos abiertos
| ID | Impacto operativo o de negocio | Mitigación o acción acordada | Responsable | Plazo objetivo |
|---|---|---|---|---|
| <ID existente en findings.yaml con estado abierto; si no hay abiertos, indique «Ninguno» y borre esta fila> | <Qué afecta al usuario o al negocio y si bloquea producción> | <Workaround o corrección planificada> | <Equipo o rol responsable> | <Fecha o hito acordado> |

## 7. Riesgos residuales y elementos no verificados

<!-- guía: Declare con transparencia todo lo que no se verificó y por qué (dispositivos físicos, producción aún inexistente, suites fuera de CI, pruebas del cliente pendientes). Evidencia necesaria: revisión real de qué se ejecutó y qué quedó fuera. -->

Tabla: Riesgos residuales y elementos no verificados en esta entrega
| Elemento no verificado | Motivo | Riesgo asociado | Cuándo y cómo se verificará |
|---|---|---|---|
| <Ej.: prueba en dispositivo físico de la última compilación móvil> | <Motivo real> | <Bajo / Medio / Alto y consecuencia> | <Responsable, entorno y criterio de cierre> |
| <Ej.: prueba de humo en servidor de producción definitivo> | <Producción aún no aprovisionada o acceso restringido> | <Bajo / Medio / Alto> | <Al desplegar según {{docs.manual-despliegue.code}}> |
| <Ej.: aceptación del cliente en entorno de pruebas> | <Pendiente de retroalimentación del cliente> | <Bajo / Medio / Alto> | <Sesión de revisión previa a la firma de {{docs.acta-entrega.code}}> |

## 8. Entregables de prueba y activos reutilizables

<!-- guía: Enumere lo que queda a disposición del cliente o del equipo que mantenga el sistema: suites automatizadas, scripts, datos semilla, recetas de captura, reportes. Indique dónde están (ruta en el repositorio o en el paquete) sin copiar contenido. Evidencia necesaria: revisión real del repositorio. -->

Tabla: Entregables y activos de prueba reutilizables
| Activo | Ubicación | Cómo reutilizarlo |
|---|---|---|
| <Ej.: suite automatizada de integración> | <Ruta en el repositorio> | <Comando de ejecución documentado> |
| <Ej.: datos semilla o fixtures de prueba> | <Ruta> | <Cómo cargarlos; confirmar que son ficticios> |
| <Ej.: reportes importados de la ejecución> | <Carpeta results/ del paquete> | <Se regeneran con `handover results import`> |

## 9. Lecciones aprendidas

<!-- guía: Anote lo aprendido en esta verificación que mejore las próximas (qué detectó defectos, qué faltó, qué conviene automatizar). Sea concreto y basado en lo ocurrido; si no hay lecciones, elimine la sección y renumere. -->

- <Qué funcionó bien y conviene repetir.>
- <Qué faltó o falló y cómo evitarlo en la próxima versión.>

## 10. Conclusión y recomendación

<!-- guía: Sintetice el resultado global sin ocultar pendientes y seleccione exactamente una recomendación explícita. Evidencia necesaria: resultados de la sección 4, hallazgos de la sección 6 y riesgos de la sección 7. -->

Sobre la base de las pruebas ejecutadas en el commit {{source.commit}} de **{{product.name}}** v{{product.version}}, los resultados registrados en la sección 4 y el estado de **{{findings.open}}** hallazgo(s) abierto(s), se emite la siguiente recomendación:

- ☐ **Aceptar:** el sistema cumple los criterios verificados sin observaciones que afecten su operación.
- ☐ **Aceptar con observaciones:** el sistema es apto para avanzar con las mitigaciones y plazos registrados en las secciones 6 y 7.
- ☐ **No aceptar:** existen hallazgos bloqueantes o fallos en flujos críticos que deben corregirse y verificarse nuevamente antes de la entrega.

> **Importante:** Indique brevemente el fundamento de la recomendación seleccionada: <Justificación concisa basada en las pruebas aprobadas, fallos abiertos y elementos no verificados.>

Condiciones previas antes de pasar a producción (si corresponde):

1. <Desplegar en la infraestructura definitiva y completar la lista de verificación de puesta en marcha de {{docs.manual-despliegue.code}}.>
2. <Atender o aceptar formalmente los hallazgos abiertos y rotar credenciales temporales.>
3. <Completar los elementos pendientes registrados en la sección 7.>

## 11. Aprobación y firmas

<!-- guía: La tabla de partes y firmas se genera desde handover.yaml. Complete representative y provider.members en el manifiesto antes de emitir la versión final. -->

[[PARTES]]

## Anexo A. Índice de evidencias

<!-- guía: Enlace o enumere las evidencias generadas durante la verificación (capturas, reportes HTML/JSON, correos capturados, PDF exportados) indicando fecha y commit para que el resultado sea auditable. -->

Tabla: Evidencias de verificación
| ID / caso | Tipo de evidencia | Archivo o enlace | Fecha | Commit |
|---|---|---|---|---|
| <Código del caso o suite> | <Captura / PDF / Reporte CI / Log / Correo> | <Ruta relativa o URL estable> | {{dates.delivery}} | {{source.commit}} |

## Historial de versiones

<!-- guía: Registre cada revisión del informe. La versión debe coincidir con handover.yaml. -->

Tabla: Historial de versiones del documento
| Versión | Fecha | Autor | Descripción de cambios |
|---|---|---|---|
| {{doc.version}} | {{dates.delivery}} | {{provider.name}} | Versión inicial del informe de verificación funcional para {{product.name}} v{{product.version}} |
