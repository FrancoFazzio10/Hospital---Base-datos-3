// Script de securización RBAC para la base Instituto_Medico_del_Este
// Ejecutar conectado al nodo primario del Replica Set rs_instituto_este

const hospDb = db.getSiblingDB("Instituto_Medico_del_Este");

// Rol con principio de menor privilegio:
// - 'agendas': solo consulta ('find') y actualización ('update') de cupos
// - 'turnos_confirmados': solo consulta ('find') e inserción ('insert') de turnos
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

// Usuario de aplicación restringido a la base del dominio y al rol creado
hospDb.createUser({
  user: "app_turnos",
  pwd: "CambiarClaveSegura_2026!",
  roles: [
    { role: "rol_reserva_turnos", db: "Instituto_Medico_del_Este" }
  ]
});

// Verificación de usuarios y roles configurados
hospDb.getUsers();
hospDb.getRoles({ showPrivileges: true });