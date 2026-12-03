// ============================================================================
// Script de securización RBAC para rs_instituto_este / Instituto_Medico_del_Este
// Requiere tener habilitada la autorización en mongod.conf (security.authorization: enabled)
// y keyFile configurado entre los nodos del Replica Set.
//
// Variables de entorno requeridas antes de ejecutar (no guardar claves en el repo):
//   $env:MONGO_ADMIN_PASS = "<TU_CLAVE_ADMIN>"
//   $env:MONGO_APP_PASS   = "<TU_CLAVE_APP>"
//
// Ejecutar conectado al nodo primario del Replica Set.
// ============================================================================

const adminPass = process.env.MONGO_ADMIN_PASS;
const appPass = process.env.MONGO_APP_PASS;

if (!adminPass || !appPass) {
  throw new Error(
    "Definí las variables de entorno MONGO_ADMIN_PASS y MONGO_APP_PASS antes de ejecutar este script."
  );
}

const adminDb = db.getSiblingDB("admin");
const hospDb = db.getSiblingDB("Instituto_Medico_del_Este");

// Si el usuario administrador ya existe en el entorno, autenticarse primero.
// Si el entorno es nuevo (sin usuarios), rige la excepción de localhost hasta crearlo.
try {
  adminDb.auth("admin_instituto", adminPass);
} catch (e) {
  // Ignorar cuando todavía no existen usuarios en la instancia
}

// 1. Usuario administrador en admin (rol root)
if (!adminDb.getUser("admin_instituto")) {
  adminDb.createUser({
    user: "admin_instituto",
    pwd: adminPass,
    roles: [{ role: "root", db: "admin" }]
  });
  adminDb.auth("admin_instituto", adminPass);
}

// 2. Rol de aplicación bajo principio de menor privilegio (solo Instituto_Medico_del_Este):
// - pacientes: consulta ('find') y actualización de campos de ficha ('update')
// - medicos: solo consulta ('find')
// - turnos: consulta ('find'), confirmación/actualización ('update') y borrado controlado ('remove')
// - agendas: consulta ('find') y actualización de cupos ('update')
// - turnos_confirmados: consulta ('find') e inserción transaccional ('insert')
// - registro_failover: consulta ('find') e inserción continua para prueba de failover ('insert')
const privilegiosApp = [
  {
    resource: { db: "Instituto_Medico_del_Este", collection: "pacientes" },
    actions: ["find", "update"]
  },
  {
    resource: { db: "Instituto_Medico_del_Este", collection: "medicos" },
    actions: ["find"]
  },
  {
    resource: { db: "Instituto_Medico_del_Este", collection: "turnos" },
    actions: ["find", "update", "remove"]
  },
  {
    resource: { db: "Instituto_Medico_del_Este", collection: "agendas" },
    actions: ["find", "update"]
  },
  {
    resource: { db: "Instituto_Medico_del_Este", collection: "turnos_confirmados" },
    actions: ["find", "insert"]
  },
  {
    resource: { db: "Instituto_Medico_del_Este", collection: "registro_failover" },
    actions: ["find", "insert"]
  }
];

if (!hospDb.getRole("rol_reserva_turnos")) {
  hospDb.createRole({
    role: "rol_reserva_turnos",
    privileges: privilegiosApp,
    roles: []
  });
} else {
  hospDb.updateRole("rol_reserva_turnos", {
    privileges: privilegiosApp,
    roles: []
  });
}

// 3. Usuario de aplicación restringido a Instituto_Medico_del_Este
if (!hospDb.getUser("app_turnos")) {
  hospDb.createUser({
    user: "app_turnos",
    pwd: appPass,
    roles: [
      { role: "rol_reserva_turnos", db: "Instituto_Medico_del_Este" }
    ]
  });
}

// Verificación de usuarios y privilegios
print("--- Usuarios en admin ---");
printjson(adminDb.getUsers());
print("--- Usuarios en Instituto_Medico_del_Este ---");
printjson(hospDb.getUsers());
print("--- Roles en Instituto_Medico_del_Este ---");
printjson(hospDb.getRoles({ showPrivileges: true }));
