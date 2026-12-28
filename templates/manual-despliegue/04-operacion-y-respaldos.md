## 7. Operación diaria

<!-- guía: Reúna las tareas recurrentes del operador: encendido/apagado, lectura de logs, comprobaciones de salud, actualizaciones y rollback. Evidencia necesaria: comandos probados en el entorno real o de pruebas y comportamiento de las migraciones del proyecto. -->

### 7.1 Iniciar, detener y reiniciar servicios

**Quién:** Administrador de infraestructura.

**Antes de empezar:** Cuente con acceso SSH o al panel de despliegue y confirme si hay usuarios operando activamente antes de detener servicios críticos.

**Pasos:**

1. <Para **iniciar** todos los servicios: indique el comando o botón exacto del panel (p. ej., `docker compose up -d`).>
2. <Para **detener** un servicio o la pila completa sin borrar volúmenes: indique el comando exacto y aclare qué comandos destruyen datos y deben evitarse.>
3. <Para **reiniciar** un servicio específico (p. ej., tras fallo transitorio) o aplicar cambios de variables de entorno: indique cuándo basta reiniciar y cuándo debe redesplegarse.>

**Resultado:** Los servicios quedan en el estado solicitado y conservan sus datos persistentes.

**Si algo falla:** Revise el estado del servicio con `docker ps -a` (o equivalente) y consulte sus registros según la sección 7.2.

### 7.2 Consulta de registros (logs)

Tabla: Dónde consultar registros operativos y de auditoría
| Qué necesita inspeccionar | Ubicación o comando exacto | Qué buscar |
|---|---|---|
| Resultado de un despliegue | <Pestaña del panel o comando de CI/CD> | <Mensajes de compilación, migraciones y arranque> |
| Registro en vivo de cada servicio | <Comando exacto, p. ej., `docker logs -f --tail=200 <contenedor>`> | <Errores, excepciones, `ECONNREFUSED` o reinicios> |
| Tareas programadas y respaldos | <Ruta de log o unidad systemd, p. ej., `journalctl -u ...`> | <Última ejecución exitosa y posibles fallos> |
| Auditoría funcional de usuarios | <Módulo dentro de la aplicación, si existe> | <Cambios, accesos fallidos o exportaciones> |

### 7.3 Verificación de salud del sistema

Tabla: Comprobaciones de salud por componente
| Componente | Cómo se verifica | Resultado esperado |
|---|---|---|
| <API / backend> | <Endpoint HTTP de salud o comando exacto; verificar en el código del servidor> | <Código HTTP y cuerpo esperado> |
| <Web / frontend> | <URL pública o endpoint `/salud`> | <Carga correcta y certificado TLS vigente> |
| <Base de datos / caché / cola> | <Comando interno, p. ej., `pg_isready`, `redis-cli ping`> | <Estado *healthy* o respuesta esperada> |
| <Worker / almacenamiento> | <Mecanismo de *heartbeat* o consulta al bucket> | <Proceso activo sin errores ni cola estancada> |

### 7.4 Actualización de versión

**Quién:** Administrador de infraestructura.

**Antes de empezar:** Solicite las notas o lista de cambios de la nueva versión, confirme una ventana de mantenimiento con **{{client.organization}}** y realice un respaldo manual previo si hay migraciones (sección 8.2).

**Pasos:**

1. <Confirme que la nueva versión está integrada en la rama {{source.branch}} y anote el commit anterior para poder revertir si hace falta.>
2. <Ejecute la actualización o despliegue del servidor/API y verifique que las migraciones y los servicios terminen en estado saludable.>
3. <Si cambió la aplicación web o móvil publicada por separado, actualícela **después** de que la API nueva esté operativa.>
4. <Ejecute la verificación rápida de la sección 5.4 y valide las funciones principales afectadas por el cambio.>

**Resultado:** El sistema opera en la nueva versión sin pérdida de datos y los controles de salud responden normalmente.

**Si algo falla:** Detenga la publicación de clientes dependientes, revise el registro de la migración o servicio fallido y proceda con la reversión de la sección 7.5.

### 7.5 Reversión (rollback)

**Quién:** Administrador de infraestructura.

**Antes de empezar:** Tenga identificado el último commit o etiqueta estable anterior y la copia de seguridad tomada antes de la actualización (sección 8.2).

**Pasos:**

1. <Evalúe si la actualización incluyó migraciones destructivas o incompatibles con la versión anterior de la aplicación.>
2. <Redespliegue la imagen o commit estable anterior desde el panel o repositorio.>
3. <Si el esquema de base de datos no es compatible con la versión anterior, restaure el respaldo previo siguiendo la sección 8.4.>
4. <Confirme la salud del sistema (sección 7.3) y notifique a los usuarios y al equipo responsable.>

**Resultado:** El servicio vuelve a operar en la versión estable anterior con datos consistentes.

**Si algo falla:** Mantenga el sistema en mantenimiento para evitar escritura inconsistente y escale inmediatamente al contacto técnico de la sección 12.2.

## 8. Respaldos y restauración

<!-- guía: Defina qué datos se respaldan, con qué frecuencia, dónde se guardan (incluyendo copia externa) y cómo se restaura de forma verificada. Evidencia necesaria: scripts de respaldo/restauración del repositorio y registro real de un ensayo de restauración exitoso. -->

### 8.1 Estrategia y frecuencia de respaldo

Tabla: Política de respaldos y retención
| Qué se respalda | Herramienta o script | Frecuencia | Retención | Destino local y copia externa |
|---|---|---|---|---|
| <Base de datos principal> | <Script o comando exacto del repositorio, p. ej., `pg_dump`> | <Diaria + previa a cada actualización con migraciones> | <Días mínimos de retención> | <Ruta local y almacenamiento externo fuera del servidor; si la copia externa aún no está definida, indíquelo explícitamente> |
| <Archivos subidos, adjuntos o buckets> | <Script de sincronización o archivo comprimido> | <Frecuencia coordinada con la base de datos> | <Días mínimos> | <Ruta local y copia externa cifrada> |
| <Configuración y secretos (sin subir a Git)> | <Gestor de contraseñas / copia cifrada> | <Ante cada cambio de variable o rotación> | <Vigencia operativa> | <Gestor aprobado por {{client.organization}}> |

> **Importante:** Una copia guardada únicamente en el mismo disco del servidor no protege ante la pérdida del equipo. Defina y verifique una copia externa fuera del servidor y su responsable.

### 8.2 Ejecutar un respaldo manual

**Quién:** Administrador de infraestructura.

**Antes de empezar:** Cuente con acceso SSH, espacio libre suficiente en disco y conozca el nombre del proyecto o de los contenedores/instancias.

**Pasos:**

1. <Ejecute el script o comando oficial de respaldo del repositorio (incluya variables necesarias y ruta de destino).>
2. <Compruebe que se generaron todos los artefactos esperados (volcado de base de datos, archivo de objetos, manifiesto y sumas de verificación SHA-256).>
3. <Confirme que la copia externa o transferencia fuera del servidor se completó si corresponde.>

**Resultado:** Existe una carpeta de respaldo completa con fecha y hora, verificada y sin errores.

**Si algo falla:** Descarte el respaldo parcial, revise espacio en disco (`df -h`), permisos y estado de los contenedores, y vuelva a ejecutar antes de iniciar cambios de riesgo.

### 8.3 Programar el respaldo automático

**Quién:** Administrador de infraestructura.

**Antes de empezar:** Valide previamente una ejecución manual exitosa según la sección 8.2.

**Pasos:**

1. <Configure el temporizador del sistema operativo (`systemd timer`, `cron` o tarea programada del proveedor) usando la definición del repositorio.>
2. <Active el temporizador y verifique la fecha de la próxima ejecución programada.>
3. <Al día siguiente, compruebe que el respaldo automático se creó correctamente y revise su registro de ejecución.>

**Resultado:** El respaldo diario se ejecuta de forma automática en el horario definido y registra su resultado.

**Si algo falla:** Revise el estado del temporizador y el registro de errores del servicio programado; confirme que el usuario ejecutor tiene permisos sobre Docker y el directorio destino.

### 8.4 Restaurar un respaldo

<!-- guía: Diga en el texto cuándo y sobre qué entorno se probó esta restauración. Si no se probó, márquela como verificación pendiente o dígalo como limitación; no la describa como probada. -->

Prueba de esta restauración: <Fecha, entorno y resultado de la prueba, o la razón por la que no se probó>.

> **Atención:** La restauración reemplaza los datos actuales por los del respaldo seleccionado. Cualquier registro creado después de esa copia se perderá. Tome una copia del estado actual antes de restaurar si el sistema todavía responde.

**Quién:** Administrador de infraestructura.

**Antes de empezar:** Identifique la carpeta exacta de respaldo que va a restaurar, confirme sus sumas de verificación (SHA-256), disponga de un entorno destino verificado (de pruebas para ensayos, o producción en contingencia) y avise a los usuarios del tiempo fuera de servicio.

**Pasos:**

1. <Detenga los servicios que escriben en la base de datos y el almacenamiento (p. ej., API y workers).>
2. <Ejecute el script oficial de restauración del repositorio apuntando a la carpeta de respaldo (incluya el comando exacto y su paso de confirmación).>
3. <Verifique las comprobaciones automáticas o manuales de integridad: sumas SHA-256, ausencia de errores de importación y coincidencia de conteos de filas y archivos contra el manifiesto del respaldo.>
4. <Vuelva a iniciar los servicios de aplicación y ejecute la verificación de salud (sección 7.3) junto con una prueba funcional mínima (inicio de sesión y consulta de un registro y un archivo adjunto).>

**Resultado:** El sistema recupera el estado exacto del respaldo, los conteos coinciden con el manifiesto y los usuarios pueden consultar y operar con normalidad.

**Si algo falla:** Si la suma SHA-256 falla, la copia está corrupta: use un respaldo anterior íntegro. Si la restauración se interrumpe a mitad del proceso, no inicie la API ni los workers hasta completar una restauración limpia.

### 8.5 Registro de pruebas de restauración

<!-- guía: Anote aquí la evidencia de cada ensayo real de restauración (drill). Un respaldo nunca restaurado no es una garantía operativa. -->

Tabla: Evidencia de ensayos de restauración ejecutados
| Fecha | Entorno del ensayo | Commit / versión | Respaldo usado | Conteos verificados | Resultado y observaciones |
|---|---|---|---|---|---|
| <AAAA-MM-DD del último ensayo ejecutado> | <Contenedores desechables / servidor de pruebas> | {{source.commitShort}} | <Identificador o fecha de la copia> | <Tablas/filas y objetos comparados> | <Exitoso / Con observaciones; indicar tiempo total de restauración (RTO)> |

## 9. Monitoreo y alertas

<!-- guía: Documente qué métricas y comprobaciones detectan caídas o saturación antes de que afecten a los usuarios y cómo se escalan las alertas. Evidencia necesaria: herramientas configuradas o recomendación explícita si aún no están contratadas. -->

### 9.1 Indicadores y umbrales

Tabla: Indicadores clave y umbrales de alerta
| Indicador o servicio | Cómo se mide | Umbral de alerta | Acción recomendada |
|---|---|---|---|
| Disponibilidad de la API y web | <Monitor HTTP externo o comprobación periódica> | <Código >= 500 o tiempo sin respuesta> | <Revisar estado de servicios y registros (secciones 7.2 y 7.3)> |
| Uso de disco, CPU y memoria | <Agente de servidor o `df -h` / `free -m`> | <Ejemplo: disco > 80 %, RAM > 85 % sostenido> | <Depurar copias antiguas, revisar consumo de workers o ampliar capacidad> |
| Cola de trabajos / correos / PDF | <Métrica del worker o revisión de tareas pendientes> | <Trabajos estancados o tasa anormal de fallos> | <Inspeccionar registros del worker y disponibilidad de cola> |
| Expiración de certificados TLS y backups | <Monitor TLS y alerta de último respaldo> | <Certificado < 15 días o backup faltante > 24 h> | <Verificar proxy/ACME o estado del temporizador de respaldo> |

### 9.2 Canales de alerta y escalamiento

Defina quién recibe las alertas automáticas, en qué orden se escalan los incidentes críticos y si existe monitoreo externo activo. Los contactos responsables se centralizan en la sección 12.2 (`[[CONTACTOS]]`).
