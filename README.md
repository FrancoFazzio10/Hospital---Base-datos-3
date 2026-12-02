# Instituto medocp---Base-datos-3
## 1. Definición del Dominio del Problema
El proyecto aborda la centralización y optimización del acceso a historias clínicas y la gestión de turnos en un centro medico, sea una clinica, instituto privado u otro. En situaciones de guardia médica o consultas programadas, la velocidad de lectura del historial completo del paciente es un factor crítico.

Los esquemas relacionales tradicionales suelen requerir múltiples combinaciones (*joins*) costosas entre tablas de pacientes, consultas, diagnósticos y coberturas. La solución propuesta utiliza una base de datos orientada a documentos (MongoDB) para consolidar la información médica en lecturas atómicas de alta velocidad, garantizando la flexibilidad requerida para registrar distintas especialidades médicas sin alterar la estructura general.

---

## 2. Esquema de Colecciones (Modelado Conceptual)
A continuación, se detalla la estructura propuesta para los documentos de las colecciones principales del sistema:

### Colección: `pacientes`
```json
{
  "_id": { "$oid": "64f1a2b3c4d5e6f7a8b9c0d1" },
  "dni": "38123456",
  "nombre": "Carlos Mendoza",
  "fecha_nacimiento": "1994-05-12",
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

### Colección: `medicos`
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
  ]
}
```

### Colección: `turnos`
```json
{
  "_id": { "$oid": "64f1a2b3c4d5e6f7a8b9c0d3" },
  "paciente_id": { "$oid": "64f1a2b3c4d5e6f7a8b9c0d1" },
  "medico_id": { "$oid": "64f1a2b3c4d5e6f7a8b9c0d2" },
  "fecha_hora": "2026-08-25T10:00:00Z",
  "estado": "Reservado",


## 3. Fundamentación de la Lógica No Relacional

La arquitectura de datos se diseñó en función de los patrones de acceso más frecuentes en el ámbito de salud:

### 1. Documentos Anidados (*Embedded Data*)
* **Historia Clínica en `pacientes`:** El caso de uso más crítico es la consulta médica. Anidar las atenciones dentro del documento del paciente permite recuperar en una única consulta por DNI o ID toda la información clínica, antecedentes y obra social, evitando *lookups* y reduciendo drásticamente la latencia.
* **Obra Social en `pacientes`:** Los datos de cobertura son propios e inherentes al paciente en cada consulta; no justifican una colección separada.

### 2. Referencias (*Normalized Data*)
* **Médicos (`medicos`):** Los profesionales atienden a múltiples pacientes. Si se embebiera toda la información del médico en cada historia clínica o turno, se generaría una duplicación masiva e inconsistencias al momento de actualizar datos de contacto o matrícula. Por ello, solo se guarda `medico_id`.
* **Turnos (`turnos`):** Los turnos son entidades altamente transaccionales y con un ciclo de vida propio (cambian de estado, se cancelan, se reprograman). Mantenerlos como colección independiente evita sobrepasar el límite de 16 MB por documento en MongoDB y permite indexar consultas eficientes por rangos de fecha y estado de ocupación.
  "motivo_consulta": "Control neumonológico"
}
```

## Pruebas de Consultas y Operaciones (MQL)

### Consultas de Lectura (Paso 3)

#### 1. Coincidencia exacta — Turnos en estado `Reservado`

- **Problema de negocio:** Permitir a recepción o administración listar los turnos que están reservados (aún sin confirmar, atender o cancelar) para gestionar confirmaciones, recordatorios o liberar horarios.
- **Consulta MQL:**

```javascript
db.turnos.find({ estado: "Reservado" })
```

**Evidencia de ejecución:**

![Consulta 1 - Evidencia 1](./captura/consulta1.png)

![Consulta 1 - Evidencia 2](./captura/consulta1.1.png)

---

#### 2. Operadores de comparación (`$gt` y `$in`) — Turnos activos con arancel superior a $25.000

- **Problema de negocio:** Priorizar turnos activos (Reservado o Confirmado) con arancel mayor a 25000 para tareas de facturación, control de copagos o validación de autorizaciones.
- **Consulta MQL:**

```javascript
db.turnos.find({
  arancel: { $gt: 25000 },
  estado: { $in: ["Reservado", "Confirmado"] }
})
```

**Evidencia de ejecución:**

![Consulta 2](./captura/consulta2.png)

---

#### 3. Notación de punto (dot notation) — Pacientes afiliados a OSDE

- **Problema de negocio:** Identificar a todos los pacientes con cobertura en OSDE consultando directamente dentro del subdocumento obra_social para reportes por obra social o auditorías.
- **Consulta MQL:**

```javascript
db.pacientes.find({ "obra_social.nombre": "OSDE" })
```

**Evidencia de ejecución:**

![Consulta 3](./captura/consulta3.png)

![Consulta 3.1](./captura/consulta3.1.png)

![Consulta 3.2](./captura/consulta3.2.png)

![Consulta 3.3](./captura/consulta3.3.png)

---

#### 4. Proyección excluyendo `_id` — Datos resumidos de pacientes de OSDE

- **Problema de negocio:** Obtener únicamente dni, nombre y obra_social.plan (sin `_id` ni toda la historia clínica) para listados rápidos y menor volumen de datos transferidos.
- **Consulta MQL:**

```javascript
db.pacientes.find(
  { "obra_social.nombre": "OSDE" },
  { _id: 0, dni: 1, nombre: 1, "obra_social.plan": 1 }
)
```

**Evidencia de ejecución:**

![Consulta 4](./captura/consulta4.png)

![Consulta 4.1](./captura/consulta4.1.png)

---

#### 5. Filtrado en arreglo con `$elemMatch` — Seguimientos en Endocrinología

- **Problema de negocio:** Encontrar pacientes que posean dentro de su arreglo historia_clinica un mismo registro de atención de Endocrinología cuyo diagnóstico indique control o evolución.
- **Consulta MQL:**

```javascript
db.pacientes.find({
  historia_clinica: {
    $elemMatch: {
      especialidad: "Endocrinología",
      diagnostico: { $regex: "Control|Evolución", $options: "i" }
    }
  }
})
```

**Evidencia de ejecución:**

![Consulta 5](./captura/consulta5.png)

![Consulta 5.1](./captura/consulta5.1.png)

---

### Actualizaciones Atómicas y Eliminación (Paso 4)

#### 1. Actualización de campo y agregado de atributo (`$set`) — Confirmación de turno

- **Problema de negocio:** Actualizar el estado de un turno a `"Confirmado"` y registrar quién lo confirmó (`confirmado_por`) sin sobrescribir el resto del documento.
- **Operación MQL:**

```javascript
db.turnos.updateOne(
  { _id: ObjectId("64f1a2b3c4d5e6f7a8b9c0d3") },
  {
    $set: {
      estado: "Confirmado",
      confirmado_por: "Recepción Central"
    }
  }
)
```

**Evidencia de ejecución:**

![Operación 1 - UpdateOne con $set](./captura/atom1.png)

#### 2. Incremento atómico (`$inc`) — Actualización de contador numérico

- **Problema de negocio:** Incrementar de forma atómica el campo numérico `edad_referencia` del paciente evitando condiciones de carrera y sin alterar otros campos.
- **Operación MQL:**

```javascript
db.pacientes.updateOne(
  { dni: "38123456" },
  {
    $inc: { edad_referencia: 1 }

## Etapa 3: Alta Disponibilidad y Transacciones ACID

### 1. Arquitectura del Replica Set (`rs_instituto_este`)
- **Entorno:** MongoDB 9.0.8 sobre Windows.
- **Topología:** Replica Set `rs_instituto_este` compuesto por tres nodos:
  - `127.0.0.1:27017` (Primario inicial)
  - `127.0.0.1:27018` (Secundario)
  - `127.0.0.1:27019` (Árbitro / Arbiter)
- **Base de datos de dominio:** `Instituto_Medico_del_Este`.

### 2. Prueba de Failover y Persistencia
- Se realizó la prueba de alta disponibilidad deteniendo el nodo primario (`27017`), verificándose la elección y promoción del nodo `27018` a rol `PRIMARY` con participación del árbitro (`27019`).
- Se comprobó posteriormente que `127.0.0.1:27018` mantuvo el rol de primario (`db.hello().primary`) y que la colección `prueba_failover` conservó los **83 documentos** registrados.

### 3. Transacciones ACID Multi-Documento (Reserva de Turnos)
Se diseñó una transacción multi-documento sobre `Instituto_Medico_del_Este` involucrando las colecciones `agendas` y `turnos_confirmados` mediante sesiones (`startSession()` / `startTransaction()`):
- **Flujo de confirmación (`commitTransaction`):** Valida existencia de agenda y cupo disponible, descuenta `cuposDisponibles` en `agendas` (`$inc: -1`) e inserta el turno confirmado en `turnos_confirmados`.
- **Flujo de reversión (`abortTransaction`):** Ante falta de cupos o error de regla de negocio, aborta la transacción para evitar cambios parciales entre colecciones.
- **Nota técnica de ejecución:** Durante las pruebas interactivas en la consola integrada de MongoDB Compass, las operaciones dentro de la sesión transaccional presentaron cancelación de evaluación del worker (`Error: Canceled call to evaluate`), quedando el script documentado como parte del diseño transaccional de la etapa.
  }
)
```

**Evidencia de ejecución:**

![Operación 2 - UpdateOne con $inc](./captura/atom2.png)

#### 3. Eliminación segura (`deleteOne`) — Borrado de turno cancelado

- **Problema de negocio:** Eliminar un turno cancelado únicamente si coinciden tanto su `_id` como `estado: "Cancelado"`, previniendo el borrado accidental de turnos activos o atendidos.
- **Operación MQL:**

```javascript
db.turnos.deleteOne({
  _id: ObjectId("64f1a2b3c4d5e6f7a8b9c107"),
  estado: "Cancelado"
})
```

**Evidencia de ejecución:**
![Operación 3 - DeleteOne](./captura/atom3.png)
