const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./auth');

const DEFAULT_DB_PATH = path.join(__dirname, '..', 'data', 'techdesk.db');

function initDatabase(dbPath = process.env.DB_PATH || DEFAULT_DB_PATH) {
  const resolved = path.resolve(dbPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });

  const db = new DatabaseSync(resolved);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'tecnico', 'cliente')),
      phone TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      email TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      company TEXT DEFAULT '',
      address TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS inventory_parts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      brand TEXT DEFAULT '',
      stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
      min_stock INTEGER NOT NULL DEFAULT 3 CHECK (min_stock >= 0),
      unit_cost REAL NOT NULL DEFAULT 0,
      unit_price REAL NOT NULL DEFAULT 0,
      location TEXT DEFAULT 'Estante A',
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      folio TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
      assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
      device_type TEXT NOT NULL,
      brand TEXT NOT NULL,
      model TEXT NOT NULL,
      serial_number TEXT DEFAULT '',
      accessories TEXT DEFAULT '',
      issue_description TEXT NOT NULL,
      diagnosis TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'recibido'
        CHECK (status IN ('recibido', 'diagnostico', 'en_reparacion', 'espera_refaccion', 'listo', 'entregado', 'cancelado')),
      priority TEXT NOT NULL DEFAULT 'media'
        CHECK (priority IN ('baja', 'media', 'alta', 'urgente')),
      labor_cost REAL NOT NULL DEFAULT 0,
      parts_cost REAL NOT NULL DEFAULT 0,
      total_cost REAL NOT NULL DEFAULT 0,
      warranty_days INTEGER NOT NULL DEFAULT 30,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS ticket_parts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      part_id INTEGER NOT NULL REFERENCES inventory_parts(id) ON DELETE RESTRICT,
      part_name TEXT NOT NULL,
      part_sku TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      unit_price REAL NOT NULL,
      subtotal REAL NOT NULL,
      added_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS ticket_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      author_name TEXT NOT NULL,
      author_role TEXT NOT NULL,
      message TEXT NOT NULL,
      is_internal INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
    CREATE INDEX IF NOT EXISTS idx_tickets_customer ON tickets(customer_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_assigned ON tickets(assigned_to);
    CREATE INDEX IF NOT EXISTS idx_ticket_parts_ticket ON ticket_parts(ticket_id);
    CREATE INDEX IF NOT EXISTS idx_ticket_comments_ticket ON ticket_comments(ticket_id);
  `);

  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount === 0) {
    seedDatabase(db);
  }

  return db;
}

function recalcTicketTotals(db, ticketId, touchUpdatedAt = true) {
  const partsRow = db
    .prepare('SELECT COALESCE(SUM(subtotal), 0) AS parts_total FROM ticket_parts WHERE ticket_id = ?')
    .get(ticketId);
  const ticket = db.prepare('SELECT labor_cost FROM tickets WHERE id = ?').get(ticketId);
  if (!ticket) return null;

  const partsCost = Math.round(Number(partsRow.parts_total || 0) * 100) / 100;
  const laborCost = Math.round(Number(ticket.labor_cost || 0) * 100) / 100;
  const totalCost = Math.round((partsCost + laborCost) * 100) / 100;

  if (touchUpdatedAt) {
    db.prepare(`
      UPDATE tickets
      SET parts_cost = ?, total_cost = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(partsCost, totalCost, ticketId);
  } else {
    db.prepare('UPDATE tickets SET parts_cost = ?, total_cost = ? WHERE id = ?')
      .run(partsCost, totalCost, ticketId);
  }

  return { partsCost, laborCost, totalCost };
}

function generateNextFolio(db) {
  const year = new Date().getFullYear();
  const prefix = `TD-${year}-`;
  const row = db
    .prepare('SELECT MAX(CAST(substr(folio, ?) AS INTEGER)) AS max_seq FROM tickets WHERE folio LIKE ?')
    .get(prefix.length + 1, `${prefix}%`);
  const seq = (row && Number(row.max_seq) > 0 ? Number(row.max_seq) : 0) + 1;
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

function seedDatabase(db) {
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, phone, active)
    VALUES (?, ?, ?, ?, ?, 1)
  `);

  const adminId = Number(insertUser.run(
    'Manuel Minutti', 'admin@techdesk.mx', hashPassword('Admin123!'), 'admin', '222-930-9011'
  ).lastInsertRowid);

  const tech1Id = Number(insertUser.run(
    'Carlos Mendoza', 'carlos@techdesk.mx', hashPassword('Tecnico123!'), 'tecnico', '222-415-8820'
  ).lastInsertRowid);

  const tech2Id = Number(insertUser.run(
    'Sofía Herrera', 'sofia@techdesk.mx', hashPassword('Tecnico123!'), 'tecnico', '222-702-3314'
  ).lastInsertRowid);

  const clientUserId = Number(insertUser.run(
    'Ana Ramírez', 'cliente@techdesk.mx', hashPassword('Cliente123!'), 'cliente', '222-512-4490'
  ).lastInsertRowid);

  const insertCustomer = db.prepare(`
    INSERT INTO customers (user_id, name, email, phone, company, address)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const c1 = Number(insertCustomer.run(
    clientUserId, 'Ana Ramírez', 'cliente@techdesk.mx', '222-512-4490', 'Despacho Contable Ramírez', 'Av. Juárez 2318, Puebla'
  ).lastInsertRowid);

  const c2 = Number(insertCustomer.run(
    null, 'Jorge Paredes', 'jparedes@constructora.mx', '222-608-1934', 'Grupo Constructor Centro', 'Lomas de Angelópolis, Puebla'
  ).lastInsertRowid);

  const c3 = Number(insertCustomer.run(
    null, 'Valeria Cruz', 'valeria.cruz@correo.com', '222-889-7201', 'Independiente', 'San Felipe Hueyotlipan, Puebla'
  ).lastInsertRowid);

  const c4 = Number(insertCustomer.run(
    null, 'Luis Fernando Gómez', 'lgomez@cafeteria.mx', '222-340-5518', 'Café Colonial', 'Centro Histórico, Puebla'
  ).lastInsertRowid);

  const insertPart = db.prepare(`
    INSERT INTO inventory_parts (sku, name, category, brand, stock, min_stock, unit_cost, unit_price, location)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const partsSeed = [
    ['SSD-NVME-512', 'SSD NVMe M.2 512GB Gen3', 'Almacenamiento', 'Kingston', 12, 4, 580, 950, 'Estante A1'],
    ['SSD-SATA-1TB', 'SSD SATA 2.5" 1TB', 'Almacenamiento', 'Crucial', 6, 3, 980, 1490, 'Estante A2'],
    ['RAM-DDR4-8G', 'Memoria RAM DDR4 8GB 3200MHz SODIMM', 'Memoria', 'Crucial', 9, 4, 340, 620, 'Estante B1'],
    ['RAM-DDR4-16G', 'Memoria RAM DDR4 16GB 3200MHz SODIMM', 'Memoria', 'Kingston', 2, 4, 650, 1080, 'Estante B2'],
    ['PASTE-ARCTIC', 'Pasta térmica MX-4 (4g)', 'Mantenimiento', 'Arctic', 15, 5, 110, 220, 'Cajón M1'],
    ['BATT-HP-450', 'Batería reemplazo HP ProBook 450 G7/G8', 'Energía', 'OEM', 1, 2, 790, 1350, 'Estante C1'],
    ['SCR-156-FHD', 'Pantalla LED 15.6" FHD 30 pines IPS', 'Pantallas', 'BOE', 2, 3, 1250, 2150, 'Bóveda P1'],
    ['PSU-650W', 'Fuente de poder 650W 80+ Bronze', 'Energía', 'Corsair', 4, 2, 920, 1450, 'Estante C3'],
    ['NET-CAT6-10M', 'Cable Patch UTP Cat6 10m certificado', 'Redes', 'Panduit', 14, 5, 140, 260, 'Estante R1'],
    ['FAN-LAP-UNI', 'Ventilador CPU laptop universal 5V', 'Enfriamiento', 'Genérico', 0, 2, 210, 480, 'Cajón M3']
  ];

  const partIds = partsSeed.map(p => Number(insertPart.run(...p).lastInsertRowid));
  const year = new Date().getFullYear();

  const insertTicket = db.prepare(`
    INSERT INTO tickets (
      folio, customer_id, assigned_to, device_type, brand, model, serial_number,
      accessories, issue_description, diagnosis, status, priority, labor_cost,
      warranty_days, created_at, updated_at, completed_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      datetime('now', 'localtime', ?),
      datetime('now', 'localtime', ?),
      CASE WHEN ? IS NOT NULL THEN datetime('now', 'localtime', ?) ELSE NULL END
    )
  `);

  const t1 = Number(insertTicket.run(
    `TD-${year}-0001`, c1, tech1Id, 'Laptop', 'Dell', 'Latitude 5420', 'DL5420-88X21',
    'Cargador original', 'El equipo tarda más de 4 minutos en iniciar y se congela al abrir Excel.',
    'Disco mecánico con sectores dañados. Se reemplazó por SSD NVMe 512GB, migración de datos y optimización de Windows 11.',
    'entregado', 'alta', 650, 90, '-12 days', '-9 days', 'yes', '-9 days'
  ).lastInsertRowid);

  const t2 = Number(insertTicket.run(
    `TD-${year}-0002`, c2, tech1Id, 'Laptop', 'HP', 'ProBook 450 G8', '5CD2190KLM',
    'Cargador y mochila negra', 'La batería solo dura 15 minutos y se apaga al desconectarla.',
    'Degradación severa de batería (18% de salud). Reemplazo pendiente de prueba final de descarga.',
    'listo', 'media', 400, 60, '-6 days', '-1 days', 'yes', '-1 days'
  ).lastInsertRowid);

  const t3 = Number(insertTicket.run(
    `TD-${year}-0003`, c3, tech2Id, 'PC Escritorio', 'Ensamblada', 'Ryzen 5 5600G', 'CUSTOM-0942',
    'Solo gabinete', 'No da imagen y los ventiladores giran fuerte por 3 segundos y se apagan.',
    'Fuente de poder dañada en riel de 12V. Pendiente reemplazo de PSU y prueba de estrés.',
    'en_reparacion', 'urgente', 550, 60, '-3 days', '-2 hours', null, null
  ).lastInsertRowid);

  const t4 = Number(insertTicket.run(
    `TD-${year}-0004`, c1, tech2Id, 'Laptop', 'Lenovo', 'ThinkPad E14', 'PF3L9210',
    'Cargador USB-C', 'Se sobrecalienta mucho en videollamadas y se apaga repentinamente.',
    'Obstrucción de polvo en disipador y ventilador con ruido de rodamiento. Esperando refacción.',
    'espera_refaccion', 'alta', 450, 30, '-4 days', '-1 days', null, null
  ).lastInsertRowid);

  const t5 = Number(insertTicket.run(
    `TD-${year}-0005`, c4, tech1Id, 'Red / Router', 'TP-Link', 'Archer AX55', 'TL-AX55-4410',
    'Eliminador 12V y 2 cables', 'Desconexiones intermitentes en el punto de venta y baja velocidad por cable.',
    'En revisión de firmware y cableado Cat6 entre módem principal y sucursal.',
    'diagnostico', 'media', 500, 30, '-2 days', '-6 hours', null, null
  ).lastInsertRowid);

  const t6 = Number(insertTicket.run(
    `TD-${year}-0006`, c2, null, 'Laptop', 'ASUS', 'VivoBook 15', 'R8N0CX1243',
    'Cargador', 'Pantalla con líneas verticales tras caída leve en escritorio.',
    '',
    'recibido', 'baja', 0, 30, '-1 hours', '-1 hours', null, null
  ).lastInsertRowid);

  // Attach parts to tickets (preserve seeded updated_at)
  const addTicketPart = (ticketId, partIdx, qty, byUser) => {
    const partId = partIds[partIdx];
    const p = db.prepare('SELECT sku, name, unit_price FROM inventory_parts WHERE id = ?').get(partId);
    const subtotal = Math.round(p.unit_price * qty * 100) / 100;
    db.prepare(`
      INSERT INTO ticket_parts (ticket_id, part_id, part_name, part_sku, quantity, unit_price, subtotal, added_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(ticketId, partId, p.name, p.sku, qty, p.unit_price, subtotal, byUser);
    recalcTicketTotals(db, ticketId, false);
  };

  addTicketPart(t1, 0, 1, tech1Id); // SSD NVMe 512GB
  addTicketPart(t1, 2, 1, tech1Id); // RAM 8GB
  addTicketPart(t2, 5, 1, tech1Id); // Batería HP
  addTicketPart(t3, 7, 1, tech2Id); // Fuente 650W
  addTicketPart(t4, 4, 1, tech2Id); // Pasta térmica
  addTicketPart(t5, 8, 2, tech1Id); // 2x Cable Cat6
  recalcTicketTotals(db, t6, false);

  // Seed comments
  const insertComment = db.prepare(`
    INSERT INTO ticket_comments (ticket_id, user_id, author_name, author_role, message, is_internal)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertComment.run(t1, tech1Id, 'Carlos Mendoza', 'tecnico', 'Se respaldaron 42 GB de documentos antes de instalar el nuevo SSD.', 0);
  insertComment.run(t1, adminId, 'Manuel Minutti', 'admin', 'Equipo entregado y probado con la cliente en mostrador.', 0);
  insertComment.run(t2, tech1Id, 'Carlos Mendoza', 'tecnico', 'Batería nueva instalada y calibrada al 100%. Lista para entrega.', 0);
  insertComment.run(t3, tech2Id, 'Sofía Herrera', 'tecnico', 'Tarjeta madre y RAM verificadas sin daño. Solo reemplazo de fuente.', 1);
  insertComment.run(t4, tech2Id, 'Sofía Herrera', 'tecnico', 'Se realizó limpieza ultrasónica; esperando llegada de ventilador de reemplazo.', 0);
  insertComment.run(t5, tech1Id, 'Carlos Mendoza', 'tecnico', 'Pruebas de ping local estables tras reemplazar el tramo principal Cat6.', 0);
}

module.exports = {
  initDatabase,
  recalcTicketTotals,
  generateNextFolio
};
