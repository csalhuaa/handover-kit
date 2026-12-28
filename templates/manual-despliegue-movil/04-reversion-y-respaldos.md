## 8. Revertir una versión

<!-- guía: Explique cómo volver atrás cuando una versión publicada falla. Android no instala un número de versión menor sobre uno mayor sin desinstalar. -->

**Quién:** Persona responsable de la publicación.

**Antes de empezar:** Identifique el commit o la etiqueta de la última versión estable y confirme que dispone de la clave de firma.

**Pasos:**

1. <Si la tienda permite detener la distribución gradual, deténgala.>
2. <Compile el código estable anterior con un número de versión mayor que el publicado y la misma firma, y publíquelo como en la sección 5.>
3. <Compruebe si los datos que escribió la versión fallida son legibles para la anterior.>

**Resultado:** Los usuarios reciben una actualización con el comportamiento de la versión estable.

**Si algo falla:** <Qué decirles a los usuarios y a quién escalar.>

## 9. Respaldo y restauración de datos

<!-- guía: Cubra los datos que viven en servicios externos (base de datos en la nube, archivos, cuentas de usuarios). Si la aplicación no guarda datos fuera del teléfono, dígalo y borre lo que no aplique. Evidencia necesaria: configuración del servicio y, si se hizo, un ensayo de restauración. -->

Tabla: Datos en servicios externos
| Datos | Servicio | Cómo se respaldan | Frecuencia | Responsable |
|---|---|---|---|---|
| <Registros, archivos o cuentas> | <Servicio> | <Exportación o copia automática del proveedor> | <Frecuencia> | <Cargo> |

### 9.1 Restaurar un respaldo

<!-- guía: Indique en el texto cuándo y sobre qué entorno se probó la restauración. Si no se probó, déjelo como verificación pendiente o dígalo como limitación; no la describa como probada. -->

**Quién:** Persona técnica responsable de los servicios.

**Antes de empezar:** Identifique la copia que va a restaurar y avise a los usuarios.

**Pasos:**

1. <Pasos de restauración del servicio.>

**Resultado:** <Datos recuperados y cómo comprobarlo.>

**Si algo falla:** <Qué hacer y a quién escalar.>

- Prueba de esta restauración: <Fecha, entorno y resultado de la prueba, o la razón por la que no se probó>.
