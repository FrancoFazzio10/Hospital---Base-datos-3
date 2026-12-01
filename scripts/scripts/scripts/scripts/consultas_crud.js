// ============================================================================
// PASO 1: BASE DE DATOS Y COLECCIONES DEL INSTITUTO MÉDICO
// ============================================================================

// Selecciona o crea la base de datos del proyecto
use("instituto_medico_db");

// Crea las colecciones definidas en el diseño conceptual
db.createCollection("pacientes");
db.createCollection("medicos");
db.createCollection("turnos");

// ============================================================================
// PASO 3: CONSULTAS DE LECTURA CRÍTICAS (READ)
// ============================================================================

// 1. Filtrado básico por coincidencia exacta:
// Busca todos los turnos cuyo estado exacto sea "Reservado"
db.turnos.find({ estado: "Reservado" });

// 2. Operadores de comparación ($gt y $in):
// Busca turnos con arancel mayor a 25000 y estado dentro de ["Reservado", "Confirmado"]
db.turnos.find({
  arancel: { $gt: 25000 },
  estado: { $in: ["Reservado", "Confirmado"] }
});

// 3. Acceso a propiedades en objetos anidados mediante dot notation:
// Busca pacientes afiliados a la obra social "OSDE" dentro del subdocumento obra_social
db.pacientes.find({ "obra_social.nombre": "OSDE" });

// 4. Proyección de campos específica excluyendo explícitamente _id:
// Devuelve solo nombre, dni y plan de obra social sin incluir _id
db.pacientes.find(
  { "obra_social.nombre": "OSDE" },
  { _id: 0, dni: 1, nombre: 1, "obra_social.plan": 1 }
);

// 5. Filtrado de elementos dentro de un arreglo con $elemMatch:
// Busca pacientes que tengan al menos una atención en historia_clinica de "Endocrinología"
// o con diagnóstico específico usando $elemMatch sobre subdocumentos del arreglo
db.pacientes.find({
  historia_clinica: {
    $elemMatch: {
      especialidad: "Endocrinología",
      diagnostico: { $regex: "Control|Evolución", $options: "i" }
    }
  }
});

// ============================================================================
// PASO 4: ACTUALIZACIONES ATÓMICAS Y ELIMINACIÓN (UPDATE & DELETE)
// ============================================================================

// 1. Modificar un campo simple y añadir una nueva propiedad con $set:
// Cambia el estado del turno a "Confirmado" y agrega el campo "confirmado_por"
db.turnos.updateOne(
  { _id: ObjectId("64f1a2b3c4d5e6f7a8b9c0d3") },
  {
    $set: {
      estado: "Confirmado",
      confirmado_por: "Recepción Central"
    }
  }
);

// 2. Actualización atómica con $inc:
// Incrementa en 1 el contador "edad_referencia" de forma atómica
db.pacientes.updateOne(
  { dni: "38123456" },
  {
    $inc: { edad_referencia: 1 }
  }
);

// 3. Eliminación segura bajo criterio de filtrado estricto:
// Elimina un turno únicamente si coincide su _id y su estado es "Cancelado"
db.turnos.deleteOne({
  _id: ObjectId("64f1a2b3c4d5e6f7a8b9c107"),
  estado: "Cancelado"
});
