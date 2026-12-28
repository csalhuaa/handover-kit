## 10. Consideraciones de seguridad

<!-- guía: Controles que hay que mantener en una aplicación móvil. Evidencia necesaria: reglas de acceso de los servicios externos, permisos declarados en el manifiesto de la aplicación y manejo de claves en el código. -->

- <Claves de API: restrinja cada una por identificador de aplicación y huella de firma, y por los servicios que usa; indique cuáles viajan dentro de la aplicación y por tanto no son secretas.>
- <Reglas de acceso de los datos en los servicios externos: quién puede leer y escribir cada colección o tabla.>
- <Permisos que pide la aplicación y para qué.>
- <Cómo actualizar las dependencias y SDK con avisos de seguridad.>

## 11. Solución de problemas

<!-- guía: Síntomas vistos al compilar, instalar y usar la aplicación, con su causa y solución. No invente entradas genéricas. -->

Tabla: Problemas frecuentes, causas y soluciones
| Síntoma | Causa probable | Solución |
|---|---|---|
| <La compilación falla> | <Valor de configuración ausente o herramienta de otra versión> | <Revise las secciones 3.3 y 4> |
| <La aplicación no se actualiza> | <Firma distinta o número de versión menor> | <Revise las secciones 3.2 y 6> |
| <Un servicio externo no responde dentro de la aplicación> | <Clave restringida, huella no registrada o cuota agotada> | <Revise la consola del proveedor> |

## 12. Referencias y contactos

### 12.1 Documentos de referencia

[[DOCUMENTOS]]

### 12.2 Contactos de soporte y operación

[[CONTACTOS]]

## Anexo A. Comandos de referencia

<!-- guía: Comandos verificados contra el repositorio. -->

Tabla: Comandos de uso frecuente
| Tarea | Comando |
|---|---|
| Compilar la versión de entrega | <Comando exacto> |
| Comprobar la firma del archivo generado | <Comando exacto> |
| Instalar en un dispositivo conectado | <Comando exacto> |

## Historial de versiones

Tabla: Historial de versiones del documento
| Versión | Fecha | Autor | Descripción de cambios |
|---|---|---|---|
| {{doc.version}} | {{dates.delivery}} | {{provider.name}} | Versión inicial del manual de despliegue y operación para {{product.name}} v{{product.version}} |
