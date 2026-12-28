# Guías rápidas por rol
# {{product.name}}

[[TOC]]

## 1. Cómo usar estas guías

<!-- guía: Este documento reúne una guía breve (1 a 2 páginas) por cada rol del sistema. El catálogo aplica chapterPageBreak: true para que cada guía comience en una página nueva y pueda imprimirse o compartirse por separado. No escriba números de página fijos: use anclas internas (#rol-n) y referencias por título/ancla al manual de usuario ({{docs.manual-usuario.code}}). Nota: las variables docs.manual-usuario.* requieren que manual-usuario exista en documents: en handover.yaml. -->

Este documento agrupa guías de referencia rápida para **{{product.name}}**, versión {{product.version}}, preparadas para **{{client.organization}}**. Cada guía ocupa una o dos páginas y comienza en una página independiente para que usted pueda imprimirla o compartirla por rol.

<!-- si-existe: manual-usuario -->
Estas guías no reemplazan al Manual de usuario ({{docs.manual-usuario.code}}, versión {{docs.manual-usuario.version}}): resumen las tareas más frecuentes y remiten a su apartado y ancla correspondiente para la explicación completa.
<!-- si-no -->
Estas guías resumen las tareas más frecuentes de cada rol.
<!-- fin-si -->

Tabla: Guías rápidas incluidas
| Guía | Destinatario | Interfaz principal |
|---|---|---|
| [Guía del rol 1](#rol-1) | <Descripción breve del perfil operativo> | <Web / aplicación móvil> |
| [Guía del rol 2](#rol-2) | <Descripción breve del perfil supervisor o administrador> | <Web / aplicación móvil> |

Convenciones utilizadas:

- Los botones, pestañas y campos aparecen entre comillas angulares, por ejemplo: «Guardar».
- Las rutas de navegación se muestran con flechas, por ejemplo: Menú → Módulo → Acción.
- En la interfaz web se indica «pulse» y en dispositivos móviles «toque».
- Las capturas emplean datos ficticios.

## 2. <Rol 1: nombre del rol> {#rol-1}

<!-- guía: si el manual de usuario tiene el recorrido de este rol, puede reutilizarlo sin copiarlo: ![Recorrido del rol](../manual-usuario/diagramas/recorrido-rol.flujo.yaml) -->

<!-- guía: Mantenga esta guía entre 1 y 2 páginas. Incluya únicamente las 5 a 8 tareas más frecuentes de este rol en pasos cortos numerados, con una figura real por tarea (descomente las líneas de imagen cuando existan en assets/ y agregue [[FIGURAS]] tras [[TOC]] si desea índice de figuras). Para «Dónde encontrar más», cite {{docs.manual-usuario.code}} por título y ancla del manual, nunca por número de página. -->

### 2.1 Qué hace este rol

<Describa en dos o tres oraciones qué objetivo cumple este rol, en qué interfaz trabaja (web o aplicación móvil) y qué acciones principales realiza en el día a día.>

> **Atención:** <Incluya aquí la advertencia operativa más importante de este rol, por ejemplo, no cerrar sesión con datos pendientes sin enviar o no compartir credenciales.>

### 2.2 Tareas frecuentes

#### 2.2.1 <Tarea frecuente 1: ingresar al sistema>

1. <Abra la dirección web o aplicación del sistema.>
2. <Escriba su usuario y contraseña en los campos correspondientes.>
3. <Pulse «Ingresar» y confirme que ve la vista principal de su rol.>

<!-- Figura: ![Pantalla de inicio de sesión y vista principal del rol 1](assets/rol1-tarea-01.png) -->

<!-- si-existe: manual-usuario -->
Dónde encontrar más: {{docs.manual-usuario.code}}, <apartado, con la variable ref:manual-usuario#ancla entre llaves dobles>.
<!-- fin-si -->

#### 2.2.2 <Tarea frecuente 2>

1. <Navegue a la opción correspondiente desde el menú principal.>
2. <Ubique el registro o seleccione la acción principal.>
3. <Verifique el estado mostrado en pantalla.>

<!-- Figura: ![Descripción de la captura de la tarea 2](assets/rol1-tarea-02.png) -->

<!-- si-existe: manual-usuario -->
Dónde encontrar más: {{docs.manual-usuario.code}}, <apartado, con la variable ref:manual-usuario#ancla entre llaves dobles>.
<!-- fin-si -->

#### 2.2.3 <Tarea frecuente 3>

1. <Complete los campos obligatorios del formulario o paso.>
2. <Adjunte la evidencia requerida, si aplica.>
3. <Guarde los cambios y confirme el aviso de éxito.>

<!-- Figura: ![Descripción de la captura de la tarea 3](assets/rol1-tarea-03.png) -->

<!-- si-existe: manual-usuario -->
Dónde encontrar más: {{docs.manual-usuario.code}}, <apartado, con la variable ref:manual-usuario#ancla entre llaves dobles>.
<!-- fin-si -->

#### 2.2.4 <Tarea frecuente 4>

1. <Abra el registro en curso o pendiente.>
2. <Revise los datos obligatorios antes de continuar.>
3. <Confirme la acción principal y compruebe el nuevo estado.>

<!-- Figura: ![Descripción de la captura de la tarea 4](assets/rol1-tarea-04.png) -->

<!-- si-existe: manual-usuario -->
Dónde encontrar más: {{docs.manual-usuario.code}}, <apartado, con la variable ref:manual-usuario#ancla entre llaves dobles>.
<!-- fin-si -->

#### 2.2.5 <Tarea frecuente 5>

1. <Consulte la bandeja de estados o alertas de su rol.>
2. <Filtre por fecha, estado o palabra clave.>
3. <Abra el detalle del elemento o descargue el comprobante correspondiente.>

<!-- Figura: ![Descripción de la captura de la tarea 5](assets/rol1-tarea-05.png) -->

<!-- si-existe: manual-usuario -->
Dónde encontrar más: {{docs.manual-usuario.code}}, <apartado, con la variable ref:manual-usuario#ancla entre llaves dobles>.
<!-- fin-si -->

### 2.3 A quién acudir

Si necesita restablecer su acceso, resolver una duda operativa o reportar un error repetitivo, comuníquese con el contacto de la tabla siguiente indicando su usuario, la pantalla afectada y el mensaje exacto (nunca envíe su contraseña):

[[SOPORTE canales]]

## 3. <Rol 2: nombre del rol> {#rol-2}

<!-- guía: Patrón repetible: duplique este capítulo (## 4. <Rol 3> {#rol-3}, etc.) para cada rol adicional del sistema y agregue su fila con enlace de ancla en la tabla de la sección 1. Mantenga 5 a 8 tareas frecuentes por rol, una figura por tarea y referencias por ancla a {{docs.manual-usuario.code}}, sin números de página. -->

### 3.1 Qué hace este rol

<Describa en dos o tres oraciones qué responsabilidades exclusivas tiene este rol (por ejemplo, revisión, aprobación, configuración o administración de cuentas) y qué interfaz utiliza.>

> **Atención:** <Incluya aquí la advertencia crítica de este rol, por ejemplo, acciones irreversibles o mantener al menos dos cuentas administradoras activas.>

### 3.2 Tareas frecuentes

#### 3.2.1 <Tarea frecuente 1>

1. <Abra el módulo correspondiente desde el menú principal.>
2. <Seleccione los filtros o la bandeja de pendientes.>
3. <Abra el registro que requiere revisión o gestión.>

<!-- Figura: ![Descripción de la captura de la tarea 1 del rol 2](assets/rol2-tarea-01.png) -->

<!-- si-existe: manual-usuario -->
Dónde encontrar más: {{docs.manual-usuario.code}}, <apartado, con la variable ref:manual-usuario#ancla entre llaves dobles>.
<!-- fin-si -->

#### 3.2.2 <Tarea frecuente 2>

1. <Verifique la información, adjuntos o historial del registro.>
2. <Pulse la acción de aprobación, registro o actualización.>
3. <Confirme en el cuadro de diálogo.>

<!-- Figura: ![Descripción de la captura de la tarea 2 del rol 2](assets/rol2-tarea-02.png) -->

<!-- si-existe: manual-usuario -->
Dónde encontrar más: {{docs.manual-usuario.code}}, <apartado, con la variable ref:manual-usuario#ancla entre llaves dobles>.
<!-- fin-si -->

#### 3.2.3 <Tarea frecuente 3>

1. <Pulse la opción de observación, rechazo o ajuste.>
2. <Escriba el motivo claro y concreto de la corrección solicitada.>
3. <Confirme el envío para que el usuario responsable pueda atenderlo.>

<!-- Figura: ![Descripción de la captura de la tarea 3 del rol 2](assets/rol2-tarea-03.png) -->

<!-- si-existe: manual-usuario -->
Dónde encontrar más: {{docs.manual-usuario.code}}, <apartado, con la variable ref:manual-usuario#ancla entre llaves dobles>.
<!-- fin-si -->

#### 3.2.4 <Tarea frecuente 4>

1. <Acceda a la sección de configuración, catálogos o usuarios.>
2. <Cree o edite el elemento requerido verificando sus campos obligatorios.>
3. <Guarde y compruebe que el cambio esté disponible.>

<!-- Figura: ![Descripción de la captura de la tarea 4 del rol 2](assets/rol2-tarea-04.png) -->

<!-- si-existe: manual-usuario -->
Dónde encontrar más: {{docs.manual-usuario.code}}, <apartado, con la variable ref:manual-usuario#ancla entre llaves dobles>.
<!-- fin-si -->

#### 3.2.5 <Tarea frecuente 5>

1. <Abra la vista de reportes, auditoría o exportaciones.>
2. <Defina el rango de fechas o criterios de búsqueda.>
3. <Genere o descargue el documento para su archivo o entrega.>

<!-- Figura: ![Descripción de la captura de la tarea 5 del rol 2](assets/rol2-tarea-05.png) -->

<!-- si-existe: manual-usuario -->
Dónde encontrar más: {{docs.manual-usuario.code}}, <apartado, con la variable ref:manual-usuario#ancla entre llaves dobles>.
<!-- fin-si -->

### 3.3 A quién acudir

Para decisiones funcionales, gestión de accesos o incidencias técnicas, comuníquese con el contacto de soporte (indique el usuario, el módulo y el mensaje mostrado, nunca envíe su contraseña):

[[SOPORTE canales]]

## Historial de versiones

<!-- guía: Registre cada revisión del documento. La versión vigente debe coincidir con handover.yaml. -->

Tabla: Historial de versiones del documento
| Versión | Fecha | Autor | Descripción de cambios |
|---|---|---|---|
| {{doc.version}} | {{dates.delivery}} | {{provider.name}} | Versión inicial de las guías rápidas por rol para {{product.name}} v{{product.version}} |
