// ============================================================================
// Transacción ACID multi-documento: Reserva de Turno Médico
// Base: Instituto_Medico_del_Este | Colecciones: agendas y turnos_confirmados
// Ejecutar conectado al Replica Set con el usuario de aplicación (app_turnos).
// Ejecuta escenario de ÉXITO (commitTransaction) y FALLO PROVOCADO (abortTransaction)
// mostrando el estado antes y después de cada escenario.
// ============================================================================

const DB_NAME = "Instituto_Medico_del_Este";
const baseDb = db.getSiblingDB(DB_NAME);

function prepararAgendaBase(agendaId = "AG-001", cuposIniciales = 2) {
  const agenda = baseDb.agendas.findOne({ _id: agendaId });
  if (!agenda) {
    throw new Error(
      "No se encontró la agenda " + agendaId +
      ". Importá primero ./scripts/data/agendas.json con mongoimport."
    );
  }

  // Restablece los cupos iniciales para que la demostración sea repetible
  // utilizando solo el permiso 'update' sobre agendas.
  baseDb.agendas.updateOne(
    { _id: agendaId },
    { $set: { cupos_disponibles: cuposIniciales } }
  );
}

function reservarTurno({ agendaId, paciente, especialidad, fechaHora, simularFallo = false }) {
  const session = db.getMongo().startSession();
  const transactionOptions = {
    readConcern: { level: "snapshot" },
    writeConcern: { w: "majority" }
  };

  print("\n========================================");
  print(simularFallo ? "ESCENARIO 2: FALLO PROVOCADO (ABORT)" : "ESCENARIO 1: ÉXITO (COMMIT)");
  print("========================================");
  print("--- ESTADO ANTES ---");
  printjson(baseDb.agendas.findOne({ _id: agendaId }));
  print("Cantidad de turnos confirmados:", baseDb.turnos_confirmados.countDocuments({ agendaId }));

  session.startTransaction(transactionOptions);

  try {
    const hospDbSession = session.getDatabase(DB_NAME);
    const agendasCol = hospDbSession.getCollection("agendas");
    const turnosCol = hospDbSession.getCollection("turnos_confirmados");

    // 1. Verificar cupo disponible y descontar 1 de forma atómica dentro de la sesión
    const agendaActualizada = agendasCol.findOneAndUpdate(
      { _id: agendaId, cupos_disponibles: { $gt: 0 } },
      { $inc: { cupos_disponibles: -1 } },
      { returnDocument: "after" }
    );

    if (!agendaActualizada) {
      throw new Error("No hay cupos disponibles para la agenda seleccionada.");
    }

    // 2. Registrar el turno confirmado dentro de la transacción
    const resultadoTurno = turnosCol.insertOne({
      agendaId,
      paciente,
      especialidad,
      fechaHora,
      estado: "CONFIRMADO",
      creadoEn: new Date()
    });

    // 3. Forzar error a mitad del proceso si se prueba el escenario de fallo
    if (simularFallo) {
      throw new Error("Fallo simulado a mitad de la transacción: validación de cobertura rechazada.");
    }

    session.commitTransaction();
    print("Resultado: COMMIT exitoso. Turno ID:", resultadoTurno.insertedId);
  } catch (error) {
    try {
      session.abortTransaction();
    } catch (abortError) {
      // Ignorar si la transacción ya había finalizado o no estaba activa
    }
    print("Resultado: ABORT ejecutado. Motivo:", error.message);
  } finally {
    session.endSession();
  }

  print("--- ESTADO DESPUÉS ---");
  printjson(baseDb.agendas.findOne({ _id: agendaId }));
  print("Cantidad de turnos confirmados:", baseDb.turnos_confirmados.countDocuments({ agendaId }));
}

// Reinicia AG-001 a 2 cupos para correr ambos escenarios de forma limpia y repetible
prepararAgendaBase("AG-001", 2);

// Escenario 1: Éxito (COMMIT) -> cupos pasa de 2 a 1 y turnos_confirmados suma 1
reservarTurno({
  agendaId: "AG-001",
  paciente: "Paciente Éxito",
  especialidad: "Neumonología",
  fechaHora: new Date("2026-12-10T10:00:00Z"),
  simularFallo: false
});

// Escenario 2: Fallo provocado (ABORT) -> cupos permanece en 1 y turnos_confirmados sin cambios
reservarTurno({
  agendaId: "AG-001",
  paciente: "Paciente Fallo",
  especialidad: "Neumonología",
  fechaHora: new Date("2026-12-10T10:30:00Z"),
  simularFallo: true
});
