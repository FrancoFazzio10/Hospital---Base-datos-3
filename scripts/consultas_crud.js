// ============================================================================
// CONSULTAS Y OPERACIONES MQL - INSTITUTO MÉDICO DEL ESTE
// Ejecutar conectado al Replica Set con el usuario de aplicación (app_turnos),
// luego de haber importado los datos semilla de ./scripts/data/.
// ============================================================================

const dbProyecto = db.getSiblingDB("Instituto_Medico_del_Este");

// ============================================================================
// CONSULTAS DE LECTURA (5)
// ============================================================================

// 1. Coincidencia exacta: listar turnos en estado "Reservado" para gestión de recepción.
print("\n=== LECTURA 1: Turnos en estado Reservado ===");
printjson(
  dbProyecto.turnos.find({ estado: "Reservado" }).toArray()
);

// 2. Operadores de comparación ($gt y $in): turnos activos con arancel mayor a 25000.
print("\n=== LECTURA 2: Turnos activos con arancel > 25000 ===");
printjson(
  dbProyecto.turnos.find({
    arancel: { $gt: 25000 },
    estado: { $in: ["Reservado", "Confirmado"] }
  }).toArray()
);

// 3. Notación de punto: buscar pacientes afiliados a OSDE dentro de obra_social.
print("\n=== LECTURA 3: Pacientes afiliados a OSDE ===");
printjson(
  dbProyecto.pacientes.find({ "obra_social.nombre": "OSDE" }).toArray()
);

// 4. Proyección excluyendo _id: obtener solo dni, nombre y plan de obra social.
print("\n=== LECTURA 4: Proyección resumida de pacientes OSDE (sin _id) ===");
printjson(
  dbProyecto.pacientes.find(
    { "obra_social.nombre": "OSDE" },
    { _id: 0, dni: 1, nombre: 1, "obra_social.plan": 1 }
  ).toArray()
);

// 5. Arreglo con $elemMatch: pacientes con atención de Endocrinología cuyo diagnóstico
// indique Control o Evolución en el mismo subdocumento de historia_clinica.
print("\n=== LECTURA 5: Pacientes con seguimiento en Endocrinología ($elemMatch) ===");
printjson(
  dbProyecto.pacientes.find({
    historia_clinica: {
      $elemMatch: {
        especialidad: "Endocrinología",
        diagnostico: { $regex: "Control|Evolución", $options: "i" }
      }
    }
  }).toArray()
);

// ============================================================================
// OPERACIONES DE ESCRITURA (3)
// ============================================================================

// 6. Actualización con $set: confirmar el turno y registrar quién lo confirmó.
print("\n=== ESCRITURA 1: Confirmar turno con $set ===");
printjson(
  dbProyecto.turnos.updateOne(
    { _id: ObjectId("64f1a2b3c4d5e6f7a8b9c0d3") },
    {
      $set: {
        estado: "Confirmado",
        confirmado_por: "Recepción Central"
      }
    }
  )
);

// 7. Incremento atómico con $inc: sumar 1 a edad_referencia de forma segura.
print("\n=== ESCRITURA 2: Incrementar edad_referencia con $inc ===");
printjson(
  dbProyecto.pacientes.updateOne(
    { dni: "38123456" },
    {
      $inc: { edad_referencia: 1 }
    }
  )
);

// 8. Eliminación segura con deleteOne: verificar previamente y borrar solo si coincide _id y estado "Cancelado".
print("\n=== ESCRITURA 3: Verificación previa y eliminación segura con deleteOne ===");
const coincidenciasCancelado = dbProyecto.turnos.countDocuments({
  _id: ObjectId("64f1a2b3c4d5e6f7a8b9c107"),
  estado: "Cancelado"
});
print("Documentos verificados listos para eliminar:", coincidenciasCancelado);

printjson(
  dbProyecto.turnos.deleteOne({
    _id: ObjectId("64f1a2b3c4d5e6f7a8b9c107"),
    estado: "Cancelado"
  })
);
