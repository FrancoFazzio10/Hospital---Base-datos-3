// Transacción ACID para reserva de turno médico en Instituto_Medico_del_Este
// Garantiza que la reserva en 'turnos_confirmados' y el descuento de cupo en 'agendas'
// se apliquen de forma atómica (todo o nada).

function reservarTurno({ agendaId, paciente, especialidad, fechaHora }) {
  const mongo = db.getMongo();
  const session = mongo.startSession();

  const transactionOptions = {
    readConcern: { level: "snapshot" },
    writeConcern: { w: "majority" }
  };

  try {
    session.startTransaction(transactionOptions);

    const hospDbSession = session.getDatabase("Instituto_Medico_del_Este");
    const agendasCol = hospDbSession.getCollection("agendas");
    const turnosCol = hospDbSession.getCollection("turnos_confirmados");

    // 1. Verificar disponibilidad y descontar 1 cupo de forma atómica dentro de la sesión
    const agendaActualizada = agendasCol.findOneAndUpdate(
      { _id: agendaId, cupos_disponibles: { $gt: 0 } }, {$inc: { cupos_disponibles: -1 } },
      { returnDocument: "after", session }
    );

    if (!agendaActualizada) {
      throw new Error("No hay cupos disponibles para la agenda seleccionada.");
    }

    // 2. Registrar el turno confirmado en la misma transacción
    const resultadoTurno = turnosCol.insertOne(
      {
        agendaId,
        paciente,
        especialidad,
        fechaHora,
        estado: "CONFIRMADO",
        creadoEn: new Date()
      },
      { session }
    );

    // 3. Confirmar ambos cambios de manera atómica
    session.commitTransaction();

    return {
      ok: true,
      turnoId: resultadoTurno.insertedId,
      cuposRestantes: agendaActualizada.cupos_disponibles
    };
  } catch (error) {
    // Ante cualquier fallo o falta de cupo, revertir todos los cambios parciales
    if (session.inTransaction()) {
      session.abortTransaction();
    }
    return {
      ok: false,
      error: error.message
    };
  } finally {
    session.endSession();
  }
}

// Ejemplo de invocación de prueba:
// reservarTurno({
//   agendaId: "AG-001",
//   paciente: "Paciente de Prueba",
//   especialidad: "Clínica Médica",
//   fechaHora: new Date("2026-12-10T10:00:00Z")
// });