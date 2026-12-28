# Manual de Usuario
# {{product.name}}

[[TOC]]

## Índice de figuras

[[FIGURAS]]

## Índice de tablas

[[TABLAS]]

## 1. Introducción

### 1.1 Propósito

Este manual guía a los usuarios en el uso diario del sistema, describiendo sus funciones principales, flujos de trabajo y la resolución de problemas frecuentes.

### 1.2 Alcance

Este documento cubre la operación de la aplicación desde la interfaz de usuario para los roles configurados. No cubre la instalación, administración de servidores ni mantenimiento de base de datos.

### 1.3 A quién va dirigido

Está dirigido a las personas que operan el sistema en su trabajo habitual, así como a quienes administran usuarios y parámetros operativos.

### 1.4 Cómo está organizado

El manual parte de una visión general del sistema y las tareas comunes a todos los usuarios, continúa con las funciones específicas por rol y concluye con mensajes del sistema, soporte técnico y glosario.

### 1.5 Convenciones de este manual

<!-- guía: si la entrega incluye una aplicación móvil, el manual la cubre o la sección 1.2 dice expresamente que queda fuera de alcance. Indique los roles que existen en un solo cliente (web o móvil). -->

- Las capturas de pantalla usan datos de prueba: las cifras, nombres y fechas que aparecen en ellas son ejemplos y no corresponden a información real.

- Los botones, pestañas, campos y opciones de pantalla aparecen entre comillas angulares, por ejemplo: «Guardar».
- Las rutas de navegación se muestran separadas por flechas, por ejemplo: Inicio → Configuración → Usuarios.
- Los valores literales, comandos o códigos se muestran en formato de código, por ejemplo: `CTRL+S`.
- Los recuadros destacados resaltan información clave:

> **Nota:** Información complementaria útil para comprender una pantalla o regla.

> **Importante:** Condición obligatoria que debe cumplirse antes de ejecutar una acción.

> **Atención:** Advertencia sobre una acción irreversible o de impacto relevante.

> **Consejo:** Recomendación práctica para trabajar con mayor rapidez.

### 1.6 Documentos relacionados

[[DOCUMENTOS]]

## 2. Visión general

### 2.1 Qué necesita para empezar

- Un navegador web actualizado (Chrome, Edge o Firefox).
- Acceso a la dirección web del sistema proporcionada por su organización.
- Una cuenta de usuario activa con el rol asignado.

### 2.2 Flujo principal del negocio

Describa brevemente el ciclo de trabajo que el sistema resuelve de principio a fin y cómo interactúan los distintos roles en cada etapa.

<!-- guía: si el proceso pasa por más de un rol, dibuje «quién hace qué» y ponga debajo la misma lista en texto (formato del archivo: handover guide user-flows). Con un solo rol basta una lista corta de etapas o un recorrido.

![Cómo se atiende un pedido, de principio a fin](diagramas/proceso-pedido.flujo.yaml)

[[FLUJO diagramas/proceso-pedido.flujo.yaml]]
-->

### 2.3 Roles del sistema

Tabla: Roles y responsabilidades principales
| Rol | Descripción |
|---|---|
| Administrador | Gestiona cuentas, parámetros generales y supervisión del sistema |
| Usuario | Ejecuta las operaciones diarias según los permisos asignados |

### 2.4 Cómo obtener una cuenta

Solicite la creación de su cuenta al administrador del sistema o a la mesa de ayuda de su organización. Al recibir sus credenciales iniciales, cambie la contraseña en el primer ingreso.

<!-- opcional: tabla de acceso rápido; una fila por tarea frecuente, con el apartado exacto -->
### 2.5 Quiero… / Vaya a…

Tabla: Acceso rápido a las tareas frecuentes
| Quiero… | Vaya a… |
|---|---|
| <Ej.: registrar un nuevo caso> | <Apartado con el procedimiento> |

### 2.6 Partes de la pantalla

Describa la barra superior, el menú lateral de navegación, el área principal de trabajo y la zona de notificaciones.

<!-- Ejemplo de captura: ![Pantalla principal del sistema](assets/general-pantalla-principal.png) -->

## 3. Tareas comunes

### 3.1 Acceso y cierre de sesión

#### 3.1.1 Iniciar sesión en el sistema

**Quién:** Todos los usuarios con cuenta activa.

**Antes de empezar:** Cuente con la dirección web del sistema y sus credenciales (usuario y contraseña).

**Pasos:**

1. Abra la dirección web del sistema en su navegador.
2. Ingrese su usuario en el campo «Usuario».
3. Ingrese su contraseña en el campo «Contraseña».
4. Haga clic en «Ingresar».

**Resultado:** El sistema muestra la pantalla principal correspondiente a su rol y su nombre en la esquina superior derecha.

**Si algo falla:** Si aparece un mensaje de credenciales inválidas, verifique mayúsculas y minúsculas. Si olvidó su contraseña o su cuenta está bloqueada, consulte la sección de problemas frecuentes o contacte a soporte técnico.

<!-- opcional: incluya este capítulo si el sistema gira en torno a un flujo central de negocio -->
## 4. Flujo central del negocio

### 4.1 Etapas del proceso

Describa aquí los pasos del proceso principal del negocio que atraviesa varios módulos o roles.

<!-- opcional: obligatorio si el sistema tiene más de un rol -->
## 5. Guía por rol

### 5.1 Administrador

Documente aquí las tareas exclusivas del rol Administrador, sin repetir las tareas comunes.

<!-- guía: cada rol abre con el recorrido de su objetivo principal (pantallas reales, en orden) y sigue con sus procedimientos.

![Recorrido del vendedor para registrar un pedido](diagramas/recorrido-vendedor.flujo.yaml)
-->

<!-- opcional: incluya este capítulo para documentar validaciones y reglas de negocio -->
## 6. Reglas del sistema

### 6.1 Validaciones generales

Describa las reglas que el sistema exige automáticamente (por ejemplo, campos obligatorios, estados permitidos o límites de archivo).

<!-- opcional: obligatorio si el sistema tiene más de un rol -->
<!-- opcional: incluya esta sección si el sistema genera PDF, correos u otros documentos; explique cada campo y cómo verificar su autenticidad. Use la línea «Tipo: consulta» bajo el título de un procedimiento que solo consulta datos (lleva solo Pasos y Resultado, sin «Si algo falla» inventado). -->
### 6.2 Cómo leer los documentos que genera el sistema

Describa cada documento generado (por ejemplo, un PDF): qué contiene, qué significa cada sección o campo y cómo comprobar que es auténtico.

<!-- opcional: incluya esta sección si hay acciones que no se pueden revertir (anular, cerrar, eliminar, enviar); liste cada una y qué hacer antes de ejecutarla -->
### 6.3 Acciones que no se pueden deshacer

> **Atención:** Estas acciones no se pueden revertir una vez confirmadas.

Tabla: Acciones irreversibles
| Acción | Qué ocurre | Qué verificar antes |
|---|---|---|
| <Ej.: cerrar un expediente> | <Efecto permanente> | <Comprobación previa> |

<!-- opcional: incluya esta sección para evitar falsas expectativas; solo lo que realmente no hace el sistema, verificado con el código y la aplicación -->
### 6.4 Lo que el sistema no hace

- <Ej.: no envía notificaciones por correo; las alertas solo se ven dentro de la aplicación.>

## 7. Permisos por rol

Tabla: Matriz de permisos por rol
| Módulo / Acción | Administrador | Usuario |
|---|---|---|
| Iniciar sesión y ver panel principal | Sí | Sí |
| Consultar registros propios | Sí | Sí |
| Administrar usuarios y configuración | Sí | No |

## 8. Problemas frecuentes y mensajes del sistema

Tabla: Problemas frecuentes y soluciones
| Mensaje o situación | Causa probable | Qué hacer |
|---|---|---|
| Credenciales inválidas | Usuario o contraseña incorrectos | Verifique sus datos e intente nuevamente; si persiste, solicite restablecimiento |
| Acceso denegado | Su rol no tiene permiso para esa pantalla | Verifique con el administrador si corresponde asignar el permiso |
| Sesión expirada | Inactividad prolongada | Vuelva a iniciar sesión para continuar trabajando |

## 9. Soporte técnico

### 9.1 Canales de atención

[[SOPORTE canales]]

### 9.2 Información útil al reportar un incidente

- Usuario afectado y rol con el que ingresó.
- Fecha, hora y pantalla exacta donde ocurrió el problema.
- Mensaje de error mostrado y captura de pantalla si es posible.

## 10. Glosario

Tabla: Glosario de términos
| Término | Definición |
|---|---|
| Rol | Perfil de acceso que determina qué módulos y acciones puede ejecutar una persona |
| Sesión | Periodo de tiempo autenticado desde que el usuario ingresa hasta que cierra sesión o expira por inactividad |

<!-- opcional: incluya este capítulo para manuales extensos -->
## Anexo A. Índice alfabético

- **Contraseña:** véase *Iniciar sesión en el sistema* y *Problemas frecuentes y mensajes del sistema*.
- **Permisos:** véase *Permisos por rol*.
- **Rol:** véase *Visión general* y *Glosario*.

## Historial de versiones

Tabla: Historial de versiones del documento
| Versión | Fecha | Autor | Descripción de cambios |
|---|---|---|---|
| 1.0 | 2026-01-01 | Equipo de entrega | Versión inicial del manual de usuario |
