// ============================================================================
// BASE DE DATOS Y COLECCIONES - INSTITUTO MÉDICO DEL ESTE
// ============================================================================

const dbProyecto = db.getSiblingDB("Instituto_Medico_del_Este");

// Crea las colecciones del modelo si aún no existen
["pacientes", "medicos", "turnos"].forEach((col) => {
  if (!dbProyecto.getCollectionNames().includes(col)) {
    dbProyecto.createCollection(col);
  }
});

// ============================================================================
// CONSULTAS DE LECTURA 
// ============================================================================

// 1. Coincidencia exacta: listar turnos en estado "Reservado" para gestión de recepción.
dbProyecto.turnos.find({ estado: "Reservado" });

// 2. Operadores de comparación ($gt y $in): turnos activos con arancel mayor a 25000.
dbProyecto.turnos.find({
  arancel: { $gt: 25000 },
  estado: { $in: ["Reservado", "Confirmado"] }
});

// 3. Notación de punto: buscar pacientes afiliados a OSDE dentro de obra_social.
dbProyecto.pacientes.find({ "obra_social.nombre": "OSDE" });

// 4. Proyección excluyendo _id: obtener solo dni, nombre y plan de obra social.
dbProyecto.pacientes.find(
  { "obra_social.nombre": "OSDE" },
  { _id: 0, dni: 1, nombre: 1, "obra_social.plan": 1 }
);

// 5. Arreglo con $elemMatch: pacientes con atención de Endocrinología cuyo diagnóstico
// indique Control o Evolución en el mismo subdocumento de historia_clinica.
dbProyecto.pacientes.find({
  historia_clinica: {
    $elemMatch: {
      especialidad: "Endocrinología",
      diagnostico: { $regex: "Control|Evolución", $options: "i" }
    }
  }
});

// ============================================================================
// ACTUALIZACIONES ATÓMICAS Y ELIMINACIÓN 
// ============================================================================

// 6. Actualización con $set: confirmar el turno y registrar quién lo confirmó.
// Verificación previa: dbProyecto.turnos.find({ _id: ObjectId("64f1a2b3c4d5e6f7a8b9c0d3") })
dbProyecto.turnos.updateOne(
  { _id: ObjectId("64f1a2b3c4d5e6f7a8b9c0d3") },
  {
    $set: {
      estado: "Confirmado",
      confirmado_por: "Recepción Central"
    }
  }
);

// 7. Incremento atómico con $inc: sumar 1 a edad_referencia de forma segura.
// Verificación previa: dbProyecto.pacientes.find({ dni: "38123456" }, { dni: 1, edad_referencia: 1 })
dbProyecto.pacientes.updateOne(
  { dni: "38123456" },
  {
    $inc: { edad_referencia: 1 }
  }
);

// 8. Eliminación segura con deleteOne: borrar solo si coincide _id y estado "Cancelado".
// Verificación previa: dbProyecto.turnos.countDocuments({ _id: ObjectId("64f1a2b3c4d5e6f7a8b9c107"), estado: "Cancelado" })
dbProyecto.turnos.deleteOne({
  _id: ObjectId("64f1a2b3c4d5e6f7a8b9c107"),
  estado: "Cancelado"
});