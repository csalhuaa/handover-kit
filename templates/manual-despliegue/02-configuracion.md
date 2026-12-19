## 4. Variables de configuración

<!-- guía: Liste todas las variables de entorno y ajustes de compilación necesarios para operar el sistema, indicando claramente cuáles son secretos y dónde se definen. Evidencia necesaria: archivos .env.example, esquemas de validación de entorno, docker-compose y configuración de CI/CD en el repositorio. -->

> **Atención:** Nunca registre secretos reales ni archivos `.env` en este documento, en el repositorio Git ni en canales de mensajería. Use exclusivamente valores ficticios como ejemplo y custodie los reales en un gestor de contraseñas.

### 4.1 Variables del servidor y servicios

Tabla: Variables de configuración de servicios
| Variable | Propósito | Ejemplo ficticio | Secreto | Dónde se usa |
|---|---|---|---|---|
| <Nombre exacto de la variable; contrastar con `.env.example` y validación de configuración del repositorio> | <Qué controla y si es obligatoria u opcional, con su valor por defecto si aplica> | <Valor ficticio o método de generación; no use valores reales> | <Sí / No> | <Archivo o servicio, p. ej., panel de despliegue, `api`, `worker`, `migrate`> |

### 4.2 Variables de clientes y scripts de operación

Tabla: Variables de compilación de clientes y mantenimiento
| Variable | Propósito | Ejemplo ficticio | Secreto | Dónde se usa |
|---|---|---|---|---|
| <Variables embebidas al compilar web/móvil o usadas por scripts de backup/usuarios; revisar `eas.json`, scripts y frontend> | <Qué configura y si cambiarla obliga a recompilar> | <Valor ficticio con formato exacto (con o sin barra final / sufijo)> | <Sí / No> | <Pipeline de web, perfil móvil o script específico> |

### 4.3 Generación de secretos

Documente cómo generar cada secreto requerido (por ejemplo, claves de firma de sesiones o contraseñas de base de datos) y su longitud mínima exigida por la aplicación:

```bash
<Comando para generar cada secreto con longitud mínima requerida; p. ej., openssl rand -hex 32>
```

> **Importante:** Utilice un valor único y aleatorio para cada entorno y cada variable secreta. No reutilice secretos del entorno de desarrollo o pruebas en producción.
