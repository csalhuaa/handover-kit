## 10. Consideraciones de seguridad

<!-- guía: Resuma los controles de seguridad operativos que el administrador debe mantener vigentes: secretos, TLS, exposición de red, accesos y parches. Evidencia necesaria: configuración de proxy/red, CORS, autenticación y políticas de bloqueo/auditoría del código. -->

### 10.1 Gestión de credenciales y secretos

- Rote todas las claves y secretos utilizados durante pruebas antes de habilitar el entorno de producción.
- Restrinja la lectura de copias de seguridad y archivos de entorno únicamente al propietario operativo.
- Asigne una cuenta nominal por persona; desactive de inmediato los accesos de quienes dejen de participar.
- <Documente la política de contraseñas, bloqueo por intentos fallidos y rotación periódica de secretos de sesión (p. ej., JWT) según el código del proyecto.>

### 10.2 Exposición de servicios, cifrado y CORS

Tabla: Superficie expuesta y controles de red
| Servicio | Accesible desde Internet | Mecanismo de protección |
|---|---|---|
| <Web / API> | <Sí / No> | <HTTPS/TLS obligatorio, redirección HTTP→HTTPS, lista explícita de orígenes en CORS (sin `*`)> |
| <Almacenamiento de archivos> | <Sí / No> | <Bucket privado, acceso solo mediante enlaces firmados y temporales o proxy autenticado> |
| <Base de datos, caché, cola, workers y consolas internas> | No | <Aislados en red interna sin salida pública; acceso solo por túnel SSH cuando se requiera> |

### 10.3 Control de accesos y endurecimiento

Tabla: Matriz operativa de accesos administrativos
| Acceso | Perfil autorizado | Medida de protección |
|---|---|---|
| Servidor (SSH) | <Responsable técnico de {{client.organization}}> | <Llaves SSH individuales, sin contraseña compartida ni login root innecesario> |
| Panel de despliegue / nube / DNS / repositorio | <Administradores designados> | <Verificación en dos pasos (2FA) y al menos dos responsables de respaldo> |
| Respaldos y gestor de contraseñas | <Responsable técnico autorizado> | <Permisos restringidos y cifrado en reposo> |

### 10.4 Actualizaciones de seguridad y auditoría

- Aplique parches de seguridad del sistema operativo del servidor en ventanas programadas fuera del horario operativo.
- Actualice periódicamente las dependencias y las imágenes base del sistema siguiendo el proceso de la sección 7.4.
- <Indique si el sistema dispone de registro de auditoría inmutable y cómo exportarlo o conservarlo.>

## 11. Solución de problemas

<!-- guía: Liste los síntomas operativos más frecuentes encontrados durante pruebas o despliegue, su causa probable y la acción concreta para resolverlos. Evidencia necesaria: fallas reales vistas en el despliegue, mensajes de error exactos del código y verificaciones de red. -->

Tabla: Problemas frecuentes, causas y soluciones
| Síntoma | Causa probable | Solución |
|---|---|---|
| <El despliegue se detiene por configuración inválida o faltante> | <Variable obligatoria vacía o formato incorrecto> | <Revise el mensaje exacto, complete la variable según la sección 4 y redespliegue> |
| <Error de migración o servicio de base de datos no disponible> | <Base no saludable, credenciales incorrectas o error SQL en migración> | <Verifique salud de la base y logs de migración; no edite el esquema a mano; aplique rollback (sección 7.5) si es necesario y escale> |
| <Error `ECONNREFUSED` entre servicios> | <Dependencia detenida o variable apuntando a `localhost` en lugar del nombre de servicio> | <Verifique `docker ps -a` y revise las variables internas de conexión en la sección 4> |
| <Error 404 del proxy inverso o aviso de certificado no válido> | <DNS aún no apunta al servidor, puertos 80/443 cerrados o rutas duplicadas> | <Valide resolución DNS, abra los puertos necesarios y revise la configuración de rutas del proxy> |
| <Error de red o CORS al iniciar sesión o subir archivos desde el navegador> | <Origen de la web ausente en la variable CORS o reloj del servidor desfasado> | <Agregue el origen exacto sin barra final, redespliegue y confirme NTP con `timedatectl`> |
| <Tareas en segundo plano, correos o PDF detenidos en cola> | <Worker detenido, falta de memoria o cola inaccesible> | <Inspeccione logs del worker y estado de la cola; reinicie el worker o reduzca la concurrencia si hubo falta de memoria> |
| <Disco lleno o degradación de rendimiento> | <Acumulación de copias locales, logs o archivos subidos> | <Verifique con `df -h`, mueva copias antiguas a almacenamiento externo o amplíe el volumen> |

## 12. Referencias y contactos

<!-- guía: Centralice las referencias cruzadas del paquete de entrega y la tabla de contactos desde handover.yaml. No reescriba datos de contacto a mano: complételos en handover.yaml. -->

### 12.1 Documentos de referencia

Tabla: Referencias del paquete y documentación externa
| Código o fuente | Documento | Versión / referencia | Uso |
|---|---|---|---|
| {{docs.manual-usuario.code}} | Manual de usuario | {{docs.manual-usuario.version}} | Operación funcional por rol y administración desde la interfaz |
| {{docs.informe-verificacion.code}} | Informe de verificación funcional | {{docs.informe-verificacion.version}} | Evidencia de pruebas y hallazgos sobre el commit {{source.commit}} |
| {{docs.acta-entrega.code}} | Acta de entrega y conformidad | {{docs.acta-entrega.version}} | Alcance formal entregado y acuerdos de soporte |
| <Documentación oficial de tecnologías clave, p. ej., panel de despliegue, proxy, base de datos> | <Nombre de la guía oficial> | <Versión aplicable> | <Consulta de procedimientos del proveedor de infraestructura> |

### 12.2 Contactos de soporte y operación

[[CONTACTOS]]

## Anexo A. Comandos de referencia

<!-- guía: Reúna en una sola tabla los comandos operativos más usados para consulta rápida del administrador. Verifique que cada comando coincida con los nombres reales de scripts y servicios del repositorio. -->

Tabla: Comandos rápidos de operación
| Tarea | Comando |
|---|---|
| Ver estado de los servicios | <Comando exacto del entorno, p. ej., `docker ps -a ...`> |
| Consultar registros en vivo | <Comando exacto, p. ej., `docker logs -f --tail=200 <contenedor>`> |
| Reiniciar un servicio | <Comando exacto, p. ej., `docker restart <contenedor>`> |
| Ejecutar migraciones manualmente | <Comando exacto del repositorio, si aplica> |
| Ejecutar respaldo manual | <Comando exacto de la sección 8.2> |
| Restaurar respaldo | <Comando exacto de la sección 8.4> |
| Verificar hora del sistema | `timedatectl` |
| Generar secreto seguro | <Comando exacto, p. ej., `openssl rand -hex 32`> |

## Anexo B. Glosario

<!-- guía: Defina únicamente los términos técnicos que aparecen en este manual para facilitar su lectura por personal de soporte no familiarizado con el stack. -->

Tabla: Glosario de términos operativos
| Término | Definición |
|---|---|
| API | Servicio que recibe las peticiones de los clientes, aplica reglas de negocio y accede a los datos |
| CORS | Regla de seguridad del navegador que define qué orígenes web pueden consumir la API o el almacenamiento |
| Migración | Archivo versionado que crea o modifica la estructura de la base de datos de forma controlada |
| Proxy inverso | Servicio de entrada que gestiona HTTPS y dirige cada solicitud al contenedor interno correspondiente |
| Rollback | Reversión del sistema a una versión estable anterior ante un fallo crítico tras actualizar |
| Volumen | Espacio de almacenamiento persistente que conserva datos entre reinicios o actualizaciones de contenedores |

## Anexo C. Registro de despliegues

<!-- guía: Conserve esta tabla vacía o con el despliegue inicial como plantilla operativa para auditar futuras actualizaciones en producción. -->

Tabla: Bitácora de despliegues
| Fecha | Entorno | Versión / commit | Responsable | Migraciones | Respaldo previo | Resultado |
|---|---|---|---|---|---|---|
| {{dates.delivery}} | <Entorno desplegado> | {{product.version}} ({{source.commit}}) | <Nombre de quien desplegó> | <Última migración aplicada o ninguna> | <Sí / No / N/A> | <Exitoso / Revertido / Observaciones> |

## Historial de versiones

<!-- guía: Registre cada edición relevante de este manual. La versión vigente debe coincidir con handover.yaml. -->

Tabla: Historial de versiones del documento
| Versión | Fecha | Autor | Descripción de cambios |
|---|---|---|---|
| {{doc.version}} | {{dates.delivery}} | {{provider.name}} | Versión inicial del manual de despliegue y operación para {{product.name}} v{{product.version}} |
