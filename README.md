Markdown
# Instituto Médico del Este — Proyecto Integrador NoSQL (Bases de Datos III)

## 1. Presentación
El proyecto corresponde a la base de datos y arquitectura NoSQL del **Instituto Médico del Este** (`Instituto_Medico_del_Este`), diseñada para administrar la agenda médica, la disponibilidad de cupos y la gestión de turnos y atenciones de forma consistente y escalable.

El modelo orientado a documentos de MongoDB se adapta bien a este dominio porque cada entidad (agendas, turnos, pacientes y médicos) reúne información propia del ciclo de atención médica sin exigir esquemas rígidos uniformes para todos los registros, mientras permite coordinar operaciones críticas sobre múltiples documentos mediante transacciones cuando el negocio exige atomicidad.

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

**Patrón de acceso:** consultar la disponibilidad de una agenda y descontar un cupo mediante una actualización atómica con `$inc` (o dentro de la transacción de reserva), verificando previamente que existan cupos disponibles.

**Documento de ejemplo:**

```json
{
  "_id": "AG-001",
  "especialidad": "Neumonología",
  "medico": "Dra. Elena Gómez",
  "cupos_disponibles": 1
}
```


### 5. Colección: `turnos_confirmados`

Almacena los turnos que fueron confirmados mediante el proceso transaccional de reserva. A diferencia de las colecciones cargadas inicialmente, sus documentos se generan dinámicamente al ejecutar el script `transaccion.js`.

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

**Documentos anidados (`obra_social`, `antecedentes` e `historia_clinica` en `pacientes`):**

Se anidan porque forman parte del contexto directo de la ficha del paciente y se consultan habitualmente junto con él al revisar cobertura, antecedentes o historial de consultas. Esta decisión permite recuperar información relacionada en una única consulta, evitando operaciones adicionales.

**Referencias (`paciente_id` y `medico_id` en `turnos`, y `medico_id` dentro de `historia_clinica`):**

Se utilizan referencias mediante `ObjectId` porque las colecciones `pacientes` y `medicos` representan entidades independientes con su propio ciclo de vida. Referenciar evita duplicar datos personales o de contacto en cada turno y permite consultar todos los turnos asociados a un paciente o profesional.

**Separación de agendas (`agendas`):**

La disponibilidad de cupos se administra en una colección independiente para permitir actualizaciones atómicas durante el proceso de reserva. Esto evita modificar directamente los documentos de pacientes o médicos al gestionar la disponibilidad y facilita mantener la consistencia de los cupos mediante transacciones.

**Separación de turnos programados y confirmados (`turnos` y `turnos_confirmados`):**

La colección `turnos` contiene los turnos programados y sus diferentes estados, mientras que `turnos_confirmados` registra las reservas generadas específicamente mediante el proceso transaccional implementado en el script `transaccion.js`. Esta separación permite demostrar el funcionamiento de las operaciones ACID sobre la disponibilidad de agendas y la confirmación de reservas.

### 2.3. Variaciones estructurales justificadas en el dataset

Las colecciones principales cuentan con 10 documentos cada una (`pacientes.json`, `medicos.json` y `turnos.json`) e incluyen variaciones estructurales justificadas por las reglas del dominio.

**1. Paciente pediátrico con tutor:**

El paciente Valentín Sosa (`_id: 64f1a2b3c4d5e6f7a8b9c0e2`) incluye el objeto `datos_tutor`, compuesto por nombre, parentesco y teléfono. Esta información adicional se incorpora porque, al tratarse de un paciente de 5 años, es necesario registrar un adulto responsable. Además, presenta el arreglo `antecedentes` vacío.

**2. Variaciones en la historia clínica:**

Se identifican diferentes estructuras dentro de los documentos de pacientes:

- Mariana López (`_id: 64f1a2b3c4d5e6f7a8b9c0e1`) incorpora el campo `signos_vitales` dentro de una atención cardiológica.
- Roberto Quiroga (`_id: 64f1a2b3c4d5e6f7a8b9c0e3`) posee dos entradas en `historia_clinica`, y la primera incluye el campo `estudios_solicitados`.
- Laura Giménez (`_id: 64f1a2b3c4d5e6f7a8b9c0e4`) mantiene `historia_clinica: []` porque no tiene consultas previas registradas en la carga inicial.

**3. Disponibilidad y atributos variables en médicos:**

Los médicos identificados por las matrículas MN-85241, MN-91204, MN-66319, MN-54890 y MN-82315 presentan variaciones en la cantidad de especialidades (una o dos) y en los días de atención (entre uno y tres días), según la organización de sus agendas. También incorporan campos opcionales como `consultorio`, `anios_experiencia` o `atencion_virtual`, según las características de cada profesional.

**4. Turnos cancelados y telemedicina:**

Los turnos identificados por `_id: 64f1a2b3c4d5e6f7a8b9c103`, `_id: 64f1a2b3c4d5e6f7a8b9c107` y `_id: 64f1a2b3c4d5e6f7a8b9c104` presentan variaciones según su modalidad y estado.

Los turnos en estado `Cancelado` incorporan el campo `motivo_cancelacion`, mientras que el turno con modalidad `Telemedicina` agrega el campo `enlace_consulta`. Estos atributos no son necesarios para los turnos presenciales ordinarios, por lo que se incorporan únicamente cuando corresponde según las reglas del negocio.

## 3. Cambios en el modelo
A lo largo de las distintas fases del proyecto se realizaron modificaciones y ampliaciones sobre el modelo de datos inicial, con el objetivo de adaptarlo a los requerimientos operativos del instituto médico, mejorar la flexibilidad de las estructuras y permitir la implementación de consultas y operaciones transaccionales.

Los principales cambios realizados fueron los siguientes:
- **Incorporación de campos opcionales y variaciones de negocio en los documentos:** Se agregaron atributos específicos según el contexto clínico o administrativo de cada registro. En la colección `pacientes` se incorporaron campos como `edad_referencia` y `datos_tutor`; en `medicos`, atributos como `consultorio`, `anios_experiencia` y `atencion_virtual`; y en `turnos`, campos como `arancel`, `motivo_cancelacion`, `modalidad` y `enlace_consulta`. Estas modificaciones permiten representar diferentes situaciones del negocio sin exigir que todos los documentos contengan los mismos atributos.
- **Incorporación de la gestión de agendas y disponibilidad de cupos:** Se agregó la colección `agendas` para administrar la disponibilidad de turnos por profesional y especialidad. Esta modificación permitió separar el control de cupos de la información de pacientes y médicos, facilitando su consulta y actualización durante el proceso de reserva.
- **Implementación del registro de turnos confirmados:** Se incorporó la colección `turnos_confirmados`, destinada a almacenar las reservas generadas a partir del proceso transaccional de confirmación de turnos. Esta estructura permite registrar las confirmaciones y mantener la relación entre la reserva realizada y los cupos disponibles en la agenda (los detalles operativos de la ejecución transaccional se desarrollan en la sección correspondiente).
- **Refinamiento de atributos operativos en turnos:** Se contemplaron campos de seguimiento y confirmación, como `confirmado_por` —agregado al confirmar un turno mediante actualización con `$set` en `consultas_crud.js`, aunque no figure en los documentos iniciales cargados en `turnos.json`—, para proporcionar mayor trazabilidad a las operaciones administrativas y de recepción. También se incorporaron atributos específicos para gestionar cancelaciones y consultas mediante telemedicina.

En conjunto, estos cambios permitieron evolucionar desde un modelo inicial orientado al almacenamiento de información médica hacia una estructura más completa, flexible y preparada para soportar las operaciones de gestión de turnos y control de disponibilidad del instituto.

4. Arquitectura
El sistema se apoya en un Replica Set de MongoDB denominado rs_instituto_este integrado por tres instancias en 127.0.0.1: dos nodos de datos (27017 y 27018) y un nodo árbitro (27019), con autenticación obligatoria habilitada y autenticación interna entre nodos mediante keyFile.

Plaintext
+-------------------------------------------------------+
|              Aplicación / Cliente mongosh             |
|       (Autenticado como usuario de aplicación)        |
+---------------------------+---------------------------+
                            |
                            v
          +-----------------------------------+
          |      Replica Set: rs_instituto_este      |
          |    (Autenticación interna con keyFile)    |
          +-----+---------------+-------+-----+
                |               |       |
                v               v       v
      +-----------------+ +-----------------+ +-----------------+
      |  Puerto 27017   | |  Puerto 27018   | |  Puerto 27019   |
      |   n1-primario   | |  n2-secundario  | |   n3-arbiter    |
      | [Datos/Replica] | | [Datos/Replica] | | [Voto/Quórum]   |
      +-----------------+ +-----------------+ +-----------------+
Qué muestra: [Completar al revisar la imagen].Qué demuestra: [Completar al revisar la imagen].

## 5. Puesta en marcha y ejecución del proyecto

En esta sección se detallan los procedimientos necesarios para iniciar el entorno MongoDB, configurar el Replica Set, habilitar la seguridad, cargar los datos y ejecutar las operaciones de consulta y transacción de la base de datos `Instituto_Medico_del_Este`.

### 5.1. Requisitos previos

Para ejecutar el proyecto se requiere:
* Windows 11.
* MongoDB Server 9.0.8.
* MongoDB Shell (`mongosh`).
* MongoDB Database Tools (`mongoimport`).
* Archivos JSON con los datos iniciales en `./scripts/data/`.
* PowerShell.

La arquitectura utiliza tres instancias locales de MongoDB:

| Instancia | Puerto | Directorio de datos | Función |
| :--- | :---: | :--- | :--- |
| Nodo 1 | `27017` | `C:\mongo-rs\n1-primario` | Nodo de datos |
| Nodo 2 | `27018` | `C:\mongo-rs\n2-secundario` | Nodo de datos |
| Nodo 3 | `27019` | `C:\mongo-rs\n3-arbiter` | Árbitro |

* **Nombre del Replica Set:** `rs_instituto_este`
* **Base de datos:** `Instituto_Medico_del_Este`

### 5.2. Configuración de seguridad e inicio de las instancias

Antes de iniciar las instancias se genera un archivo `KeyFile`, utilizado para la autenticación interna entre los miembros del Replica Set. El archivo se encuentra en:

`C:\mongo-rs\seguridad\keyfile`

El `KeyFile` contiene una clave aleatoria codificada en Base64. Debe mantenerse protegido y no debe compartirse ni incorporarse al repositorio del proyecto.

Para iniciar las tres instancias se utiliza PowerShell con el ejecutable `mongod.exe`, habilitando la autenticación y especificando el mismo archivo `KeyFile` para los tres nodos:
* **Ejecutable:** `C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe`
* **Replica Set:** `rs_instituto_este`
* **Dirección de escucha:** `127.0.0.1`
* **Autenticación:** habilitada mediante `--auth`
* **Autenticación interna:** habilitada mediante `--keyFile`

Se inicia cada instancia utilizando su propio directorio de datos y puerto correspondiente:

```powershell
$bytes = New-Object byte[] 256 [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[System.IO.File]::WriteAllText("C:\mongo-rs\seguridad\keyfile", [Convert]::ToBase64String($bytes), [System.Text.Encoding]::ASCII)

$keyPath = "C:\mongo-rs\seguridad\keyfile"
$mongod = "C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe"

Start-Process $mongod -ArgumentList "--replSet rs_instituto_este --port 27017 --dbpath C:\mongo-rs\n1-primario --bind_ip 127.0.0.1 --keyFile $keyPath --auth"
Start-Process $mongod -ArgumentList "--replSet rs_instituto_este --port 27018 --dbpath C:\mongo-rs\n2-secundario --bind_ip 127.0.0.1 --keyFile $keyPath --auth"
Start-Process $mongod -ArgumentList "--replSet rs_instituto_este --port 27019 --dbpath C:\mongo-rs\n3-arbiter --bind_ip 127.0.0.1 --keyFile $keyPath --auth"
Una vez iniciados los procesos, se verifica que los tres puertos estén escuchando mediante PowerShell:PowerShellGet-NetTCPConnection -LocalPort 27017,27018,27019 -State Listen
El resultado permite comprobar que las tres instancias se encuentran activas.Evidencia: insertar captura del inicio de las instancias y de la verificación de los puertos (1_2.png).5.3. Inicialización y verificación del Replica SetLa inicialización del Replica Set se realizó mediante el comando rs.initiate(), definiendo los tres miembros de la arquitectura. Este procedimiento se ejecuta únicamente durante la primera configuración del conjunto y no debe repetirse si el Replica Set ya se encuentra inicializado.La configuración quedó definida de la siguiente manera:IdentificadorDirecciónConfiguración0127.0.0.1:27017Nodo de datos1127.0.0.1:27018Nodo de datos2127.0.0.1:27019ÁrbitroLuego de la inicialización, se verificó el estado del conjunto mediante:JavaScriptrs.status()
El resultado obtenido confirmó:Nodo 27017: PRIMARY.Nodo 27018: SECONDARY.Nodo 27019: ARBITER.Los tres miembros presentan health: 1.El conjunto cuenta con tres miembros votantes y requiere dos votos para alcanzar la mayoría.También se consultó la configuración mediante:JavaScriptrs.conf()
Esta consulta permitió verificar que los nodos 27017 y 27018 tienen priority: 1, mientras que el árbitro 27019 tiene arbiterOnly: true y priority: 0. El árbitro participa en las elecciones, pero no almacena información de la base de datos ni puede convertirse en PRIMARY.Evidencias:Captura del resultado de rs.status().Captura del resultado de rs.conf().5.4. Configuración de usuarios y control de acceso (RBAC)Con el objetivo de proteger el acceso a la base de datos, se implementó un esquema de seguridad basado en usuarios y roles mediante el script:./scripts/01_seguridad_roles.jsEl script realiza las siguientes operaciones:Crea el usuario administrador admin_instituto en la base de datos admin, asignándole el rol root.Crea el rol personalizado rol_reserva_turnos en Instituto_Medico_del_Este.Define los permisos específicos del rol sobre las colecciones involucradas en la reserva de turnos.Crea el usuario de aplicación app_turnos y le asigna el rol personalizado.Los permisos del rol rol_reserva_turnos son:ColecciónPermisosagendasfind, updateturnos_confirmadosfind, insertDe esta manera, el usuario de aplicación cuenta con permisos limitados a las operaciones necesarias para consultar agendas, actualizar cupos y registrar turnos confirmados. El usuario administrador se utiliza para las tareas de administración, configuración y preparación de datos que requieren permisos superiores.Importante: las contraseñas se mantienen fuera del README.md y del repositorio. Deben utilizarse las credenciales configuradas en el entorno local.Evidencia: insertar captura de la creación y consulta de usuarios y roles.5.5. Carga inicial de datosUna vez configurada la seguridad y creada la base de datos, se realiza la importación de los documentos JSON correspondientes a las colecciones iniciales desde la raíz del repositorio utilizando rutas relativas. Las colecciones principales son:pacientes (./scripts/data/pacientes.json)medicos (./scripts/data/medicos.json)turnos (./scripts/data/turnos.json)La importación se realiza mediante la herramienta mongoimport (o mediante carga desde mongosh leyendo los archivos de ./scripts/data/):PowerShellmongoimport --uri "mongodb://admin_instituto:<CLAVE_ADMIN>@127.0.0.1:27017,127.0.0.1:27018,127.0.0.1:27019/Instituto_Medico_del_Este?replicaSet=rs_instituto_este&authSource=admin" --collection pacientes --file "./scripts/data/pacientes.json" --jsonArray
mongoimport --uri "mongodb://admin_instituto:<CLAVE_ADMIN>@127.0.0.1:27017,127.0.0.1:27018,127.0.0.1:27019/Instituto_Medico_del_Este?replicaSet=rs_instituto_este&authSource=admin" --collection medicos --file "./scripts/data/medicos.json" --jsonArray
mongoimport --uri "mongodb://admin_instituto:<CLAVE_ADMIN>@127.0.0.1:27017,127.0.0.1:27018,127.0.0.1:27019/Instituto_Medico_del_Este?replicaSet=rs_instituto_este&authSource=admin" --collection turnos --file "./scripts/data/turnos.json" --jsonArray
Se utiliza el usuario administrador para esta operación porque el rol personalizado de la aplicación no cuenta con permisos de inserción sobre las colecciones iniciales. El parámetro --jsonArray se utiliza cuando el archivo contiene un arreglo JSON de documentos. Una vez finalizada la importación, se verifica la existencia de los documentos mediante consultas desde mongosh.Evidencia: insertar captura de la importación y de la verificación de los documentos cargados.5.6. Ejecución de operaciones CRUDPara comprobar el funcionamiento de las operaciones sobre las colecciones se utiliza el script ./scripts/consultas_crud.js (y/o comandos directos en mongosh sobre Instituto_Medico_del_Este):PowerShellmongosh "mongodb://admin_instituto:<CLAVE_ADMIN>@127.0.0.1:27017,127.0.0.1:27018,127.0.0.1:27019/Instituto_Medico_del_Este?replicaSet=rs_instituto_este&authSource=admin" --file "./scripts/consultas_crud.js"
Este archivo contiene las operaciones de consulta y modificación de documentos implementadas para el proyecto sobre la base Instituto_Medico_del_Este, demostrando el uso de MQL:Consultas de documentos mediante find() y filtros.Búsquedas con criterios específicos.Proyección de campos.Ordenamiento de resultados.Inserción, actualización y eliminación de documentos, cuando corresponda a las operaciones definidas en el script.El objetivo es demostrar la manipulación de documentos y la recuperación de información de acuerdo con las necesidades del sistema médico. La ejecución se realiza una vez cargados los datos iniciales, para garantizar que las consultas y modificaciones trabajen sobre documentos existentes.Evidencia: insertar capturas de las consultas y operaciones CRUD ejecutadas, mostrando los resultados obtenidos.5.7. Ejecución de la transacción ACIDPara demostrar la integridad de las operaciones de reserva de turnos se implementó una transacción multi-documento mediante el script ./scripts/02_transaccion_reserva_turno.js:PowerShellmongosh "mongodb://admin_instituto:<CLAVE_ADMIN>@127.0.0.1:27017,127.0.0.1:27018,127.0.0.1:27019/Instituto_Medico_del_Este?replicaSet=rs_instituto_este&authSource=admin" --file "./scripts/02_transaccion_reserva_turno.js"
La transacción involucra las colecciones agendas y turnos_confirmados, controlando la disponibilidad de cupos de una agenda y registrando el turno confirmado dentro de una misma transacción con:readConcern: snapshot: permite trabajar con una vista consistente de los datos durante la transacción.writeConcern: majority: solicita que las escrituras sean reconocidas por la mayoría de los miembros votantes correspondientes.El script contempla dos escenarios:Escenario 1: Transacción exitosa (COMMIT)Se prepara la agenda AG-001 con dos cupos disponibles (cupos_disponibles: 2).Se inicia una sesión y una transacción.Se verifica que existan cupos disponibles.Se descuenta un cupo de la agenda.Se inserta el turno en turnos_confirmados.Se confirma la transacción mediante commitTransaction().Resultado: el cupo disponible pasa de 2 a 1 y se registra 1 turno confirmado.Escenario 2: Transacción fallida (ABORT)Se inicia una nueva transacción sobre la misma agenda.Se descuenta temporalmente el cupo restante.Se intenta insertar un segundo turno.Se provoca un error simulado a mitad de la transacción (por ejemplo, rechazo de validación de cobertura) y se ejecuta abortTransaction().Resultado: MongoDB revierte las modificaciones realizadas dentro de la transacción fallida, manteniendo la consistencia del estado previo (cupos_disponibles: 1 y 1 turno confirmado en la prueba registrada).ElementoEstado tras los escenariosAgenda AG-0011 cupo disponible (cupos_disponibles: 1)Turnos confirmados1 documentoPrimera transacciónCOMMITSegunda transacciónABORTDe esta manera se demuestra que las operaciones relacionadas con la reserva se ejecutan de forma atómica: si una parte de la transacción falla, los cambios realizados dentro de ella no quedan aplicados. La preparación inicial de la agenda y la limpieza de turnos anteriores forman parte del script, por lo que se ejecuta con un usuario con permisos suficientes para actualizar agendas y eliminar documentos de turnos_confirmados.Evidencias:Captura del escenario exitoso con COMMIT y del escenario fallido con ABORT (image_3b6a9f.png).Captura de la verificación final de la agenda y de los turnos confirmados.5.8. Consideraciones para la reproducción del proyectoPara reproducir correctamente el entorno se debe respetar el siguiente orden:Iniciar las tres instancias de MongoDB (27017, 27018 y 27019).Verificar que los puertos 27017, 27018 y 27019 estén activos en Listen.Comprobar el estado del Replica Set (rs.status()).Crear los usuarios y roles (./scripts/01_seguridad_roles.js), si todavía no existen.Importar los archivos JSON iniciales desde ./scripts/data/.Ejecutar las operaciones CRUD (./scripts/consultas_crud.js).Ejecutar el script de transacciones ACID (./scripts/02_transaccion_reserva_turno.js).La inicialización del Replica Set y la creación de usuarios se realizan una sola vez, salvo que se reconstruya el entorno desde cero. Los scripts y archivos JSON deben encontrarse en las rutas correspondientes del proyecto, y las credenciales y el archivo KeyFile deben permanecer protegidos y fuera del repositorio.

6. Consultas MQL
Todas las consultas se encuentran comentadas en scripts/consultas.js y se ejecutan contra el replica set con el usuario de aplicación.

Consultas de lectura (5)
Filtro por coincidencia exacta:

Problema de negocio: [Indicar qué necesidad del instituto resuelve esta consulta].

JavaScript
// [Pegar aquí consulta 1 de lectura desde scripts/consultas.js]
Qué muestra: [Completar al revisar la imagen].Qué demuestra: [Completar al revisar la imagen].

Operadores de comparación ($gt, $lt, $in, etc.):

Problema de negocio: [Indicar qué necesidad del instituto resuelve esta consulta].

JavaScript
// [Pegar aquí consulta 2 de lectura desde scripts/consultas.js]
Qué muestra: [Completar al revisar la imagen].Qué demuestra: [Completar al revisar la imagen].

Propiedades anidadas con notación de punto:

Problema de negocio: [Indicar qué necesidad del instituto resuelve esta consulta].

JavaScript
// [Pegar aquí consulta 3 de lectura desde scripts/consultas.js]
Qué muestra: [Completar al revisar la imagen].Qué demuestra: [Completar al revisar la imagen].

Proyección excluyendo _id:

Problema de negocio: [Indicar qué necesidad del instituto resuelve esta consulta].

JavaScript
// [Pegar aquí consulta 4 de lectura desde scripts/consultas.js]
Qué muestra: [Completar al revisar la imagen].Qué demuestra: [Completar al revisar la imagen].

Filtro sobre elementos de una lista con $all o $elemMatch:

Problema de negocio: [Indicar qué necesidad del instituto resuelve esta consulta].

JavaScript
// [Pegar aquí consulta 5 de lectura desde scripts/consultas.js]
Qué muestra: [Completar al revisar la imagen].Qué demuestra: [Completar al revisar la imagen].

Operaciones de escritura (3)
Actualización con $set (modificar campo y agregar propiedad nueva):

Problema de negocio: [Indicar qué necesidad del instituto resuelve esta operación].

JavaScript
// [Pegar aquí operación 1 de escritura ($set) desde scripts/consultas.js]
Qué muestra: [Completar al revisar la imagen].Qué demuestra: [Completar al revisar la imagen].

Actualización atómica con $inc:

Problema de negocio: [Indicar qué necesidad del instituto resuelve esta operación].

JavaScript
// [Pegar aquí operación 2 de escritura ($inc) desde scripts/consultas.js]
Qué muestra: [Completar al revisar la imagen].Qué demuestra: [Completar al revisar la imagen].

Eliminación segura (deleteOne o deleteMany) verificada previamente:

Problema de negocio: [Indicar qué necesidad del instituto resuelve esta operación].

JavaScript
// [Pegar aquí operación 3 de escritura (deleteOne/deleteMany) desde scripts/consultas.js]
Qué muestra: [Completar al revisar la imagen].Qué demuestra: [Completar al revisar la imagen].

## 6. Consultas MQL

Todas las operaciones se encuentran documentadas y ejecutadas en el archivo `./scripts/consultas_crud.js`, sobre la base de datos `Instituto_Medico_del_Este`, utilizando MongoDB y el Replica Set `rs_instituto_este` (en los fragmentos se utiliza la variable `dbProyecto` referenciada a `Instituto_Medico_del_Este` dentro del script).

Se desarrollaron cinco consultas de lectura y tres operaciones de escritura, aplicando diferentes operadores del lenguaje MQL para resolver situaciones relacionadas con la gestión de pacientes, médicos y turnos del Instituto Médico del Este.

### 6.1. Consultas de lectura (5)

#### 1. Filtro por coincidencia exacta — Turnos en estado "Reservado"

**Problema de negocio:** Listar los turnos que actualmente se encuentran en estado "Reservado", para facilitar las tareas de recepción, confirmación de citas y seguimiento de turnos pendientes.

**Consulta MQL:**

```javascript
dbProyecto.turnos.find({ estado: "Reservado" });
Qué muestra: Los documentos de la colección turnos cuyo campo estado coincide exactamente con el valor "Reservado".

Qué demuestra: La recuperación de documentos mediante un filtro de igualdad exacta, permitiendo localizar registros según el estado de un turno.

Evidencia de ejecución:

2. Operadores de comparación ($gt y $in) — Turnos con arancel superior a $25.000
Problema de negocio: Identificar los turnos reservados o confirmados cuyo arancel sea superior a $25.000, facilitando tareas administrativas de facturación y control de prestaciones.

Consulta MQL:

JavaScript
dbProyecto.turnos.find({
  arancel: { $gt: 25000 },
  estado: { $in: ["Reservado", "Confirmado"] }
});
Qué muestra: Los turnos cuyo campo arancel supera estrictamente los 25.000 y cuyo estado pertenece a los valores "Reservado" o "Confirmado".

Qué demuestra: La combinación de operadores de comparación ($gt) y pertenencia a una lista ($in) dentro de un mismo filtro, permitiendo establecer múltiples condiciones de búsqueda.

Evidencia de ejecución:

3. Notación de punto (dot notation) — Pacientes afiliados a OSDE
Problema de negocio: Identificar a los pacientes que poseen cobertura médica en OSDE, consultando directamente el subdocumento obra_social, para facilitar reportes administrativos y consultas por cobertura médica.

Consulta MQL:

JavaScript
dbProyecto.pacientes.find({
  "obra_social.nombre": "OSDE"
});
Qué muestra: Los documentos de la colección pacientes cuyo campo anidado obra_social.nombre contiene el valor "OSDE".

Qué demuestra: El acceso a campos internos de subdocumentos mediante notación de punto (dot notation), característica del modelo documental de MongoDB.

Evidencia de ejecución:

4. Proyección de campos — Datos resumidos de pacientes de OSDE
Problema de negocio: Obtener información puntual de los pacientes afiliados a OSDE para generar listados administrativos, evitando recuperar información clínica que no resulta necesaria para esta consulta.

Consulta MQL:

JavaScript
dbProyecto.pacientes.find(
  { "obra_social.nombre": "OSDE" },
  {
    _id: 0,
    dni: 1,
    nombre: 1,
    "obra_social.plan": 1
  }
);
Qué muestra: Únicamente los campos dni, nombre y obra_social.plan, excluyendo el identificador _id y el resto de los atributos del documento.

Qué demuestra: El uso de proyecciones para incluir (1) o excluir (0) campos específicos en los resultados. La exclusión de _id es compatible con una proyección de inclusión.

Evidencia de ejecución:

5. Filtrado en arreglo con $elemMatch — Seguimientos en Endocrinología
Problema de negocio: Encontrar pacientes que posean dentro de su arreglo historia_clinica al menos un registro de atención correspondiente a Endocrinología, cuyo diagnóstico contenga las palabras "Control" o "Evolución".

Consulta MQL:

JavaScript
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
Qué muestra: Los pacientes que contienen al menos un elemento del arreglo historia_clinica donde coinciden simultáneamente la especialidad "Endocrinología" y un diagnóstico que contiene alguno de los términos indicados.

Qué demuestra: El uso de $elemMatch para aplicar múltiples condiciones sobre un mismo elemento de un arreglo, evitando coincidencias incorrectas entre distintos registros. También se utiliza $regex para buscar patrones de texto y $options: "i" para ignorar diferencias entre mayúsculas y minúsculas.

Evidencia de ejecución:

6.2. Operaciones de escritura (3)
1. Actualización con $set — Confirmación de turno
Problema de negocio: Actualizar el estado de un turno a "Confirmado" y registrar quién realizó la confirmación, conservando los demás datos del documento.

Operación MQL:

JavaScript
dbProyecto.turnos.updateOne(
  { _id: ObjectId("64f1a2b3c4d5e6f7a8b9c0d3") },
  {
    $set: {
      estado: "Confirmado",
      confirmado_por: "Recepción Central"
    }
  }
);
Qué muestra: El resultado de updateOne, indicando la cantidad de documentos encontrados y modificados.

Qué demuestra: La modificación de campos existentes y la incorporación de un nuevo campo mediante $set, sin sobrescribir el documento completo.

Evidencia de ejecución:

2. Actualización atómica con $inc — Incremento de edad de referencia
Problema de negocio: Incrementar en una unidad el campo numérico edad_referencia de un paciente, demostrando una modificación aritmética realizada directamente en MongoDB.

Operación MQL:

JavaScript
dbProyecto.pacientes.updateOne(
  { dni: "38123456" },
  {
    $inc: {
      edad_referencia: 1
    }
  }
);
Qué muestra: El resultado de updateOne después de incrementar en una unidad el valor de edad_referencia del paciente identificado mediante su DNI.

Qué demuestra: El uso del operador $inc para incrementar valores numéricos de forma atómica en el servidor, sin necesidad de recuperar previamente el documento para realizar el cálculo.

Evidencia de ejecución:

3. Eliminación controlada con deleteOne — Borrado de turno cancelado
Problema de negocio: Eliminar un turno cancelado únicamente cuando coincidan su identificador y su estado, evitando borrar accidentalmente turnos activos.

Operación MQL:

JavaScript
dbProyecto.turnos.deleteOne({
  _id: ObjectId("64f1a2b3c4d5e6f7a8b9c107"),
  estado: "Cancelado"
});
Qué muestra: El resultado de deleteOne, indicando si se eliminó un documento que cumplía simultáneamente ambas condiciones.

Qué demuestra: El uso de un filtro compuesto para realizar eliminaciones controladas, combinando el identificador único del documento con una condición sobre su estado.

Evidencia de ejecución:

6.3. Conclusión de las operaciones MQL
Las consultas y operaciones desarrolladas permiten demostrar el manejo del lenguaje MQL de MongoDB aplicado a las necesidades del Instituto Médico del Este.

Las consultas de lectura permiten recuperar información mediante filtros simples y compuestos, consultar campos anidados, limitar los datos devueltos y evaluar elementos dentro de arreglos.

Por otra parte, las operaciones de escritura permiten modificar documentos mediante operadores específicos, realizar incrementos atómicos y eliminar registros bajo condiciones controladas.

En conjunto, estas operaciones demuestran la capacidad de MongoDB para gestionar información documental de manera flexible, permitiendo realizar consultas y modificaciones adaptadas a los requerimientos del sistema de gestión médica.

## 7. Bitácora del failover

Durante la prueba de alta disponibilidad se ejecutó una inserción continua contra el Replica Set `rs_instituto_este` y se detuvo el nodo primario (`27017`). Con el nodo secundario (`27018`) y el árbitro (`27019`) activos, el conjunto mantuvo quórum y eligió automáticamente a `27018` como nuevo primario escribible (`isWritablePrimary: true`), conservando la integridad de los datos en `Instituto_Medico_del_Este` (`AG-001` y `turnos`) y permitiendo luego la reincorporación de `27017` como secundario.

### 7.1. Caída del nodo primario (`27017`) y mantenimiento del quórum
* **Qué muestra:** La detención o interrupción del nodo `127.0.0.1:27017` durante la actividad sobre `rs_instituto_este`, permaneciendo activos `127.0.0.1:27018` y el árbitro `127.0.0.1:27019`.
* **Qué demuestra:** Que el conjunto conserva la mayoría de votos necesaria (2 de 3 miembros) frente a la caída del primario original para iniciar una nueva elección.
* **Evidencia:** *Captura no disponible en el repositorio; documentar salida de detención de `27017` si se repite la prueba.*

### 7.2. Elección automática del nuevo primario (`27018`)
* **Qué muestra:** La evaluación de `db.hello()` mediante `mongosh --eval` sobre `127.0.0.1:27018`, devolviendo `isWritablePrimary: true` y `secondary: false`.
* **Qué demuestra:** Que el Replica Set promovió automáticamente al nodo `27018` como primario escribible tras la pérdida del nodo `27017`.
* **Evidencia:**

![Failover - Nuevo primario 27018](./captura/Captura%20de%20pantalla%202026-12-03%20040047.png)

### 7.3. Verificación de integridad de datos en `Instituto_Medico_del_Este`
* **Qué muestra:** La consulta sobre `127.0.0.1:27018` en `Instituto_Medico_del_Este` listando las colecciones (`agendas`, `pacientes`, `medicos`, `turnos_confirmados`, `turnos`), el documento `AG-001` (`cupos_disponibles: 1`) y el conteo/detalle de `turnos` (`total: 10`).
* **Qué demuestra:** Que la base de datos y las colecciones operativas mantienen su consistencia tras el cambio de primario sin pérdida de documentos.
* **Evidencia:**

![Failover - Verificación de datos en 27018](./captura/Captura%20de%20pantalla%202026-12-03%20040307.png)

### 7.4. Reincorporación del nodo `27017` como secundario
* **Qué muestra:** El relanzamiento del proceso `mongod.exe` en el puerto `27017` (`C:\mongo-rs\n1-primario`, `--replSet rs_instituto_este`, `--keyFile`) y la verificación mediante `db.hello()` con `isWritablePrimary: false`, `secondary: true` y `me: 127.0.0.1:27017`.
* **Qué demuestra:** Que el nodo `27017` se reincorpora correctamente al Replica Set como secundario sin desplazar al nuevo primario activo.
* **Evidencia:**

![Failover - Reincorporación de 27017 como secundario](./captura/Captura%20de%20pantalla%202026-12-03%20041304.png)

## 8. Transacción ACID

El proceso de reserva y confirmación de turnos se implementó en el archivo `scripts/02_transaccion_reserva_turno.js`, utilizando sesiones y transacciones de MongoDB mediante los métodos `startTransaction()`, `commitTransaction()` y `abortTransaction()`.

Las operaciones se realizan sobre la base de datos `Instituto_Medico_del_Este`, utilizando las colecciones `agendas` y `turnos_confirmados`. Para garantizar la consistencia de las operaciones, se configuraron los niveles de lectura `snapshot` y escritura `majority`.

Se implementaron dos escenarios para comprobar el comportamiento transaccional:

- **Escenario de éxito (`COMMIT`):** Se verifica la disponibilidad de cupos en la agenda `AG-001`, se descuenta un cupo y se registra el turno en `turnos_confirmados`. Al finalizar correctamente, se confirma la transacción mediante `commitTransaction()`.
- **Escenario de fallo (`ABORT`):** Se provoca intencionalmente un error durante el proceso de reserva. La transacción se cancela mediante `abortTransaction()`, revirtiendo las modificaciones realizadas dentro de ella.

### 8.1. Escenario de éxito (`COMMIT`)

- **Qué muestra:** La ejecución de la reserva del turno para el paciente de prueba, mostrando la actualización de la agenda `AG-001` y la inserción del documento correspondiente en `turnos_confirmados`.
- **Qué demuestra:** Que las operaciones de actualización de cupos e inserción del turno se confirman conjuntamente. La agenda queda con un cupo disponible (`cupos_disponibles: 1`) y el turno queda registrado con estado `CONFIRMADO`.

**Evidencia:**

[Insertar captura del escenario exitoso y del estado de los documentos antes y después de la transacción].

### 8.2. Escenario de fallo (`ABORT`)

- **Qué muestra:** La ejecución del escenario de error provocado intencionalmente durante la reserva, la cancelación de la transacción mediante `abortTransaction()` y la consulta del estado de las colecciones luego del aborto.
- **Qué demuestra:** Que las operaciones parciales realizadas durante el intento fallido no quedan persistidas. Los datos conservan el estado que tenían antes de iniciar esa transacción, evitando modificaciones incompletas en la agenda y en los turnos confirmados.

**Evidencia:**

[Insertar captura del escenario fallido, el mensaje de ABORT y la comparación del estado de los documentos antes y después de la transacción].

## 8. Transacción ACID

El proceso de reserva y confirmación de turnos se implementó en el archivo `scripts/02_transaccion_reserva_turno.js`, utilizando sesiones y transacciones de MongoDB mediante los métodos `startTransaction()`, `commitTransaction()` y `abortTransaction()`.

Las operaciones se realizan sobre la base de datos `Instituto_Medico_del_Este`, utilizando las colecciones `agendas` y `turnos_confirmados`. Para garantizar la consistencia de las operaciones, se configuraron los niveles de lectura `snapshot` y escritura `majority`.

Se implementaron dos escenarios para comprobar el comportamiento transaccional:

- **Escenario de éxito (`COMMIT`):** Se verifica la disponibilidad de cupos en la agenda `AG-001`, se descuenta un cupo y se registra el turno en `turnos_confirmados`. Al finalizar correctamente, se confirma la transacción mediante `commitTransaction()`.
- **Escenario de fallo (`ABORT`):** Se provoca intencionalmente un error durante el proceso de reserva. La transacción se cancela mediante `abortTransaction()`, revirtiendo las modificaciones realizadas dentro de ella.

### 8.1. Escenario de éxito (`COMMIT`)

- **Qué muestra:** La ejecución de la reserva del turno para el paciente de prueba, mostrando la actualización de la agenda `AG-001` y la inserción del documento correspondiente en `turnos_confirmados`.
- **Qué demuestra:** Que las operaciones de actualización de cupos e inserción del turno se confirman conjuntamente. La agenda queda con un cupo disponible (`cupos_disponibles: 1`) y el turno queda registrado con estado `CONFIRMADO`.

**Evidencia:**

[Insertar captura del escenario exitoso y del estado de los documentos antes y después de la transacción].

### 8.2. Escenario de fallo (`ABORT`)

- **Qué muestra:** La ejecución del escenario de error provocado intencionalmente durante la reserva, la cancelación de la transacción mediante `abortTransaction()` y la consulta del estado de las colecciones luego del aborto.
- **Qué demuestra:** Que las operaciones parciales realizadas durante el intento fallido no quedan persistidas. Los datos conservan el estado previo al inicio de la segunda transacción, evitando modificaciones incompletas en la agenda y en los turnos confirmados

**Evidencia:**

[Insertar captura del escenario fallido, el mensaje de ABORT y la comparación del estado de los documentos antes y después de la transacción].

### 8.3. Conclusión

La implementación demuestra el uso de transacciones ACID en MongoDB sobre un Replica Set. El escenario exitoso confirma las operaciones de manera atómica mediante `COMMIT`, mientras que el escenario fallido revierte los cambios parciales mediante `ABORT`.

De esta manera, se evita que una reserva incompleta modifique los cupos disponibles o genere registros de turnos inconsistentes.


## 9. Reporte de seguridad

El Replica Set `rs_instituto_este` se encuentra configurado con autenticación obligatoria mediante `--auth` y autenticación interna entre sus miembros mediante un archivo compartido `keyFile`.

Estas medidas permiten controlar el acceso a la base de datos y validar la comunicación entre los nodos del Replica Set. Las credenciales y el archivo `keyFile` se mantienen fuera del repositorio para evitar la exposición de información sensible.

### 9.1. Usuarios, roles y principio de mínimo privilegio

Se configuraron dos usuarios con responsabilidades diferenciadas:

- **Usuario administrador (`admin_instituto` en `admin`):** cuenta con el rol integrado `root`. Se utiliza para tareas administrativas, configuración, mantenimiento y gestión de usuarios y permisos.
- **Usuario de aplicación (`app_turnos` en `Instituto_Medico_del_Este`):** cuenta con el rol personalizado `rol_reserva_turnos`, que otorga permisos específicos sobre las colecciones necesarias para la gestión de reservas.

Los privilegios del usuario de aplicación son los siguientes:

| Colección | Permisos |
|---|---|
| `agendas` | `find`, `update` |
| `turnos_confirmados` | `find`, `insert` |

El usuario de aplicación no posee privilegios administrativos ni permisos de acceso irrestricto a todas las colecciones. Por ejemplo, no tiene permisos para eliminar documentos ni para modificar las colecciones `pacientes`, `medicos` y `turnos`.

Esta separación aplica el principio de mínimo privilegio, limitando los permisos de cada cuenta a las funciones que necesita realizar.

### 9.2. Prueba de acceso anónimo rechazado y mitigación de riesgos

Se configuró MongoDB para exigir autenticación antes de permitir el acceso a las operaciones protegidas de la base de datos.

La validación de esta medida se realiza mediante un intento de conexión o consulta sin proporcionar credenciales. El servidor debe rechazar las operaciones que requieren autenticación, evitando el acceso no autorizado a la información almacenada.

- **Qué muestra:** El intento de conexión o consulta sin credenciales contra una instancia del Replica Set y el mensaje de error devuelto por MongoDB.
- **Qué demuestra:** Que la autenticación se encuentra activa y que un cliente sin credenciales válidas no puede realizar operaciones protegidas sobre la base de datos.

**Evidencia:**

[Insertar captura del intento de acceso anónimo rechazado].

### 9.3. Conclusión de seguridad

La implementación incorpora autenticación obligatoria, autenticación interna entre los nodos y separación de privilegios mediante roles personalizados.

El uso de cuentas diferenciadas permite reducir los riesgos asociados al acceso no autorizado y limita el alcance de las operaciones que puede realizar una cuenta de aplicación comprometida.

## 10. Conclusiones

### 10.1. Aprendizajes del proyecto
El desarrollo del proyecto integrador permitió aplicar los principales conceptos de bases de datos NoSQL utilizando MongoDB, desde el diseño del modelo documental hasta la implementación de mecanismos de seguridad, replicación y consistencia.

A través del modelado de documentos y las consultas MQL se comprobó la flexibilidad que ofrece MongoDB para representar información con estructuras anidadas y campos variables. Asimismo, la implementación de transacciones ACID permitió comprender la importancia de garantizar la integridad de los datos durante operaciones críticas, como la reserva y confirmación de turnos médicos.

La configuración del Replica Set `rs_instituto_este` permitió experimentar con mecanismos de alta disponibilidad, comprobar la elección automática de un nuevo nodo primario ante la caída del anterior y verificar la reincorporación del nodo recuperado.

Por otra parte, la configuración de autenticación, usuarios y roles permitió aplicar el principio de mínimo privilegio y comprender la importancia de proteger la información mediante controles de acceso.

En conjunto, el proyecto permitió comprobar cómo MongoDB combina flexibilidad de esquema, consistencia transaccional, replicación y tolerancia a fallos cuando estos mecanismos se configuran adecuadamente.

### 10.2. Mejoras para una próxima versión
Como posibles mejoras para futuras versiones del proyecto, se identifican los siguientes aspectos:

* **Estandarización de la codificación:** Establecer UTF-8 en todos los archivos y scripts para evitar inconvenientes con caracteres especiales, especialmente en entornos Windows.
* **Automatización de tareas:** Desarrollar scripts que simplifiquen el arranque, la detención y la verificación del estado de los nodos del Replica Set.
* **Pruebas automatizadas:** Incorporar pruebas repetibles para validar consultas, transacciones, permisos y escenarios de recuperación ante fallos.
* **Seguridad:** Profundizar las políticas de gestión de credenciales, rotación de claves y auditoría de accesos.
* **Documentación:** Ampliar la documentación de los procedimientos operativos y agregar evidencias de cada escenario para facilitar la reproducción y el mantenimiento del entorno.

### 10.3. Reflexión final
La realización de este proyecto permitió pasar de los conceptos teóricos a una implementación práctica de una arquitectura NoSQL distribuida. Las pruebas realizadas demostraron la importancia de diseñar correctamente el modelo de datos y configurar los mecanismos de replicación, seguridad y transacciones para construir un sistema confiable y preparado para afrontar situaciones de fallo.