## 1. Introducción y alcance

<!-- guía: Presente el propósito del manual, qué cubre y qué no, el entorno vigente y los documentos relacionados. Evidencia necesaria: alcance acordado con el cliente, inventario de entornos en handover.yaml y códigos/versiones del resto del paquete. -->

### 1.1 Propósito y alcance

Este manual describe cómo instalar, configurar, poner en marcha, operar y respaldar **{{product.name}}** (versión {{product.version}}, rama {{source.branch}}, commit {{source.commit}}) para **{{client.organization}}**.

Tabla: Alcance del manual
| Incluye | No incluye |
|---|---|
| <Componentes e infraestructura que cubre este manual, p. ej., servidor, base de datos, almacenamiento, despliegue web/móvil; verificar en el directorio de infraestructura del repositorio> | <Temas fuera de alcance, p. ej., desarrollo interno de funcionalidades, uso diario por rol o contratación comercial de proveedores> |
| <Procedimientos de configuración, respaldos, restauración, monitoreo y solución de problemas> | <Otros sistemas o servicios externos no administrados por este proyecto> |

### 1.2 Audiencia

Está dirigido al personal técnico responsable de administrar los servidores, los servicios de red, la base de datos y las copias de seguridad de **{{client.organization}}**. Se asume familiaridad con la terminal del sistema operativo del servidor, la gestión de DNS y el panel de despliegue utilizado.

### 1.3 Convenciones de este manual

- Los botones, pestañas, campos y opciones de pantalla aparecen entre comillas angulares, por ejemplo: «Guardar».
- Las rutas de navegación se muestran separadas por flechas, por ejemplo: Configuración → Variables de entorno.
- Los comandos, rutas, variables y valores literales aparecen en formato de código, por ejemplo: `docker ps`.
- Los recuadros destacados resaltan información crítica:

> **Nota:** Información complementaria útil para comprender un ajuste o comportamiento.

> **Importante:** Condición obligatoria que debe cumplirse antes de ejecutar una acción.

> **Atención:** Advertencia sobre una acción destructiva, irreversible o de impacto relevante.

> **Consejo:** Recomendación práctica para diagnosticar u operar con mayor seguridad.

### 1.4 Estado actual del despliegue

<!-- guía: Indique si el sistema opera en un entorno provisional, de pruebas o de producción definitiva. Evidencia necesaria: lista delivery.environments de handover.yaml y verificación directa de accesibilidad de cada URL. -->

Tabla: Entornos de despliegue registrados
| Entorno | Componente o servicio | Dirección (URL) | Estado y observaciones |
|---|---|---|---|
| <Nombre del entorno, p. ej., Pruebas o Producción; copiar de delivery.environments en handover.yaml> | <Web, API, archivos u otro servicio> | <URL completa; verificar que responda con HTTPS válido> | <Provisional / Activo / Pendiente de contratar; indicar si admite datos reales o solo ficticios> |

> **Importante:** No almacene datos reales de operación en un entorno provisional o de pruebas. Verifique con el responsable de {{client.organization}} antes de habilitar el uso productivo.

### 1.5 Documentos relacionados

Tabla: Documentos relacionados del paquete de entrega
| Código | Documento | Versión | Relación |
|---|---|---|---|
| {{docs.manual-usuario.code}} | Manual de usuario | {{docs.manual-usuario.version}} | Uso diario del sistema por rol |
| {{docs.informe-verificacion.code}} | Informe de verificación funcional | {{docs.informe-verificacion.version}} | Alcance, pruebas y hallazgos verificados sobre el commit entregado |
| {{docs.acta-entrega.code}} | Acta de entrega y conformidad | {{docs.acta-entrega.version}} | Formalización de entregables, observaciones y conformidad |

## 2. Arquitectura del sistema

<!-- guía: Describa los componentes, puertos, almacenes de datos y flujo de tráfico del sistema para que el operador comprenda qué debe correr y qué depende de qué. Evidencia necesaria: archivos docker-compose, manifests de despliegue, configuración de proxy/red y código de arranque de cada servicio en el repositorio. -->

### 2.1 Componentes y puertos

Tabla: Componentes del sistema
| Componente | Tecnología y versión | Puerto interno / público | Función principal | Usuarios o servicios que lo consumen |
|---|---|---|---|---|
| <Nombre del componente, p. ej., API, web, worker, app móvil; revisar docker-compose y package.json/manifests> | <Tecnología y versión exacta fijada en el repositorio> | <Puerto interno y si expone puerto público> | <Responsabilidad del componente en una oración> | <Navegador, app móvil, cola interna u otros servicios> |

<!-- Opcional: agregue el diagrama de arquitectura con ![Arquitectura del sistema](assets/arquitectura.png) y agregue [[FIGURAS]] en 00-portada.md. -->

### 2.2 Almacenes de datos y persistencia

Tabla: Almacenes de datos y volúmenes persistentes
| Almacén | Motor y versión | Puerto interno | Volumen o ubicación persistente | Datos que conserva |
|---|---|---|---|---|
| <Base de datos principal, cola, caché u objeto S3; revisar volúmenes en docker-compose o IaC> | <Motor y versión exacta> | <Puerto interno en la red de servicios> | <Nombre del volumen Docker, bucket o ruta en disco> | <Qué se perdería si se borra este volumen> |

### 2.3 Flujo de tráfico y variantes de despliegue

Explique brevemente cómo viaja una petición desde el cliente (navegador o aplicación móvil) hasta la API, la base de datos, los workers y el almacenamiento de archivos:

- <Describa el punto de entrada público (proxy inverso, balanceador o CDN), la terminación TLS/HTTPS y qué servicios permanecen aislados en red interna; verificar en la configuración de proxy o Compose del repositorio.>
- <Si existen variantes de despliegue (por ejemplo, todo en un servidor frente a frontend alojado en un proveedor externo), resuma aquí qué variante está activa y qué cambia en DNS, variables y compilación.>

## 3. Requisitos del entorno

<!-- guía: Enumere los recursos de hardware, versiones de software, red, DNS y cuentas externas necesarias para desplegar y mantener el sistema. Evidencia necesaria: archivos Dockerfile, .nvmrc/engines, docker-compose, documentación técnica previa y mediciones de consumo del entorno de pruebas. -->

### 3.1 Hardware, sistema operativo y red

Tabla: Requisitos de servidor y red
| Recurso | Mínimo | Recomendado | Notas y verificación |
|---|---|---|---|
| Sistema operativo | <Distribución y versión mínima; verificar compatibilidad con el runtime y Docker> | <Versión LTS recomendada> | <Cómo verificar, p. ej., `cat /etc/os-release`> |
| CPU | <Número de vCPU mínimo> | <Número de vCPU recomendado> | <Indicar si la compilación de imágenes requiere más capacidad> |
| Memoria RAM | <GB mínimos> | <GB recomendados> | <Mencionar procesos intensivos como compilación, workers o PDF> |
| Almacenamiento en disco | <GB mínimos> | <GB recomendados según crecimiento> | <Considerar base de datos, adjuntos y copias locales> |
| Puertos abiertos | <Puertos de entrada, p. ej., 80 y 443; verificar proxy y firewall> | <Solo puertos necesarios + acceso SSH restringido> | <No exponer puertos de base de datos, caché ni consolas internas> |
| Sincronización horaria | NTP activo | NTP activo | <Indicar impacto si el reloj se desfasa, p. ej., JWT o URLs firmadas; verificar con `timedatectl`> |

### 3.2 Software y versiones requeridas

Tabla: Software requerido en servidor y equipo de administración
| Software | Versión mínima / probada | Propósito | Dónde y cómo verificar |
|---|---|---|---|
| <Runtime / motor de contenedores, p. ej., Docker Engine, Compose, Node.js, Python; revisar package.json/Dockerfile> | <Versión exacta o rango soportado en el repositorio> | <Ejecución de servicios o scripts de mantenimiento> | <Comando de verificación, p. ej., `docker --version`> |
| <Herramientas auxiliares, p. ej., cliente SSH, openssl, CLI de compilación móvil o nube> | <Versión probada> | <Administración, generación de secretos o compilación> | <Comando o comprobación esperada> |

### 3.3 Dominios, DNS y cuentas externas

Tabla: Dominios, registros DNS y cuentas necesarias
| Elemento | Propósito | Titular de la cuenta | Notas |
|---|---|---|---|
| <Dominio y registros DNS requeridos, p. ej., API, web, archivos; verificar variables de dominio> | <Enrutamiento público y emisión de certificados TLS> | <Debe quedar a nombre de {{client.organization}}> | <Tipo de registro (A, CNAME) y destino> |
| <Proveedor de servidor, repositorio Git, hosting web, correo SMTP, firma móvil u otros> | <Para qué se utiliza cada cuenta en el ciclo de despliegue y operación> | <{{client.organization}} o proveedor designado> | <Indicar si requiere verificación en dos pasos o custodia de claves de firma> |

> **Atención:** Las cuentas de infraestructura, dominios, repositorios y certificados de firma deben quedar bajo titularidad de **{{client.organization}}**, no de cuentas personales del equipo de desarrollo.
