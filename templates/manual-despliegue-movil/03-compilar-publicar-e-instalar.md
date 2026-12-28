## 4. Compilar la versión de entrega

<!-- guía: Pasos para generar desde cero el archivo que se publica, ejecutados sobre el commit entregado. Evidencia necesaria: archivos de compilación y la salida real de la compilación. -->

Tabla: Herramientas necesarias para compilar
| Herramienta | Versión probada | Cómo verificar |
|---|---|---|
| <JDK, SDK de la plataforma, sistema de compilación; tomar las versiones del repositorio> | <Versión> | <Comando> |

**Quién:** Persona técnica responsable de la aplicación.

**Antes de empezar:** Tenga las herramientas de la tabla, los valores de la sección 3.3 y la clave de firma de la sección 3.2.

**Pasos:**

1. <Obtenga el código en la rama {{source.branch}} y commit {{source.commitShort}}.>
2. <Coloque los valores de configuración y los datos de firma donde indica la sección 3.3.>
3. <Ejecute el comando exacto de compilación de la versión de entrega (archivo para instalar o paquete para la tienda).>
4. <Compruebe la firma, el identificador y la versión del archivo generado con el comando correspondiente.>

**Resultado:** <Ruta del archivo generado, firmado con la clave de la sección 3.2 y con la versión {{product.version}}.>

**Si algo falla:** <Mensajes de error observados y su corrección.>

## 5. Publicar

<!-- guía: Describa el canal real de distribución: tienda de aplicaciones o entrega directa del archivo de instalación. Documente solo el que se use. -->

**Quién:** <Persona autorizada en la cuenta de publicación o responsable de la distribución.>

**Antes de empezar:** Tenga el archivo de la sección 4 y el número de versión mayor que el publicado.

**Pasos:**

1. <Si se publica en una tienda: cree la versión, suba el paquete, complete las notas y la ficha, y envíe a revisión. Si se entrega el archivo directamente: indique dónde se publica, cómo se comprueba su integridad y quién lo recibe.>

**Resultado:** <Los usuarios previstos pueden obtener la versión nueva.>

**Si algo falla:** <Rechazo de la tienda, archivo dañado o permisos de la cuenta.>

## 6. Instalar y actualizar

<!-- guía: Pruebe la instalación limpia y la actualización sobre una versión ya instalada con datos. Evidencia necesaria: ejecución en un dispositivo o emulador. -->

**Quién:** Usuario final o soporte de {{client.organization}}.

**Antes de empezar:** <Versión mínima del sistema del teléfono y permisos necesarios para instalar.>

**Pasos:**

1. <Instalación limpia: desde la tienda o abriendo el archivo entregado.>
2. <Actualización sobre la versión instalada: cómo hacerla sin desinstalar, para conservar los datos del teléfono.>

**Resultado:** La aplicación muestra la versión {{product.version}} y conserva la sesión y los datos anteriores.

**Si algo falla:** <Una firma distinta o un número de versión menor impiden actualizar; indique qué hacer y qué datos se perderían al desinstalar.>

## 7. Prueba de humo

<!-- guía: Las pocas comprobaciones que confirman que la versión publicada funciona con los servicios reales. Evidencia necesaria: ejecución real sobre el archivo publicado. -->

Tabla: Comprobaciones después de publicar
| Comprobación | Resultado esperado |
|---|---|
| <Abrir la aplicación en un teléfono con instalación limpia> | <Pantalla inicial sin errores> |
| <Iniciar sesión, si aplica> | <Acceso correcto> |
| <Flujo principal que usa cada servicio externo (mapas, datos, notificaciones)> | <Respuesta correcta> |
