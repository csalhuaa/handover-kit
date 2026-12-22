## 5. Primer despliegue

<!-- guía: Proporcione los pasos reproducibles para desplegar el sistema desde cero en un servidor limpio y comprobar que responde correctamente. Evidencia necesaria: archivos docker-compose/IaC, scripts de migración y pruebas reales de despliegue sobre el commit entregado. -->

### 5.1 Preparación del servidor y DNS

**Quién:** Administrador de infraestructura o responsable técnico de {{client.organization}}.

**Antes de empezar:** Cuente con el servidor aprovisionado conforme a la sección 3, acceso SSH con privilegios de administración, acceso al panel DNS del dominio y acceso de lectura al repositorio.

**Pasos:**

1. <Conéctese por SSH al servidor y verifique la sincronización horaria y la versión del sistema operativo y de contenedores.>
2. <Configure los registros DNS (A o CNAME) requeridos para cada servicio público y verifique que resuelvan a la IP esperada.>
3. <Instale o verifique la plataforma de despliegue (p. ej., panel de contenedores, Docker Compose u orquestador) y clone el repositorio en la ruta operativa del servidor en la rama {{source.branch}} y commit {{source.commitShort}}.>

**Resultado:** El servidor está accesible, los nombres DNS resuelven correctamente y los archivos de despliegue están disponibles en la ruta esperada.

**Si algo falla:** Si el DNS no resuelve, espere la propagación y vuelva a consultar antes de emitir certificados TLS. Si el acceso SSH o el panel no abren, revise las reglas de cortafuegos del proveedor.

### 5.2 Configuración y despliegue de servicios

**Quién:** Administrador de infraestructura.

**Antes de empezar:** Complete la preparación de la sección 5.1 y tenga todos los valores de la sección 4 preparados en el gestor de contraseñas.

**Pasos:**

1. <Cree el proyecto o servicio en la plataforma de despliegue apuntando al archivo de configuración exacto del repositorio (especifique ruta del Compose o manifiesto).>
2. <Cargue todas las variables obligatorias de la sección 4.1 sin dejar valores por defecto inseguros.>
3. <Ejecute el despliegue inicial y supervise la construcción de imágenes, la salud de los almacenes de datos y el arranque de cada servicio.>

**Resultado:** Todos los servicios de larga duración aparecen activos y saludables (*healthy*), y los trabajos de inicialización de un solo uso terminan con código de salida `0`.

**Si algo falla:** Revise el registro del despliegue y del servicio que falló. Consulte la sección 11 para causas frecuentes (variables faltantes, conflictos de puertos, rutas de proxy o permisos).

### 5.3 Ejecución de migraciones de base de datos

<!-- guía: [[MIGRACIONES]] lista los archivos de migración encontrados en el repositorio con su número literal y su orden. No infiere qué hace cada una: explique en los pasos cómo se aplican y cuál es la última. Un número marcado como ambiguo es una numeración duplicada: verifíquela en el repositorio. -->

[[MIGRACIONES]]

**Quién:** Administrador de infraestructura o responsable técnico.

**Antes de empezar:** El servicio de base de datos debe estar activo y saludable, y las variables de conexión deben estar configuradas.

**Pasos:**

1. <Indique si las migraciones corren automáticamente durante el despliegue o se ejecutan con un comando explícito; incluya el comando exacto del repositorio.>
2. <Verifique en el registro de salida que todas las migraciones finalizaron sin errores y confirme la última migración aplicada consultando la tabla o esquema correspondiente.>

**Resultado:** El esquema de base de datos está completo y coincide con el commit {{source.commitShort}}.

**Si algo falla:** Detenga el arranque de la aplicación si una migración falló. No modifique el esquema manualmente en producción; registre el mensaje de error exacto y escale según la sección 12.2.

> **Atención:** Nunca ejecute comandos destructivos de reversión de migraciones (como `down` o `reset`) sobre una base de datos con información real.

### 5.4 Verificación posterior al despliegue

**Quién:** Administrador de infraestructura.

**Antes de empezar:** Complete el despliegue y las migraciones de las secciones 5.2 y 5.3.

**Pasos:**

1. <Compruebe el estado de cada contenedor o servicio con el comando de inspección del entorno.>
2. <Verifique por HTTP/HTTPS la respuesta del endpoint de salud de la API, la redirección de HTTP a HTTPS, el acceso a la interfaz web y la disponibilidad del almacenamiento de archivos.>
3. <Si aplica una aplicación cliente (web externa o móvil), confirme que se compiló con la URL final de la API y que supera una prueba de acceso básica.>

**Resultado:** Todos los servicios responden con los códigos HTTP esperados, los certificados TLS son válidos y no aparecen errores críticos en los registros.

**Si algo falla:** Si aparece un error 404 del proxy, un aviso de certificado o un fallo de CORS, revise el DNS, los puertos 80/443 y las variables de origen en la sección 11.

## 6. Puesta en marcha y datos iniciales

<!-- guía: Detalle cómo dejar el sistema listo para el primer uso real sin mezclar datos ficticios de demostración con producción. Evidencia necesaria: scripts de seed/creación de usuario administrador, pantallas de configuración inicial del sistema y manual de usuario. -->

### 6.1 Carga de datos iniciales

**Quién:** Administrador de infraestructura o responsable funcional autorizado.

**Antes de empezar:** Confirme si el entorno es de **producción** o de **pruebas**, y verifique que el despliegue de la sección 5 esté operativo.

**Pasos:**

1. <Para **producción**: indique exactamente qué catálogos mínimos o semillas seguras se cargan (o aclare si el sistema arranca vacío) y ejecute el script correspondiente.>
2. <Para **pruebas**: indique el comando de carga de datos ficticios (seed) y las protecciones que impiden ejecutarlo cuando el entorno es productivo.>

**Resultado:** El entorno contiene únicamente los datos iniciales que corresponden a su propósito (producción sin datos ficticios; pruebas con datos de ensayo).

**Si algo falla:** Si el script se niega a correr por protección de entorno, no fuerce la variable en producción; verifique el valor de `NODE_ENV` o equivalente y las variables de conexión.

> **Atención:** Nunca ejecute scripts de demostración ni cargue usuarios con contraseñas conocidas en un entorno de producción.

### 6.2 Creación del primer usuario administrador

**Quién:** Administrador de infraestructura.

**Antes de empezar:** Disponga de los datos personales/identificativos del primer administrador designado por **{{client.organization}}** y de un canal seguro para entregar sus credenciales.

**Pasos:**

1. <Ejecute el script o comando oficial del repositorio para crear el primer usuario administrador (indique la ruta exacta y las opciones obligatorias).>
2. <Ingrese una contraseña robusta cuando el script la solicite sin pasarla como argumento en línea de comandos.>
3. <Pruebe el inicio de sesión en la interfaz principal y confirme que el usuario accede a los módulos de administración.>

**Resultado:** El primer administrador inicia sesión correctamente y puede crear las cuentas restantes desde la interfaz del sistema.

**Si algo falla:** Verifique que el comando se ejecute dentro del contenedor o entorno correcto, que los argumentos obligatorios estén completos y que la contraseña cumpla la política mínima.

### 6.3 Configuración inicial en la aplicación

**Quién:** Primer administrador de {{client.organization}}.

**Antes de empezar:** Cuente con los datos institucionales, parámetros operativos, plantillas o archivos legales requeridos por el sistema.

<!-- si-existe: manual-usuario -->
El detalle de cada pantalla está en el Manual de usuario ({{docs.manual-usuario.code}}, versión {{docs.manual-usuario.version}}).
<!-- fin-si -->

**Pasos:**

1. <Complete los datos de la organización, parámetros globales y documentos adjuntos obligatorios en el módulo de administración.>
2. <Registre a los usuarios operativos iniciales y solicite el cambio de contraseña en su primer ingreso.>
3. <Ejecute una prueba de punta a punta con datos claramente identificados como prueba para confirmar que los flujos principales y salidas (PDF, correos, sincronización) funcionan correctamente.>

**Resultado:** El sistema queda configurado con la identidad real de la organización y una prueba integral de humo finaliza sin errores.

**Si algo falla:** Si los documentos o correos salen con datos faltantes o errores de envío, revise la configuración cargada en la aplicación y los registros del servicio correspondiente (sección 7.2).

### 6.4 Lista de verificación de puesta en marcha

Tabla: Lista de verificación antes de abrir el sistema a usuarios finales
| Punto de control | Referencia | Estado |
|---|---|---|
| Dominio y certificados HTTPS válidos en todos los servicios públicos | Sección 5.4 | <Sí / No> |
| Secretos definitivos generados y resguardados en gestor de contraseñas | Sección 4.3 | <Sí / No> |
| Primer administrador creado con acceso individual verificado | Sección 6.2 | <Sí / No> |
| Datos institucionales y parámetros base cargados en la aplicación | Sección 6.3 | <Sí / No> |
| Datos ficticios de prueba ausentes en producción | Sección 6.1 | <Sí / No> |
| Respaldo automático programado y restauración probada | Sección 8 | <Sí / No> |
| Monitoreo básico y contactos de escalamiento confirmados | Sección 9 | <Sí / No> |
