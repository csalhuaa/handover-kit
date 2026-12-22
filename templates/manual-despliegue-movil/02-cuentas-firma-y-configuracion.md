## 3. Cuentas, firma y configuración

### 3.1 Cuentas y titulares

<!-- guía: Liste cada cuenta necesaria para publicar y operar la aplicación y quién es su titular hoy. Evidencia necesaria: proveedores de las dependencias y archivos de configuración; el titular lo confirma la persona. -->

[[CUENTAS]]

Tabla: Cuentas necesarias y titularidad
| Cuenta o servicio | Para qué se usa | Titular actual | Obligaciones (pago, verificación, cuotas) |
|---|---|---|---|
| <Tienda de aplicaciones, si se publica en una> | <Publicar y actualizar la aplicación> | <Organización o persona titular> | <Pago de registro, datos de verificación> |
| <Cada servicio externo de la sección 2> | <Función que habilita> | <Organización o persona titular> | <Plan contratado, límites y medio de pago> |
| <Repositorio del código> | <Obtener la versión a compilar> | <Organización o persona titular> | <Accesos> |

> **Atención:** Las cuentas de las que depende la aplicación deben quedar a nombre de **{{client.organization}}**, no de cuentas personales del equipo de desarrollo.

### 3.2 Clave de firma y custodia

<!-- guía: Explique con qué clave se firma la versión que se publica, quién la guarda y qué ocurre si se pierde. Evidencia necesaria: configuración de firma del archivo de compilación (sin copiar valores) y confirmación de la persona sobre la custodia. -->

Tabla: Clave de firma
| Aspecto | Detalle |
|---|---|
| Archivo de claves | <Dónde se guarda; nunca dentro del repositorio> |
| Alias y contraseñas | <En qué gestor de contraseñas están; no escriba los valores> |
| Responsable de la custodia | <Cargo o persona en {{client.organization}}> |
| Copia de respaldo | <Dónde está la segunda copia> |
| Huella del certificado | <Cómo obtenerla y en qué servicios externos está registrada> |

> **Atención:** Android solo acepta una actualización firmada con la misma clave que la versión instalada. Si la clave se pierde, los usuarios no podrán actualizar, salvo que el servicio de publicación permita restablecerla.

### 3.3 Valores de configuración

<!-- guía: Liste cada valor que hay que definir para compilar (claves de API, identificadores, archivos de configuración de servicios) y el archivo exacto donde se coloca. Nunca escriba los valores. Evidencia necesaria: archivos de ejemplo, archivo de compilación y código que los lee. -->

Tabla: Valores de configuración
| Valor | Dónde se coloca | Quién lo entrega | Secreto | Qué ocurre si falta |
|---|---|---|---|---|
| <Nombre de la clave o archivo> | <Ruta y propiedad exactas> | <Cuenta o servicio de donde se obtiene> | <Sí / No> | <Fallo que se observa> |

> **Importante:** Los valores reales se guardan en un gestor de contraseñas. No los incluya en este documento ni en el repositorio.
