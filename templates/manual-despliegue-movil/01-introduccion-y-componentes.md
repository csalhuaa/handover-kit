## 1. Introducción y alcance

<!-- guía: Presente el propósito del manual, qué cubre y qué no, y los documentos relacionados. Esta variante es para una aplicación móvil sin servidor propio. Evidencia necesaria: alcance acordado con el cliente, módulo de la aplicación en el repositorio y códigos/versiones del resto del paquete. -->

### 1.1 Propósito y alcance

Este manual describe cómo compilar, firmar, publicar, instalar, actualizar y mantener la aplicación móvil **{{product.name}}** (versión {{product.version}}, rama {{source.branch}}, commit {{source.commitShort}}) para **{{client.organization}}**.

Tabla: Alcance del manual
| Incluye | No incluye |
|---|---|
| <Aplicación móvil, compilación, firma, publicación, configuración y servicios externos que usa; verificar en el repositorio> | <Temas fuera de alcance, p. ej., desarrollo de funcionalidades, uso diario (ver el manual de usuario) o contratación comercial de proveedores> |

### 1.2 Audiencia

Está dirigido a la persona técnica de **{{client.organization}}** que compilará, publicará y mantendrá la aplicación. Se asume familiaridad con la terminal y con las herramientas de desarrollo móvil.

### 1.3 Convenciones de este manual

- Los botones, pestañas, campos y opciones de pantalla aparecen entre comillas angulares, por ejemplo: «Publicar».
- Los comandos, rutas, variables y valores literales aparecen en formato de código.
- Los recuadros destacados resaltan información crítica:

> **Importante:** Condición obligatoria que debe cumplirse antes de ejecutar una acción.

> **Atención:** Advertencia sobre una acción irreversible o de impacto relevante.

### 1.4 Destino de la entrega

[[DESTINO]]

### 1.5 Documentos relacionados

[[DOCUMENTOS]]

## 2. Componentes y servicios externos

<!-- guía: Describa de qué se compone la aplicación y de qué depende para funcionar. Evidencia necesaria: archivos de compilación (Gradle u otros), manifiesto de la aplicación, SDK declarados como dependencias y llamadas de red del código. -->

### 2.1 Componentes

Tabla: Componentes de la aplicación y servicios que usa
| Componente o servicio | Versión | Función | Qué deja de funcionar sin él |
|---|---|---|---|
| <Aplicación móvil; identificador del paquete y versiones mínima y objetivo del sistema, tomadas del archivo de compilación> | <Versión> | <Responsabilidad> | <Alcance del fallo> |
| <Cada servicio externo: autenticación, base de datos en la nube, mapas, notificaciones, analítica; verificar en las dependencias y en el código> | <Versión del SDK> | <Para qué se usa> | <Funciones afectadas> |

### 2.2 Dónde quedan los datos

- <Indique qué datos guarda el teléfono y cuáles un servicio externo, y qué ocurre sin conexión; verificar en el código de almacenamiento y red.>
