// ============================================================================
// Prueba de alta disponibilidad (Failover): Inserción continua
// Base: Instituto_Medico_del_Este | Colección: registro_failover
// Ejecutar conectado al Replica Set completo con el usuario de aplicación:
//   mongosh "mongodb://app_turnos:<CLAVE_APP>@127.0.0.1:27017,127.0.0.1:27018,127.0.0.1:27019/Instituto_Medico_del_Este?replicaSet=rs_instituto_este&authSource=Instituto_Medico_del_Este" --file "./scripts/insercion-continua.js"
// Detener el nodo primario (27017) durante la ejecución y observar la elección
// automática del secundario (27018) como nuevo primario.
// ============================================================================

const DB_NAME = "Instituto_Medico_del_Este";
const dbProyecto = db.getSiblingDB(DB_NAME);
const colFailover = dbProyecto.getCollection("registro_failover");

const INTERVALO_MS = 1000;
let secuencia = 1;

print("=================================================================");
print("Iniciando inserción continua en " + DB_NAME + ".registro_failover");
print("Presioná Ctrl + C para detener la prueba.");
print("=================================================================");

while (true) {
  const ahora = new Date();
  try {
    const estadoNodo = dbProyecto.hello();
    const nodoActual = estadoNodo.me || "desconocido";

    // Se usa writeConcern w: 1 porque, al caer un nodo de datos en una topología
    // Primario + Secundario + Árbitro, queda un único nodo de datos activo y
    // w: "majority" no podría confirmarse hasta que el nodo caído regrese.
    const resultado = colFailover.insertOne(
      {
        secuencia: secuencia,
        fecha_registro: ahora,
        nodo_primario_observado: nodoActual,
        mensaje: "Registro continuo durante prueba de failover"
      },
      { writeConcern: { w: 1 } }
    );

    print(
      "[" + ahora.toISOString() + "] OK #" + secuencia +
      " | Primario: " + nodoActual +
      " | _id: " + resultado.insertedId
    );
    secuencia++;
  } catch (error) {
    // Durante la ventana de elección del nuevo primario (~2 a 10 segundos)
    // pueden producirse errores transitorios de red o de cambio de rol.
    print(
      "[" + ahora.toISOString() + "] REINTENTANDO #" + secuencia +
      " (elección en curso o error transitorio): " + error.message
    );
  }

  sleep(INTERVALO_MS);
}
