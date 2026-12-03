# Instituto Médico del Este — Proyecto Integrador NoSQL (Bases de Datos III)

## 1. Presentación

El proyecto corresponde a la base de datos y arquitectura NoSQL del **Instituto Médico del Este** (`Instituto_Medico_del_Este`), diseñada para administrar la agenda médica, la disponibilidad de cupos y la gestión de turnos y atenciones de forma consistente y escalable.

El modelo orientado a documentos de MongoDB se adapta bien a este dominio porque cada entidad (agendas, turnos, pacientes y médicos) reúne información propia del ciclo de atención médica sin exigir esquemas rígidos uniformes para todos los registros, mientras permite coordinar operaciones críticas sobre múltiples documentos mediante transacciones cuando el negocio exige atomicidad.

---

## 2. Modelo de datos

La base de datos `Instituto_Medico_del_Este` está modelada bajo un enfoque orientado a documentos en MongoDB. Su diseño permite gestionar la información de pacientes, profesionales médicos, turnos programados, agendas de atención y confirmaciones de reservas.

El modelo utiliza documentos embebidos para almacenar información relacionada que se consulta habitualmente en conjunto y referencias mediante `ObjectId` para vincular entidades independientes.

### 2.1. Colecciones, esquemas y documentos de ejemplo

#### 1. Colección: `pacientes`

Almacena la información demográfica y clínica de cada paciente: `dni`, `nombre`, `fecha_nacimiento`, `edad_referencia`, el objeto anidado `obra_social`, el arreglo `antecedentes` y el arreglo `historia_clinica` con las atenciones registradas.

**Patrón de acceso:** consultar pacientes afiliados a una obra social (`obra_social.nombre`), proyectar datos de cobertura y contacto o buscar atenciones clínicas específicas en `historia_clinica` por especialidad y diagnóstico mediante el operador `$elemMatch`.

**Documento de ejemplo:**

```json
{
  "_id": { "$oid": "64f1a2b3c4d5e6f7a8b9c0d1" },
  "dni": "38123456",
  "nombre": "Carlos Mendoza",
  "fecha_nacimiento": "1994-05-12",
  "edad_referencia": 32,
  "obra_social": {
    "nombre": "OSDE",
    "plan": "210",
    "numero_afiliado": "1-38123456-0"
  },
  "antecedentes": [
    "Asma",
    "Alergia a la Penicilina"
  ],
  "historia_clinica": [
    {
      "fecha": "2026-08-10T14:30:00Z",
      "medico_id": { "$oid": "64f1a2b3c4d5e6f7a8b9c0d2" },
      "especialidad": "Neumonología",
      "diagnostico": "Bronquitis aguda",
      "tratamiento": "Salbutamol spray cada 8hs",
      "observaciones": "Control evolutivo en 7 días"
    }
  ]
}
```

#### 2. Colección: `medicos`

Representa a los profesionales del instituto mediante su matrícula, nombre, especialidades, teléfono de contacto, días de atención y campos opcionales operativos como `consultorio`, `anios_experiencia` o `atencion_virtual`.

**Patrón de acceso:** filtrar médicos por especialidad, días de atención o modalidad y consultorio para asignar agendas y profesionales a los turnos.

**Documento de ejemplo:**

```json
{
  "_id": { "$oid": "64f1a2b3c4d5e6f7a8b9c0d2" },
  "matricula": "MN-85241",
  "nombre": "Dra. Elena Gómez",
  "especialidades": [
    "Neumonología",
    "Pediatría"
  ],
  "telefono_contacto": "+542614556677",
  "dias_atencion": [
    "Lunes",
    "Miércoles"
  ],
  "consultorio": "PB - Consultorio 2"
}
```

#### 3. Colección: `turnos`

Registra los turnos programados, vinculando `paciente_id` y `medico_id` mediante referencias `ObjectId`. Contiene información como fecha y hora, estado, motivo de consulta, arancel y campos adicionales según el caso, por ejemplo `motivo_cancelacion`, `modalidad`, `enlace_consulta` y `confirmado_por`.

**Patrón de acceso:** listar turnos por estado (`Reservado`, `Confirmado`, `Cancelado`, `Atendido`), filtrar turnos activos con arancel mayor a un umbral utilizando `$gt` y `$in`, actualizar su estado o eliminar turnos cancelados previamente verificados.

**Documento de ejemplo:**

```json
{
  "_id": { "$oid": "64f1a2b3c4d5e6f7a8b9c0d3" },
  "paciente_id": { "$oid": "64f1a2b3c4d5e6f7a8b9c0d1" },
  "medico_id": { "$oid": "64f1a2b3c4d5e6f7a8b9c0d2" },
  "fecha_hora": "2026-09-14T10:00:00Z",
  "estado": "Reservado",
  "motivo_consulta": "Control neumonológico",
  "arancel": 25000
}
```

#### 4. Colección: `agendas`

Administra la disponibilidad de cupos por agenda, profesional y especialidad. Permite controlar la cantidad de turnos disponibles y actualizarla durante el proceso de reserva.

**Patrón de acceso:** consultar la disponibilidad de una agenda y descontar un cupo mediante una actualización atómica dentro de la transacción de reserva, verificando previamente que existan cupos disponibles.

**Documento de ejemplo:**

```json
{
  "_id": "AG-001",
  "especialidad": "Neumonología",
  "medico": "Dra. Elena Gómez",
  "cupos_disponibles": 1
}
```

#### 5. Colección: `turnos_confirmados`

Almacena los turnos que fueron confirmados mediante el proceso transaccional de reserva. A diferencia de las colecciones cargadas inicialmente, sus documentos se generan dinámicamente al ejecutar el script `./scripts/02_transaccion_reserva_turno.js`.

El proceso verifica que existan cupos disponibles en la colección `agendas`, descuenta un cupo y registra el turno confirmado. Ambas operaciones se realizan dentro de una transacción ACID, garantizando que los cambios se confirmen conjuntamente o se reviertan ante un error.

**Patrón de acceso:** consultar los turnos confirmados asociados a una agenda, verificar las reservas realizadas y mantener la consistencia entre los turnos registrados y los cupos disponibles.

**Documento de ejemplo basado en la estructura del script transaccional:**

```json
{
  "_id": { "$oid": "64f1a2b3c4d5e6f7a8b9c0d4" },
  "agendaId": "AG-001",
  "paciente": "Paciente Éxito",
  "especialidad": "Neumonología",
  "fechaHora": "2026-12-10T10:00:00Z",
  "estado": "CONFIRMADO",
  "creadoEn": "2026-12-03T12:00:00Z"
}
```

*Nota: los valores son ilustrativos. El campo `_id` es generado automáticamente por MongoDB y `creadoEn` registra la fecha y hora de ejecución del proceso.*

### 2.2. Decisiones de modelado: documentos anidados y referencias

- **Documentos anidados (`obra_social`, `antecedentes` e `historia_clinica` en `pacientes`):** Se anidan porque forman parte del contexto directo de la ficha del paciente y se consultan habitualmente junto con él al revisar cobertura, antecedentes o historial de consultas. Esta decisión permite recuperar información relacionada en una única consulta, evitando operaciones adicionales (`$lookup`).
- **Referencias (`paciente_id` y `medico_id` en `turnos`, y `medico_id` dentro de `historia_clinica`):** Se utilizan referencias mediante `ObjectId` porque las colecciones `pacientes` y `medicos` representan entidades independientes con su propio ciclo de vida. Referenciar evita duplicar datos personales o de contacto en cada turno y permite consultar todos los turnos asociados a un paciente o profesional.
- **Separación de agendas (`agendas`):** La disponibilidad de cupos se administra en una colección independiente para permitir actualizaciones atómicas durante el proceso de reserva. Esto evita modificar directamente los documentos de pacientes o médicos al gestionar la disponibilidad y facilita mantener la consistencia de los cupos mediante transacciones.
- **Separación de turnos programados y confirmados (`turnos` y `turnos_confirmados`):** La colección `turnos` contiene los turnos programados y sus diferentes estados, mientras que `turnos_confirmados` registra las reservas generadas específicamente mediante el proceso transaccional implementado en `./scripts/02_transaccion_reserva_turno.js`. Esta separación permite demostrar el funcionamiento de las operaciones ACID sobre la disponibilidad de agendas y la confirmación de reservas.

### 2.3. Variaciones estructurales justificadas en el dataset

Las colecciones principales cuentan con 10 documentos cada una (`pacientes.json`, `medicos.json` y `turnos.json`) e incluyen variaciones estructurales justificadas por las reglas del dominio:

1. **Paciente pediátrico con tutor:** El paciente Valentín Sosa (`_id: 64f1a2b3c4d5e6f7a8b9c0e2`) incluye el objeto `datos_tutor`, compuesto por nombre, parentesco y teléfono. Esta información adicional se incorpora porque, al tratarse de un paciente de 5 años, es necesario registrar un adulto responsable. Además, presenta el arreglo `antecedentes` vacío.
2. **Variaciones en la historia clínica:**
   - Mariana López (`_id: 64f1a2b3c4d5e6f7a8b9c0e1`) incorpora el campo `signos_vitales` dentro de una atención cardiológica.
   - Roberto Quiroga (`_id: 64f1a2b3c4d5e6f7a8b9c0e3`) posee dos entradas en `historia_clinica`, y la primera incluye el campo `estudios_solicitados`.
   - Laura Giménez (`_id: 64f1a2b3c4d5e6f7a8b9c0e4`) mantiene `historia_clinica: []` porque no tiene consultas previas registradas en la carga inicial.
3. **Disponibilidad y atributos variables en médicos:** Los médicos identificados por las matrículas `MN-85241`, `MN-91204`, `MN-66319`, `MN-54890` y `MN-82315` presentan variaciones en la cantidad de especialidades (una o dos) y en los días de atención (entre uno y tres días), según la organización de sus agendas. También incorporan campos opcionales como `consultorio`, `anios_experiencia` o `atencion_virtual`, según las características de cada profesional.
4. **Turnos cancelados y telemedicina:** Los turnos identificados por `_id: 64f1a2b3c4d5e6f7a8b9c103`, `_id: 64f1a2b3c4d5e6f7a8b9c107` y `_id: 64f1a2b3c4d5e6f7a8b9c104` presentan variaciones según su modalidad y estado. Los turnos en estado `Cancelado` incorporan el campo `motivo_cancelacion`, mientras que el turno con modalidad `Telemedicina` agrega el campo `enlace_consulta`. Estos atributos no son necesarios para los turnos presenciales ordinarios, por lo que se incorporan únicamente cuando corresponde según las reglas del negocio.

---

## 3. Cambios en el modelo

A lo largo de las distintas fases del proyecto se realizaron modificaciones y ampliaciones sobre el modelo de datos inicial, con el objetivo de adaptarlo a los requerimientos operativos del instituto médico, mejorar la flexibilidad de las estructuras y permitir la implementación de consultas y operaciones transaccionales.

Los principales cambios realizados fueron los siguientes:

- **Incorporación de campos opcionales y variaciones de negocio en los documentos:** Se agregaron atributos específicos según el contexto clínico o administrativo de cada registro. En la colección `pacientes` se incorporaron campos como `edad_referencia` y `datos_tutor`; en `medicos`, atributos como `consultorio`, `anios_experiencia` y `atencion_virtual`; y en `turnos`, campos como `arancel`, `motivo_cancelacion`, `modalidad` y `enlace_consulta`. Estas modificaciones permiten representar diferentes situaciones del negocio sin exigir que todos los documentos contengan los mismos atributos.
- **Incorporación de la gestión de agendas y disponibilidad de cupos:** Se agregó la colección `agendas` para administrar la disponibilidad de turnos por profesional y especialidad. Esta modificación permitió separar el control de cupos de la información de pacientes y médicos, facilitando su consulta y actualización durante el proceso de reserva.
- **Implementación del registro de turnos confirmados:** Se incorporó la colección `turnos_confirmados`, destinada a almacenar las reservas generadas a partir del proceso transaccional de confirmación de turnos. Esta estructura permite registrar las confirmaciones y mantener la relación entre la reserva realizada y los cupos disponibles en la agenda.
- **Refinamiento de atributos operativos en turnos:** Se contemplaron campos de seguimiento y confirmación, como `confirmado_por` —agregado al confirmar un turno mediante actualización con `$set` en `consultas_crud.js`, aunque no figure en los documentos iniciales cargados en `turnos.json`—, para proporcionar mayor trazabilidad a las operaciones administrativas y de recepción. También se incorporaron atributos específicos para gestionar cancelaciones y consultas mediante telemedicina.

En conjunto, estos cambios permitieron evolucionar desde un modelo inicial orientado al almacenamiento de información médica hacia una estructura más completa, flexible y preparada para soportar las operaciones de gestión de turnos y control de disponibilidad del instituto.

---

## 4. Arquitectura

El sistema se apoya en un Replica Set de MongoDB denominado `rs_instituto_este`, integrado por tres instancias locales en `127.0.0.1`: dos nodos de datos (`27017` y `27018`) y un nodo árbitro (`27019`), con autenticación obligatoria habilitada y autenticación interna entre nodos mediante `keyFile`.

```text
+-------------------------------------------------------+
|              Aplicación / Cliente mongosh             |
|       (Autenticado como usuario de aplicación)        |
+---------------------------+---------------------------+
                            |
                            v
          +-----------------------------------+
          |  Replica Set: rs_instituto_este   |
          | (Autenticación interna con keyFile)|
          +-----+---------------+-------+-----+
                |               |       |
                v               v       v
      +-----------------+ +-----------------+ +-----------------+
      |  Puerto 27017   | |  Puerto 27018   | |  Puerto 27019   |
      |   n1-primario   | |  n2-secundario  | |   n3-arbiter    |
      | [Datos/Replica] | | [Datos/Replica] | | [Voto/Quórum]   |
      +-----------------+ +-----------------+ +-----------------+
```

- **Qué muestra:** La topología de conexión entre el cliente/aplicación y los tres miembros del Replica Set `rs_instituto_este` (`27017` primario de datos, `27018` secundario de datos y `27019` árbitro de desempate).
- **Qué demuestra:** Que la arquitectura separa el almacenamiento replicado (dos nodos de datos) del quórum de votación (sumando un árbitro para alcanzar mayoría de 2 de 3 ante la caída de un nodo de datos), manteniendo el acceso autenticado tanto de clientes como entre miembros del conjunto.

---

## 5. Puesta en marcha y ejecución del proyecto

En esta sección se detallan los procedimientos necesarios para iniciar el entorno MongoDB, configurar el Replica Set, habilitar la seguridad, cargar los datos y ejecutar las operaciones de consulta y transacción de la base de datos `Instituto_Medico_del_Este`.

### 5.1. Requisitos previos

Para ejecutar el proyecto se requiere:

- Windows 11.
- MongoDB Server (9.0.8 o compatible).
- MongoDB Shell (`mongosh`).
- MongoDB Database Tools (`mongoimport`).
- Archivos JSON con los datos iniciales en `./scripts/data/`.
- PowerShell.

La arquitectura utiliza tres instancias locales de MongoDB:

| Instancia | Puerto | Directorio de datos | Función |
| :--- | :---: | :--- | :--- |
| Nodo 1 | `27017` | `C:\mongo-rs\n1-primario` | Nodo de datos |
| Nodo 2 | `27018` | `C:\mongo-rs\n2-secundario` | Nodo de datos |
| Nodo 3 | `27019` | `C:\mongo-rs\n3-arbiter` | Árbitro |

- **Nombre del Replica Set:** `rs_instituto_este`
- **Base de datos:** `Instituto_Medico_del_Este`

### 5.2. Configuración de seguridad e inicio de las instancias

Antes de iniciar las instancias se genera un archivo `keyfile`, utilizado para la autenticación interna entre los miembros del Replica Set en `C:\mongo-rs\seguridad\keyfile`.

El `keyfile` contiene una clave aleatoria codificada en Base64. Debe mantenerse protegido fuera del repositorio y excluido mediante `.gitignore`.

Para iniciar las tres instancias se utiliza PowerShell con `mongod.exe` y los archivos de configuración ubicados en `./config/` (`mongod-27017.conf`, `mongod-27018.conf` y `mongod-27019.conf`, basados en `./config/mongod.conf`), donde ya se encuentran habilitados `security.authorization: enabled` y `security.keyFile`:

```powershell
# Crear directorios locales si no existen
New-Item -ItemType Directory -Force -Path "C:\mongo-rs\seguridad", "C:\mongo-rs\logs", "C:\mongo-rs\n1-primario", "C:\mongo-rs\n2-secundario", "C:\mongo-rs\n3-arbiter"

# Generar keyFile (solo la primera vez)
$bytes = New-Object byte[] 256
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[System.IO.File]::WriteAllText("C:\mongo-rs\seguridad\keyfile", [Convert]::ToBase64String($bytes), [System.Text.Encoding]::ASCII)

$mongod = "C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe"

# Iniciar los tres nodos del Replica Set usando los archivos .conf del repositorio
Start-Process $mongod -ArgumentList "--config `"$PWD\config\mongod-27017.conf`""
Start-Process $mongod -ArgumentList "--config `"$PWD\config\mongod-27018.conf`""
Start-Process $mongod -ArgumentList "--config `"$PWD\config\mongod-27019.conf`""
```

Una vez iniciados los procesos, se verifica que los tres puertos estén escuchando mediante PowerShell:

```powershell
Get-NetTCPConnection -LocalPort 27017,27018,27019 -State Listen
```

- **Qué muestra:** El lanzamiento de los tres nodos (`27017`, `27018`, `27019`) mediante sus archivos `./config/mongod-*.conf` (con `authorization: enabled` y `keyFile`) y la verificación con `Get-NetTCPConnection` de los tres puertos en estado `Listen`.
- **Qué demuestra:** Que las tres instancias del Replica Set están activas y escuchando en local (`127.0.0.1`).
- **Evidencia:**

![Puesta en marcha - Inicio de nodos y puertos en Listen](./captura/sec5_puertos.png)

### 5.3. Inicialización y verificación del Replica Set

La inicialización del Replica Set se realiza una única vez conectándose al nodo `27017` (mientras todavía no existen usuarios, la excepción de *localhost* permite inicializar y crear el primer usuario administrador):

```powershell
mongosh "mongodb://127.0.0.1:27017"
```

Dentro de `mongosh`, se ejecuta `rs.initiate()` definiendo los tres miembros de la arquitectura:

```javascript
rs.initiate({
  _id: "rs_instituto_este",
  members: [
    { _id: 0, host: "127.0.0.1:27017", priority: 1 },
    { _id: 1, host: "127.0.0.1:27018", priority: 1 },
    { _id: 2, host: "127.0.0.1:27019", arbiterOnly: true }
  ]
});
```

Luego de la inicialización, se verifica el estado y configuración del conjunto:

```javascript
rs.status()
rs.conf()
```

El resultado esperado confirma:

- Nodo `27017`: `PRIMARY` (`priority: 1`).
- Nodo `27018`: `SECONDARY` (`priority: 1`).
- Nodo `27019`: `ARBITER` (`arbiterOnly: true`, `priority: 0`).
- Los tres miembros presentan `health: 1`, con tres miembros votantes (mayoría requerida: 2 votos).

- **Qué muestra:** La ejecución de `rs.status()` sobre `rs_instituto_este`, detallando los tres miembros (`127.0.0.1:27017` como `PRIMARY`, `127.0.0.1:27018` como `SECONDARY` y `127.0.0.1:27019` como `ARBITER`), todos con `health: 1` y `majorityVoteCount: 2`.
- **Qué demuestra:** Que el Replica Set quedó correctamente inicializado, sincronizado y con quórum activo.
- **Evidencia:**

![Replica Set rs.status() - Parte 1: Estado general](./captura/sec5_rs_status_1.png)
![Replica Set rs.status() - Parte 2: Primario y Secundario](./captura/sec5_rs_status_2.png)
![Replica Set rs.status() - Parte 3: Árbitro y quórum](./captura/sec5_rs_status_3.png)

### 5.4. Configuración de usuarios y control de acceso (RBAC)

Con el objetivo de proteger el acceso a la base de datos sin guardar contraseñas en el repositorio, se definen las claves mediante variables de entorno en PowerShell y se ejecuta `./scripts/01_seguridad_roles.js`:

```powershell
$env:MONGO_ADMIN_PASS = "<CLAVE_ADMIN>"
$env:MONGO_APP_PASS = "<CLAVE_APP>"
mongosh "mongodb://127.0.0.1:27017" --file "./scripts/01_seguridad_roles.js"
```

El script realiza las siguientes operaciones:

1. Crea el usuario administrador `admin_instituto` en la base `admin` con el rol `root`.
2. Crea el rol personalizado `rol_reserva_turnos` en `Instituto_Medico_del_Este` bajo el principio de mínimo privilegio.
3. Crea el usuario de aplicación `app_turnos` en `Instituto_Medico_del_Este` y le asigna el rol `rol_reserva_turnos`.

Los permisos del rol `rol_reserva_turnos` son:

| Colección | Permisos |
| :--- | :--- |
| `pacientes` | `find`, `update` |
| `medicos` | `find` |
| `turnos` | `find`, `update`, `remove` |
| `agendas` | `find`, `update` |
| `turnos_confirmados` | `find`, `insert` |
| `registro_failover` | `find`, `insert` |

*Importante: las contraseñas reales se mantienen fuera del `README.md` y del repositorio.*

- **Qué muestra:** La salida de `./scripts/01_seguridad_roles.js` mostrando los dos usuarios creados (`admin_instituto` con rol `root` en `admin`, y `app_turnos` con `rol_reserva_turnos` en `Instituto_Medico_del_Este`) junto con el detalle completo de privilegios por colección.
- **Qué demuestra:** Que el control de acceso RBAC quedó aplicado bajo el principio de mínimo privilegio, sin exponer contraseñas en el script ni en la salida.
- **Evidencia:**

![RBAC - Usuarios admin_instituto y app_turnos](./captura/sec5_usuarios_roles_1.png)
![RBAC - Privilegios sobre pacientes, medicos y turnos](./captura/sec5_usuarios_roles_2.png)
![RBAC - Privilegios sobre agendas, turnos_confirmados y registro_failover](./captura/sec5_usuarios_roles_3.png)

### 5.5. Carga inicial de datos

Una vez configurada la seguridad, se importan los documentos JSON iniciales desde la raíz del repositorio utilizando rutas relativas y `mongoimport` con el usuario administrador:

```powershell
mongoimport --uri "mongodb://admin_instituto:<CLAVE_ADMIN>@127.0.0.1:27017,127.0.0.1:27018,127.0.0.1:27019/Instituto_Medico_del_Este?replicaSet=rs_instituto_este&authSource=admin" --collection pacientes --file "./scripts/data/pacientes.json" --jsonArray

mongoimport --uri "mongodb://admin_instituto:<CLAVE_ADMIN>@127.0.0.1:27017,127.0.0.1:27018,127.0.0.1:27019/Instituto_Medico_del_Este?replicaSet=rs_instituto_este&authSource=admin" --collection medicos --file "./scripts/data/medicos.json" --jsonArray

mongoimport --uri "mongodb://admin_instituto:<CLAVE_ADMIN>@127.0.0.1:27017,127.0.0.1:27018,127.0.0.1:27019/Instituto_Medico_del_Este?replicaSet=rs_instituto_este&authSource=admin" --collection turnos --file "./scripts/data/turnos.json" --jsonArray

mongoimport --uri "mongodb://admin_instituto:<CLAVE_ADMIN>@127.0.0.1:27017,127.0.0.1:27018,127.0.0.1:27019/Instituto_Medico_del_Este?replicaSet=rs_instituto_este&authSource=admin" --collection agendas --file "./scripts/data/agendas.json" --jsonArray
```

Se utiliza `--jsonArray` porque cada archivo en `./scripts/data/` contiene un arreglo JSON de documentos.

- **Qué muestra:** La inserción inicial de los archivos JSON de `./scripts/data/` (`pacientes`: 10 documentos, `medicos`: 10 documentos, `turnos`: 10 documentos) en `Instituto_Medico_del_Este`.
- **Qué demuestra:** Que las tres colecciones principales quedaron pobladas en el Replica Set con los 10 documentos iniciales requeridos por colección.
- **Evidencia:**

![Carga inicial - 10 documentos por colección principal](./captura/sec5_carga_inicial.png)

### 5.6. Ejecución de operaciones CRUD

Para comprobar las operaciones MQL sobre `Instituto_Medico_del_Este`, se ejecuta `./scripts/consultas_crud.js` contra el Replica Set utilizando el **usuario de aplicación (`app_turnos`)**:

```powershell
mongosh "mongodb://app_turnos:<CLAVE_APP>@127.0.0.1:27017,127.0.0.1:27018,127.0.0.1:27019/Instituto_Medico_del_Este?replicaSet=rs_instituto_este&authSource=Instituto_Medico_del_Este" --file "./scripts/consultas_crud.js"
```

*(Ver Sección 6 para el detalle de cada consulta, problema de negocio y evidencias).*

### 5.7. Ejecución de la transacción ACID

Para demostrar la integridad de las operaciones de reserva de turnos se ejecuta la transacción multi-documento mediante `./scripts/02_transaccion_reserva_turno.js`, también utilizando el **usuario de aplicación (`app_turnos`)**:

```powershell
mongosh "mongodb://app_turnos:<CLAVE_APP>@127.0.0.1:27017,127.0.0.1:27018,127.0.0.1:27019/Instituto_Medico_del_Este?replicaSet=rs_instituto_este&authSource=Instituto_Medico_del_Este" --file "./scripts/02_transaccion_reserva_turno.js"
```

La transacción involucra las colecciones `agendas` y `turnos_confirmados` con `readConcern: { level: "snapshot" }` y `writeConcern: { w: "majority" }`, ejecutando dos escenarios:

- **Escenario 1 — Éxito (`COMMIT`):** Restablece `AG-001` con 2 cupos, descuenta 1 cupo, inserta el turno en `turnos_confirmados` y confirma con `commitTransaction()`. Resultado: `cupos_disponibles: 1` y `+1` documento en `turnos_confirmados`.
- **Escenario 2 — Fallo provocado (`ABORT`):** Inicia una nueva transacción, descuenta temporalmente el cupo restante, inserta un turno, simula un error de validación de cobertura y ejecuta `abortTransaction()`. Resultado: MongoDB revierte todos los cambios, conservando `cupos_disponibles: 1` y sin agregar documentos a `turnos_confirmados`.

### 5.8. Orden de reproducción desde cero

1. Iniciar las tres instancias de MongoDB (`27017`, `27018` y `27019`) usando los archivos `./config/mongod-*.conf`.
2. Verificar que los tres puertos estén activos en `Listen`.
3. Inicializar el Replica Set (`rs.initiate(...)`) y verificar `rs.status()` / `rs.conf()` (solo la primera vez).
4. Definir `MONGO_ADMIN_PASS` y `MONGO_APP_PASS` y ejecutar `./scripts/01_seguridad_roles.js` para crear usuarios y roles (solo la primera vez).
5. Importar los JSON iniciales desde `./scripts/data/` con `mongoimport` usando `admin_instituto`.
6. Ejecutar `./scripts/consultas_crud.js` usando `app_turnos`.
7. Ejecutar `./scripts/02_transaccion_reserva_turno.js` usando `app_turnos`.
8. Ejecutar la prueba de failover con `./scripts/insercion-continua.js` usando `app_turnos` mientras se detiene el nodo `27017`.

---

## 6. Consultas MQL

Todas las operaciones se encuentran documentadas y comentadas en [`./scripts/consultas_crud.js`](./scripts/consultas_crud.js), ejecutadas contra el Replica Set `rs_instituto_este` sobre la base de datos `Instituto_Medico_del_Este` con el usuario de aplicación `app_turnos` (utilizando la referencia `dbProyecto = db.getSiblingDB("Instituto_Medico_del_Este")`).

Se desarrollaron cinco consultas de lectura y tres operaciones de escritura para resolver necesidades reales de gestión de pacientes, médicos y turnos del Instituto Médico del Este.

### 6.1. Consultas de lectura (5)

#### 1. Filtro por coincidencia exacta — Turnos en estado `"Reservado"`

- **Problema de negocio:** Listar los turnos que actualmente se encuentran en estado `"Reservado"`, para facilitar las tareas de recepción, confirmación de citas y seguimiento de turnos pendientes.
- **Consulta MQL:**

```javascript
dbProyecto.turnos.find({ estado: "Reservado" });
```

- **Qué muestra:** Los documentos de la colección `turnos` cuyo campo `estado` coincide exactamente con el valor `"Reservado"`.
- **Qué demuestra:** La recuperación de documentos mediante un filtro de igualdad exacta, permitiendo localizar registros según el estado de un turno.
- **Evidencia de ejecución:**

![Consulta 1 - Parte 1: Turnos en estado Reservado](./captura/consulta1.png)
![Consulta 1 - Parte 2: Continuación de turnos en estado Reservado](./captura/consulta1.1.png)

#### 2. Operadores de comparación (`$gt` y `$in`) — Turnos con arancel superior a \$25.000

- **Problema de negocio:** Identificar los turnos reservados o confirmados cuyo arancel sea superior a \$25.000, facilitando tareas administrativas de facturación y control de prestaciones.
- **Consulta MQL:**

```javascript
dbProyecto.turnos.find({
  arancel: { $gt: 25000 },
  estado: { $in: ["Reservado", "Confirmado"] }
});
```

- **Qué muestra:** Los turnos cuyo campo `arancel` supera estrictamente los `25000` y cuyo estado pertenece a los valores `"Reservado"` o `"Confirmado"`.
- **Qué demuestra:** La combinación de operadores de comparación (`$gt`) y pertenencia a una lista (`$in`) dentro de un mismo filtro, permitiendo establecer múltiples condiciones de búsqueda.
- **Evidencia de ejecución:**

![Consulta 2: Turnos activos con arancel mayor a 25000](./captura/consulta2.png)

#### 3. Notación de punto (*dot notation*) — Pacientes afiliados a OSDE

- **Problema de negocio:** Identificar a los pacientes que poseen cobertura médica en OSDE, consultando directamente el subdocumento `obra_social`, para facilitar reportes administrativos y consultas por cobertura médica.
- **Consulta MQL:**

```javascript
dbProyecto.pacientes.find({
  "obra_social.nombre": "OSDE"
});
```

- **Qué muestra:** Los documentos de la colección `pacientes` cuyo campo anidado `obra_social.nombre` contiene el valor `"OSDE"`.
- **Qué demuestra:** El acceso a campos internos de subdocumentos mediante notación de punto (*dot notation*), característica del modelo documental de MongoDB.
- **Evidencia de ejecución:**

![Consulta 3 - Parte 1: Pacientes afiliados a OSDE](./captura/consulta3.png)
![Consulta 3 - Parte 2: Continuación de pacientes OSDE](./captura/consulta3.1.png)
![Consulta 3 - Parte 3: Continuación de pacientes OSDE](./captura/consulta3.2.png)
![Consulta 3 - Parte 4: Continuación de pacientes OSDE](./captura/consulta3.3.png)

#### 4. Proyección de campos excluyendo `_id` — Datos resumidos de pacientes de OSDE

- **Problema de negocio:** Obtener información puntual de los pacientes afiliados a OSDE (`dni`, `nombre` y `obra_social.plan`) para generar listados administrativos, evitando recuperar información clínica que no resulta necesaria para esta consulta.
- **Consulta MQL:**

```javascript
dbProyecto.pacientes.find(
  { "obra_social.nombre": "OSDE" },
  {
    _id: 0,
    dni: 1,
    nombre: 1,
    "obra_social.plan": 1
  }
);
```

- **Qué muestra:** Únicamente los campos `dni`, `nombre` y `obra_social.plan`, excluyendo explícitamente el identificador `_id` y el resto de los atributos del documento.
- **Qué demuestra:** El uso de proyecciones para incluir (`1`) o excluir (`0`) campos específicos en los resultados. La exclusión de `_id` es compatible con una proyección de inclusión.
- **Evidencia de ejecución:**

![Consulta 4 - Parte 1: Proyección excluyendo _id](./captura/consulta4.png)
![Consulta 4 - Parte 2: Continuación de proyección excluyendo _id](./captura/consulta4.1.png)

#### 5. Filtrado en arreglo con `$elemMatch` — Seguimientos en Endocrinología

- **Problema de negocio:** Encontrar pacientes que posean dentro de su arreglo `historia_clinica` al menos un registro de atención correspondiente a `"Endocrinología"`, cuyo diagnóstico contenga las palabras `"Control"` o `"Evolución"`.
- **Consulta MQL:**

```javascript
dbProyecto.pacientes.find({
  historia_clinica: {
    $elemMatch: {
      especialidad: "Endocrinología",
      diagnostico: {
        $regex: "Control|Evolución",
        $options: "i"
      }
    }
  }
});
```

- **Qué muestra:** Los pacientes que contienen al menos un elemento del arreglo `historia_clinica` donde coinciden simultáneamente la especialidad `"Endocrinología"` y un diagnóstico que contiene alguno de los términos indicados.
- **Qué demuestra:** El uso de `$elemMatch` para aplicar múltiples condiciones sobre un mismo elemento de un arreglo, evitando coincidencias cruzadas entre distintos registros, junto con `$regex` y `$options: "i"` para búsquedas insensibles a mayúsculas/minúsculas.
- **Evidencia de ejecución:**

![Consulta 5 - Parte 1: Filtro $elemMatch en historia_clinica](./captura/consulta5.png)
![Consulta 5 - Parte 2: Continuación de resultado $elemMatch](./captura/consulta5.1.png)

### 6.2. Operaciones de escritura (3)

#### 1. Actualización con `$set` — Confirmación de turno

- **Problema de negocio:** Actualizar el estado de un turno a `"Confirmado"` y registrar quién realizó la confirmación (`confirmado_por`), conservando los demás datos del documento.
- **Operación MQL:**

```javascript
dbProyecto.turnos.updateOne(
  { _id: ObjectId("64f1a2b3c4d5e6f7a8b9c0d3") },
  {
    $set: {
      estado: "Confirmado",
      confirmado_por: "Recepción Central"
    }
  }
);
```

- **Qué muestra:** El resultado de `updateOne`, indicando la cantidad de documentos encontrados (`matchedCount: 1`) y modificados (`modifiedCount: 1`).
- **Qué demuestra:** La modificación de campos existentes (`estado`) y la incorporación de una propiedad nueva (`confirmado_por`) mediante `$set`, sin sobrescribir el documento completo.
- **Evidencia de ejecución:**

![Escritura 1: Actualización con $set en turnos](./captura/atom1.png)

#### 2. Actualización atómica con `$inc` — Incremento de edad de referencia

- **Problema de negocio:** Incrementar en una unidad el campo numérico `edad_referencia` de un paciente, demostrando una modificación aritmética realizada directamente en el servidor.
- **Operación MQL:**

```javascript
dbProyecto.pacientes.updateOne(
  { dni: "38123456" },
  {
    $inc: {
      edad_referencia: 1
    }
  }
);
```

- **Qué muestra:** El resultado de `updateOne` después de incrementar en una unidad el valor de `edad_referencia` del paciente identificado mediante su DNI (`matchedCount: 1`, `modifiedCount: 1`).
- **Qué demuestra:** El uso del operador `$inc` para incrementar valores numéricos de forma atómica en MongoDB, evitando condiciones de carrera sin leer y reescribir el documento desde el cliente.
- **Evidencia de ejecución:**

![Escritura 2: Incremento atómico con $inc en pacientes](./captura/atom2.png)

#### 3. Eliminación segura con `deleteOne` — Borrado de turno cancelado

- **Problema de negocio:** Eliminar un turno cancelado únicamente cuando coincidan su identificador y su estado `"Cancelado"`, verificando previamente el registro objetivo para evitar borrar accidentalmente turnos activos.
- **Operación MQL:**

```javascript
// Verificación previa:
dbProyecto.turnos.countDocuments({
  _id: ObjectId("64f1a2b3c4d5e6f7a8b9c107"),
  estado: "Cancelado"
});

// Eliminación controlada:
dbProyecto.turnos.deleteOne({
  _id: ObjectId("64f1a2b3c4d5e6f7a8b9c107"),
  estado: "Cancelado"
});
```

- **Qué muestra:** El resultado de `deleteOne`, confirmando la eliminación del único documento que cumplía simultáneamente el `_id` y `estado: "Cancelado"` (`deletedCount: 1`).
- **Qué demuestra:** El uso de un filtro compuesto estricto junto con la verificación previa para ejecutar eliminaciones seguras.
- **Evidencia de ejecución:**

![Escritura 3: Eliminación controlada con deleteOne en turnos](./captura/atom3.png)

---

## 7. Bitácora del failover

Durante la prueba de alta disponibilidad sobre el Replica Set `rs_instituto_este` se ejecuta el script de inserción continua [`./scripts/insercion-continua.js`](./scripts/insercion-continua.js) conectado con el usuario de aplicación `app_turnos` a la cadena completa del Replica Set:

```powershell
mongosh "mongodb://app_turnos:<CLAVE_APP>@127.0.0.1:27017,127.0.0.1:27018,127.0.0.1:27019/Instituto_Medico_del_Este?replicaSet=rs_instituto_este&authSource=Instituto_Medico_del_Este" --file "./scripts/insercion-continua.js"
```

Mientras el script inserta documentos en `registro_failover` (`writeConcern: { w: 1 }`, dado que con un árbitro al caer un nodo de datos queda solo un nodo con datos), se detiene el nodo primario (`27017`). Con el nodo secundario (`27018`) y el árbitro (`27019`) activos, el conjunto mantiene quórum (2 de 3 votos) y elige automáticamente a `27018` como nuevo primario escribible (`isWritablePrimary: true`), permitiendo que el script retome las inserciones sin intervención manual y luego reincorporando a `27017` como secundario.

### 7.1. Caída del nodo primario (`27017`) y mantenimiento del quórum

- **Qué muestra:** La detención del proceso `mongod` en `127.0.0.1:27017` durante la inserción continua sobre `rs_instituto_este`, permaneciendo activos `127.0.0.1:27018` y el árbitro `127.0.0.1:27019`.
- **Qué demuestra:** Que el conjunto conserva la mayoría de votos necesaria (2 de 3 miembros) frente a la caída del primario original para iniciar una nueva elección mientras el cliente sigue operando.
- **Evidencia:** [Pendiente: insertar captura de la detención del nodo `27017` y la ejecución del script de inserción continua].

### 7.2. Elección automática del nuevo primario (`27018`)

- **Qué muestra:** La evaluación de `db.hello()` mediante `mongosh` sobre `127.0.0.1:27018`, devolviendo `isWritablePrimary: true` y `secondary: false`.
- **Qué demuestra:** Que el Replica Set promovió automáticamente al nodo `27018` como primario escribible tras la pérdida del nodo `27017`.
- **Evidencia:** [Pendiente: insertar captura de `db.hello()` / `rs.status()` en `27018`].

### 7.3. Verificación de integridad de datos en `Instituto_Medico_del_Este`

- **Qué muestra:** La consulta sobre `127.0.0.1:27018` en `Instituto_Medico_del_Este` verificando las colecciones (`agendas`, `pacientes`, `medicos`, `turnos_confirmados`, `turnos`) y los registros insertados.
- **Qué demuestra:** Que la base de datos y las colecciones operativas mantienen su consistencia tras el cambio de primario sin pérdida de documentos confirmados.
- **Evidencia:** [Pendiente: insertar captura de verificación de datos en `27018`].

### 7.4. Reincorporación del nodo `27017` como secundario

- **Qué muestra:** El relanzamiento del proceso `mongod.exe` en el puerto `27017` (`C:\mongo-rs\n1-primario`, `--replSet rs_instituto_este`, `--keyFile`, `--auth`) y la verificación mediante `db.hello()` con `isWritablePrimary: false`, `secondary: true` y `me: "127.0.0.1:27017"`.
- **Qué demuestra:** Que el nodo `27017` se reincorpora correctamente al Replica Set como secundario sincronizado sin desplazar al nuevo primario activo.
- **Evidencia:** [Pendiente: insertar captura de la reincorporación de `27017` como `SECONDARY`].

---

## 8. Transacción ACID

El proceso de reserva y confirmación de turnos se implementó en [`./scripts/02_transaccion_reserva_turno.js`](./scripts/02_transaccion_reserva_turno.js), utilizando sesiones y transacciones multi-documento de MongoDB mediante `startSession()`, `startTransaction()`, `commitTransaction()` y `abortTransaction()`.

Las operaciones se realizan sobre la base de datos `Instituto_Medico_del_Este`, involucrando las colecciones `agendas` y `turnos_confirmados`. Todas las escrituras y lecturas transaccionales operan sobre la base obtenida desde la sesión (`session.getDatabase("Instituto_Medico_del_Este")`) con `readConcern: { level: "snapshot" }` y `writeConcern: { w: "majority" }`.

### 8.1. Escenario de éxito (`COMMIT`) y escenario de fallo provocado (`ABORT`)

- **Qué muestra:** La ejecución completa de [`./scripts/02_transaccion_reserva_turno.js`](./scripts/02_transaccion_reserva_turno.js) con ambos escenarios:
  1. **Escenario 1 (`COMMIT`):** Parte de `AG-001` con `cupos_disponibles: 2` y `0` turnos confirmados; tras `commitTransaction()`, queda `cupos_disponibles: 1` y `1` turno confirmado.
  2. **Escenario 2 (`ABORT`):** Parte de `cupos_disponibles: 1` y `1` turno confirmado; al simular el rechazo de validación de cobertura a mitad del proceso se ejecuta `abortTransaction()`, y al consultar el estado posterior se mantiene intacto (`cupos_disponibles: 1` y `1` turno confirmado).
- **Qué demuestra:** Que la transacción ACID confirma los cambios en `agendas` y `turnos_confirmados` de forma atómica cuando todo es válido, y revierte completamente las operaciones parciales ante un error.
- **Evidencia:**

![Transacción ACID - Escenario COMMIT y Escenario ABORT con estado antes y después](./captura/sec8_transaccion_acid.png)

### 8.2. Conclusión de la prueba transaccional

La implementación demuestra el uso de transacciones ACID en MongoDB sobre un Replica Set con los tres nodos activos. El escenario exitoso confirma los cambios de manera atómica mediante `COMMIT`, mientras que el escenario fallido revierte las modificaciones parciales mediante `ABORT`, evitando que una reserva incompleta descuente cupos sin registrar turno o viceversa.

---

## 9. Reporte de seguridad

El Replica Set `rs_instituto_este` se encuentra configurado con autenticación obligatoria (`--auth` / `security.authorization: enabled`) y autenticación interna entre sus miembros mediante un archivo compartido `keyFile`. Las credenciales reales y el archivo `keyFile` se mantienen fuera del repositorio para evitar la exposición de secretos.

### 9.1. Usuarios, roles y principio de mínimo privilegio

Se configuraron dos usuarios con responsabilidades diferenciadas mediante [`./scripts/01_seguridad_roles.js`](./scripts/01_seguridad_roles.js):

- **Usuario administrador (`admin_instituto` en `admin`):** cuenta con el rol integrado `root`. Se utiliza exclusivamente para tareas de administración, configuración, carga inicial y gestión de usuarios y permisos.
- **Usuario de aplicación (`app_turnos` en `Instituto_Medico_del_Este`):** cuenta con el rol personalizado `rol_reserva_turnos`, restringido únicamente a la base de datos del proyecto.

Los privilegios definidos para `rol_reserva_turnos` son:

| Colección | Permisos |
| :--- | :--- |
| `pacientes` | `find`, `update` |
| `medicos` | `find` |
| `turnos` | `find`, `update`, `remove` |
| `agendas` | `find`, `update` |
| `turnos_confirmados` | `find`, `insert` |
| `registro_failover` | `find`, `insert` |

El usuario de aplicación no posee privilegios administrativos (`root`, `userAdmin`, `dbAdmin`, `dropDatabase`) ni acceso a otras bases de datos (`admin`, `local`, `config`), aplicando el **principio de mínimo privilegio** para acotar el impacto en caso de que las credenciales de la aplicación se vean comprometidas.

### 9.2. Prueba de acceso anónimo rechazado y mitigación de ataques

Al habilitar la autenticación obligatoria (`security.authorization: enabled` en [`./config/mongod.conf`](./config/mongod.conf)) y el `keyFile` entre nodos, cualquier cliente que intente conectarse o ejecutar operaciones sin credenciales válidas es rechazado por MongoDB (`Command find requires authentication`):

```powershell
mongosh "mongodb://127.0.0.1:27017/Instituto_Medico_del_Este" --eval "db.turnos.find().limit(1)"
```

- **Qué muestra:** El intento de ejecutar `db.getSiblingDB("Instituto_Medico_del_Este").pacientes.findOne()` sin autenticación previa, devolviendo `MongoServerError[Unauthorized]: Command find requires authentication`.
- **Qué demuestra:** Que el acceso anónimo está bloqueado y que las operaciones sobre la base de datos exigen autenticación válida.
- **Evidencia:**

![Seguridad - Acceso anónimo rechazado](./captura/sec9_acceso_anonimo.png)

**Por qué esta configuración mitiga los ataques a servidores expuestos sin autenticación:**

Históricamente, gran parte de los incidentes y ataques de secuestro de datos (*ransomware*) contra instancias de MongoDB ocurrieron en servidores desplegados sin control de acceso habilitado y escuchando en interfaces abiertas, donde cualquier atacante podía conectarse de forma anónima, leer todas las bases de datos, eliminar colecciones completas (`dropDatabase`) y dejar una nota de rescate. Con la configuración aplicada:

1. **Bloqueo del acceso anónimo:** Ningún cliente sin credenciales válidas puede leer, modificar ni eliminar documentos.
2. **Aislamiento de red local (`bind_ip: 127.0.0.1`):** Las instancias no quedan expuestas a conexiones externas no autorizadas.
3. **Principio de mínimo privilegio:** Incluso si la cuenta de aplicación (`app_turnos`) fuera comprometida, no puede ejecutar comandos administrativos (`root`), eliminar colecciones ni acceder a otras bases del servidor.
4. **Autenticación interna con `keyFile`:** Impide que nodos no autorizados se unan al Replica Set `rs_instituto_este` para replicar datos o interferir en elecciones.

---

## 10. Conclusiones

### 10.1. Aprendizajes del proyecto

El desarrollo del proyecto integrador permitió aplicar los principales conceptos de bases de datos NoSQL utilizando MongoDB, desde el diseño del modelo documental hasta la implementación de mecanismos de seguridad, replicación y consistencia.

A través del modelado de documentos y las consultas MQL se comprobó la flexibilidad que ofrece MongoDB para representar información con estructuras anidadas y campos variables. Asimismo, la implementación de transacciones ACID permitió comprender la importancia de garantizar la integridad de los datos durante operaciones críticas, como la reserva y confirmación de turnos médicos.

La configuración del Replica Set `rs_instituto_este` permitió experimentar con mecanismos de alta disponibilidad, comprobar la elección automática de un nuevo nodo primario ante la caída del anterior y verificar la reincorporación del nodo recuperado. Por otra parte, la configuración de autenticación, usuarios y roles permitió aplicar el principio de mínimo privilegio para proteger la información.

### 10.2. Mejoras para una próxima versión

Como posibles mejoras para futuras versiones del proyecto, se identifican los siguientes aspectos:

- **Estandarización de la codificación:** Establecer UTF-8 de forma consistente en todos los scripts para evitar inconvenientes con caracteres especiales en Windows.
- **Automatización de tareas:** Incorporar scripts de PowerShell que automaticen el arranque, la detención y la verificación integral del estado de los nodos del Replica Set.
- **Pruebas automatizadas:** Incorporar pruebas repetibles para validar consultas, transacciones, permisos y escenarios de recuperación ante fallos.
- **Seguridad:** Profundizar las políticas de gestión de credenciales, rotación de claves y auditoría de accesos.

### 10.3. Reflexión final

La realización de este proyecto permitió pasar de los conceptos teóricos a una implementación práctica de una arquitectura NoSQL distribuida. Las pruebas realizadas demostraron la importancia de diseñar correctamente el modelo de datos y configurar los mecanismos de replicación, seguridad y transacciones para construir un sistema confiable y preparado para afrontar situaciones de fallo.
