// ============================================================================
// Script de securización RBAC para rs_instituto_este / Instituto_Medico_del_Este
// Requiere tener habilitada la autorización en mongod.conf (security.authorization: enabled)
// y keyFile configurado entre los nodos del Replica Set.
// Ejecutar conectado al nodo primario del Replica Set.
// ============================================================================

const adminDb = db.getSiblingDB("admin");
const hospDb = db.getSiblingDB("Instituto_Medico_del_Este");

// 1. Usuario administrador (reemplazar contraseña de ejemplo antes de ejecutar en tu entorno)
adminDb.createUser({
  user: "admin_instituto",
  pwd: "CambiarClaveAdmin_2026!",
  roles: [{ role: "root", db: "admin" }]
});

// 2. Rol de aplicación bajo principio de menor privilegio:
// - agendas: solo lectura ('find') y actualización ('update') de cupos
// - turnos_confirmados: solo lectura ('find') e inserción ('insert') de turnos
hospDb.createRole({
  role: "rol_reserva_turnos",
  privileges: [
    {
      resource: { db: "Instituto_Medico_del_Este", collection: "agendas" },
      actions: ["find", "update"]
    },
    {
      resource: { db: "Instituto_Medico_del_Este", collection: "turnos_confirmados" },
      actions: ["find", "insert"]
    }
  ],
  roles: []
});

// 3. Usuario de aplicación restringido a la base del dominio
hospDb.createUser({
  user: "app_turnos",
  pwd: "CambiarClaveApp_2026!",
  roles: [
    { role: "rol_reserva_turnos", db: "Instituto_Medico_del_Este" }
  ]
});

// Verificación
adminDb.getUsers();
hospDb.getUsers();
hospDb.getRoles({ showPrivileges: true });