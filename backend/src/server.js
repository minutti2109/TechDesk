const express = require('express');
const cors = require('cors');
const { initDatabase, recalcTicketTotals, generateNextFolio } = require('./db');
const {
  hashPassword,
  verifyPassword,
  signToken,
  requireAuth,
  requireRole
} = require('./auth');

const PORT = Number(process.env.PORT) || 4000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const db = initDatabase();

const app = express();
app.use(cors({ origin: CORS_ORIGIN === '*' ? true : CORS_ORIGIN.split(','), credentials: true }));
app.use(express.json({ limit: '1mb' }));

const VALID_STATUSES = ['recibido', 'diagnostico', 'en_reparacion', 'espera_refaccion', 'listo', 'entregado', 'cancelado'];
const STATUS_LABELS = {
  recibido: 'Recibido',
  diagnostico: 'Diagnóstico',
  en_reparacion: 'En reparación',
  espera_refaccion: 'Espera refacción',
  listo: 'Listo',
  entregado: 'Entregado',
  cancelado: 'Cancelado'
};
const VALID_PRIORITIES = ['baja', 'media', 'alta', 'urgente'];
const VALID_ROLES = ['admin', 'tecnico', 'cliente'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(email) {
  return EMAIL_RE.test(String(email || '').trim());
}

function parsePositiveInt(val) {
  const n = Number(val);
  return Number.isInteger(n) && n >= 1 ? n : null;
}

function parseNonNegNumber(val, fallback = 0) {
  if (val === '' || val === null || val === undefined) return fallback;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

function getCustomerIdForUser(userId) {
  const row = db.prepare('SELECT id FROM customers WHERE user_id = ?').get(userId);
  return row ? row.id : null;
}

function getTicketFull(ticketId) {
  const ticket = db.prepare(`
    SELECT t.*,
      c.name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
      c.company AS customer_company, c.address AS customer_address,
      u.name AS tech_name, u.email AS tech_email
    FROM tickets t
    JOIN customers c ON c.id = t.customer_id
    LEFT JOIN users u ON u.id = t.assigned_to
    WHERE t.id = ?
  `).get(ticketId);
  if (!ticket) return null;

  const parts = db.prepare('SELECT * FROM ticket_parts WHERE ticket_id = ? ORDER BY id ASC').all(ticketId);
  const comments = db.prepare('SELECT * FROM ticket_comments WHERE ticket_id = ? ORDER BY id ASC').all(ticketId);
  return { ...ticket, parts, comments };
}

function runTransaction(fn) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try { db.exec('ROLLBACK;'); } catch {}
    throw err;
  }
}

/* =====================================================================
   HEALTH
   ===================================================================== */
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'TechDesk API', timestamp: new Date().toISOString() });
});

/* =====================================================================
   AUTH
   ===================================================================== */
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Ingresa tu correo y contraseña.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(String(email).trim());
  if (!user || !user.active || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
  }

  const token = signToken({ sub: user.id, role: user.role });
  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      customer_id: getCustomerIdForUser(user.id)
    }
  });
});

app.post('/api/auth/register', (req, res) => {
  const { name, email, password, phone = '', company = '' } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Nombre, correo y contraseña son obligatorios.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
  }

  const cleanEmail = String(email).trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
  }
  const exists = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(cleanEmail);
  if (exists) {
    return res.status(409).json({ error: 'Ya existe una cuenta registrada con ese correo.' });
  }

  const created = runTransaction(() => {
    const uRes = db.prepare(`
      INSERT INTO users (name, email, password_hash, role, phone, active)
      VALUES (?, ?, ?, 'cliente', ?, 1)
    `).run(String(name).trim(), cleanEmail, hashPassword(password), String(phone).trim());
    const userId = Number(uRes.lastInsertRowid);

    const cRes = db.prepare(`
      INSERT INTO customers (user_id, name, email, phone, company, address)
      VALUES (?, ?, ?, ?, ?, '')
    `).run(userId, String(name).trim(), cleanEmail, String(phone).trim(), String(company).trim());

    return { userId, customerId: Number(cRes.lastInsertRowid) };
  });

  const token = signToken({ sub: created.userId, role: 'cliente' });
  res.status(201).json({
    token,
    user: {
      id: created.userId,
      name: String(name).trim(),
      email: cleanEmail,
      role: 'cliente',
      phone: String(phone).trim(),
      customer_id: created.customerId
    }
  });
});

app.get('/api/auth/me', requireAuth(db), (req, res) => {
  res.json({
    user: {
      ...req.user,
      customer_id: getCustomerIdForUser(req.user.id)
    }
  });
});

/* =====================================================================
   DASHBOARD
   ===================================================================== */
app.get('/api/dashboard', requireAuth(db), (req, res) => {
  const isClient = req.user.role === 'cliente';
  const customerId = isClient ? getCustomerIdForUser(req.user.id) : null;

  if (isClient) {
    const counts = db.prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status NOT IN ('entregado', 'cancelado') THEN 1 ELSE 0 END) AS active,
        SUM(CASE WHEN status = 'listo' THEN 1 ELSE 0 END) AS ready,
        SUM(CASE WHEN status = 'entregado' THEN 1 ELSE 0 END) AS delivered
      FROM tickets WHERE customer_id = ?
    `).get(customerId || -1);

    const recent = db.prepare(`
      SELECT t.*, c.name AS customer_name, u.name AS tech_name
      FROM tickets t
      JOIN customers c ON c.id = t.customer_id
      LEFT JOIN users u ON u.id = t.assigned_to
      WHERE t.customer_id = ?
      ORDER BY t.updated_at DESC, t.id DESC
      LIMIT 6
    `).all(customerId || -1);

    const byStatus = db.prepare(`
      SELECT status, COUNT(*) AS count
      FROM tickets WHERE customer_id = ?
      GROUP BY status
    `).all(customerId || -1);

    return res.json({
      role: 'cliente',
      kpis: {
        totalTickets: counts.total || 0,
        activeTickets: counts.active || 0,
        readyTickets: counts.ready || 0,
        deliveredTickets: counts.delivered || 0
      },
      byStatus,
      lowStockParts: [],
      recentTickets: recent
    });
  }

  const kpiRow = db.prepare(`
    SELECT
      COUNT(*) AS total_tickets,
      SUM(CASE WHEN status NOT IN ('entregado', 'cancelado') THEN 1 ELSE 0 END) AS active_tickets,
      SUM(CASE WHEN status = 'listo' THEN 1 ELSE 0 END) AS ready_tickets,
      SUM(CASE WHEN status = 'entregado' THEN 1 ELSE 0 END) AS delivered_tickets,
      SUM(CASE WHEN priority = 'urgente' AND status NOT IN ('entregado', 'cancelado') THEN 1 ELSE 0 END) AS urgent_tickets,
      COALESCE(SUM(CASE WHEN status IN ('listo', 'entregado') THEN total_cost ELSE 0 END), 0) AS revenue_confirmed,
      COALESCE(SUM(CASE WHEN status NOT IN ('cancelado') THEN total_cost ELSE 0 END), 0) AS revenue_pipeline
    FROM tickets
  `).get();

  const byStatus = db.prepare('SELECT status, COUNT(*) AS count FROM tickets GROUP BY status').all();
  const byPriority = db.prepare(`
    SELECT priority, COUNT(*) AS count
    FROM tickets WHERE status NOT IN ('entregado', 'cancelado')
    GROUP BY priority
  `).all();

  const lowStockCount = db.prepare(
    'SELECT COUNT(*) AS count FROM inventory_parts WHERE stock <= min_stock'
  ).get().count;

  const lowStockParts = db.prepare(`
    SELECT * FROM inventory_parts
    WHERE stock <= min_stock
    ORDER BY (stock - min_stock) ASC, stock ASC
    LIMIT 8
  `).all();

  const recentTickets = db.prepare(`
    SELECT t.*, c.name AS customer_name, u.name AS tech_name
    FROM tickets t
    JOIN customers c ON c.id = t.customer_id
    LEFT JOIN users u ON u.id = t.assigned_to
    ORDER BY t.updated_at DESC, t.id DESC
    LIMIT 6
  `).all();

  const customerCount = db.prepare('SELECT COUNT(*) AS count FROM customers').get().count;
  const techLoad = db.prepare(`
    SELECT u.id, u.name,
      COUNT(t.id) AS active_count
    FROM users u
    LEFT JOIN tickets t ON t.assigned_to = u.id AND t.status NOT IN ('entregado', 'cancelado')
    WHERE u.role IN ('admin', 'tecnico') AND u.active = 1
    GROUP BY u.id
    ORDER BY active_count DESC
  `).all();

  const inventoryValue = db.prepare(
    'SELECT COALESCE(SUM(stock * unit_cost), 0) AS cost_value, COUNT(*) AS sku_count FROM inventory_parts'
  ).get();

  res.json({
    role: req.user.role,
    kpis: {
      totalTickets: kpiRow.total_tickets || 0,
      activeTickets: kpiRow.active_tickets || 0,
      readyTickets: kpiRow.ready_tickets || 0,
      deliveredTickets: kpiRow.delivered_tickets || 0,
      urgentTickets: kpiRow.urgent_tickets || 0,
      revenueConfirmed: Number(kpiRow.revenue_confirmed || 0),
      revenuePipeline: Number(kpiRow.revenue_pipeline || 0),
      lowStockCount,
      customerCount,
      inventoryCostValue: Number(inventoryValue.cost_value || 0),
      skuCount: inventoryValue.sku_count || 0
    },
    byStatus,
    byPriority,
    techLoad,
    lowStockParts,
    recentTickets
  });
});

/* =====================================================================
   USERS (ADMIN + TECH LIST)
   ===================================================================== */
app.get('/api/users/technicians', requireAuth(db), requireRole('admin', 'tecnico'), (req, res) => {
  const rows = db.prepare(`
    SELECT id, name, email, role, phone
    FROM users
    WHERE role IN ('admin', 'tecnico') AND active = 1
    ORDER BY name ASC
  `).all();
  res.json({ technicians: rows });
});

app.get('/api/users', requireAuth(db), requireRole('admin'), (req, res) => {
  const rows = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.phone, u.active, u.created_at,
      (SELECT COUNT(*) FROM tickets t WHERE t.assigned_to = u.id AND t.status NOT IN ('entregado', 'cancelado')) AS active_tickets
    FROM users u
    ORDER BY u.role ASC, u.name ASC
  `).all();
  res.json({ users: rows });
});

app.post('/api/users', requireAuth(db), requireRole('admin'), (req, res) => {
  const { name, email, password, role = 'tecnico', phone = '' } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Nombre, correo y contraseña son obligatorios.' });
  }
  if (!VALID_ROLES.includes(role)) {
    return res.status(400).json({ error: 'Rol no válido.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
  }
  const cleanEmail = String(email).trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
  }
  if (db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(cleanEmail)) {
    return res.status(409).json({ error: 'Ya existe un usuario con ese correo.' });
  }

  const user = runTransaction(() => {
    const r = db.prepare(`
      INSERT INTO users (name, email, password_hash, role, phone, active)
      VALUES (?, ?, ?, ?, ?, 1)
    `).run(String(name).trim(), cleanEmail, hashPassword(password), role, String(phone).trim());
    const id = Number(r.lastInsertRowid);
    if (role === 'cliente') {
      db.prepare(`
        INSERT INTO customers (user_id, name, email, phone, company, address)
        VALUES (?, ?, ?, ?, '', '')
      `).run(id, String(name).trim(), cleanEmail, String(phone).trim());
    }
    return db.prepare('SELECT id, name, email, role, phone, active, created_at FROM users WHERE id = ?').get(id);
  });

  res.status(201).json({ user });
});

app.patch('/api/users/:id', requireAuth(db), requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Usuario no encontrado.' });

  const name = req.body.name !== undefined ? String(req.body.name).trim() : existing.name;
  const email = req.body.email !== undefined ? String(req.body.email).trim().toLowerCase() : existing.email;
  const phone = req.body.phone !== undefined ? String(req.body.phone).trim() : existing.phone;
  const role = req.body.role !== undefined ? req.body.role : existing.role;
  const active = req.body.active !== undefined ? (req.body.active ? 1 : 0) : existing.active;

  if (!name) return res.status(400).json({ error: 'El nombre es obligatorio.' });
  if (!isValidEmail(email)) return res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
  if (!VALID_ROLES.includes(role)) return res.status(400).json({ error: 'Rol no válido.' });
  if (email !== existing.email.toLowerCase()) {
    const dup = db.prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?').get(email, id);
    if (dup) return res.status(409).json({ error: 'Ya existe otro usuario con ese correo.' });
  }
  if (id === req.user.id && !active) {
    return res.status(400).json({ error: 'No puedes desactivar tu propia cuenta.' });
  }
  if (id === req.user.id && role !== 'admin') {
    return res.status(400).json({ error: 'No puedes cambiar tu propio rol de administrador.' });
  }
  if (existing.role === 'admin' && (role !== 'admin' || !active)) {
    const otherAdmins = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND active = 1 AND id != ?").get(id).count;
    if (otherAdmins === 0) {
      return res.status(400).json({ error: 'Debe quedar al menos un administrador activo en el sistema.' });
    }
  }
  if (req.body.password !== undefined && req.body.password !== '' && String(req.body.password).length < 6) {
    return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 6 caracteres.' });
  }

  runTransaction(() => {
    db.prepare('UPDATE users SET name = ?, email = ?, phone = ?, role = ?, active = ? WHERE id = ?')
      .run(name, email, phone, role, active, id);

    // Mantener sincronizada la ficha de cliente si existe o crearla si cambia a rol cliente
    const linkedCustomer = db.prepare('SELECT id FROM customers WHERE user_id = ?').get(id);
    if (linkedCustomer) {
      db.prepare('UPDATE customers SET name = ?, email = ?, phone = ? WHERE id = ?')
        .run(name, email, phone, linkedCustomer.id);
    } else if (role === 'cliente') {
      db.prepare(`
        INSERT INTO customers (user_id, name, email, phone, company, address)
        VALUES (?, ?, ?, ?, '', '')
      `).run(id, name, email, phone);
    }

    if (req.body.password && String(req.body.password).length >= 6) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
        .run(hashPassword(req.body.password), id);
    }
  });

  res.json({ user: db.prepare('SELECT id, name, email, role, phone, active, created_at FROM users WHERE id = ?').get(id) });
});

app.delete('/api/users/:id', requireAuth(db), requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) {
    return res.status(400).json({ error: 'No puedes eliminar tu propia cuenta.' });
  }
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Usuario no encontrado.' });
  if (existing.role === 'admin' && existing.active) {
    const otherAdmins = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND active = 1 AND id != ?").get(id).count;
    if (otherAdmins === 0) {
      return res.status(400).json({ error: 'Debe quedar al menos un administrador activo en el sistema.' });
    }
  }

  // Las claves foráneas en tickets/customers usan ON DELETE SET NULL para preservar el historial
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ ok: true });
});

/* =====================================================================
   CUSTOMERS
   ===================================================================== */
app.get('/api/customers', requireAuth(db), requireRole('admin', 'tecnico'), (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  let rows = db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM tickets t WHERE t.customer_id = c.id) AS tickets_count,
      (SELECT COUNT(*) FROM tickets t WHERE t.customer_id = c.id AND t.status NOT IN ('entregado', 'cancelado')) AS active_tickets
    FROM customers c
    ORDER BY c.name ASC
  `).all();

  if (q) {
    rows = rows.filter(c =>
      [c.name, c.email, c.phone, c.company].some(v => String(v || '').toLowerCase().includes(q))
    );
  }
  res.json({ customers: rows });
});

app.post('/api/customers', requireAuth(db), requireRole('admin', 'tecnico'), (req, res) => {
  const { name, email = '', phone = '', company = '', address = '' } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'El nombre del cliente es obligatorio.' });
  }
  const r = db.prepare(`
    INSERT INTO customers (name, email, phone, company, address)
    VALUES (?, ?, ?, ?, ?)
  `).run(String(name).trim(), String(email).trim(), String(phone).trim(), String(company).trim(), String(address).trim());
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(Number(r.lastInsertRowid));
  res.status(201).json({ customer });
});

app.patch('/api/customers/:id', requireAuth(db), requireRole('admin', 'tecnico'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Cliente no encontrado.' });

  const name = req.body.name !== undefined ? String(req.body.name).trim() : existing.name;
  const email = req.body.email !== undefined ? String(req.body.email).trim() : existing.email;
  const phone = req.body.phone !== undefined ? String(req.body.phone).trim() : existing.phone;
  const company = req.body.company !== undefined ? String(req.body.company).trim() : existing.company;
  const address = req.body.address !== undefined ? String(req.body.address).trim() : existing.address;

  if (!name) return res.status(400).json({ error: 'El nombre es obligatorio.' });
  if (email && !isValidEmail(email)) return res.status(400).json({ error: 'Correo electrónico inválido.' });

  runTransaction(() => {
    db.prepare('UPDATE customers SET name = ?, email = ?, phone = ?, company = ?, address = ? WHERE id = ?')
      .run(name, email, phone, company, address, id);
    if (existing.user_id) {
      db.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?')
        .run(name, phone, existing.user_id);
    }
  });
  res.json({ customer: db.prepare('SELECT * FROM customers WHERE id = ?').get(id) });
});

app.delete('/api/customers/:id', requireAuth(db), requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, user_id FROM customers WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Cliente no encontrado.' });
  const used = db.prepare('SELECT COUNT(*) AS count FROM tickets WHERE customer_id = ?').get(id).count;
  if (used > 0) {
    return res.status(409).json({ error: 'No puedes eliminar un cliente con órdenes de servicio registradas.' });
  }
  if (existing.user_id) {
    return res.status(409).json({ error: 'Este cliente tiene una cuenta de acceso vinculada; elimínala o cambia su rol desde Usuarios.' });
  }
  db.prepare('DELETE FROM customers WHERE id = ?').run(id);
  res.json({ ok: true });
});

/* =====================================================================
   INVENTORY
   ===================================================================== */
app.get('/api/inventory', requireAuth(db), requireRole('admin', 'tecnico'), (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const lowOnly = req.query.low === '1';
  let rows = db.prepare('SELECT * FROM inventory_parts ORDER BY name ASC').all();
  if (lowOnly) rows = rows.filter(p => p.stock <= p.min_stock);
  if (q) {
    rows = rows.filter(p =>
      [p.sku, p.name, p.category, p.brand, p.location].some(v => String(v || '').toLowerCase().includes(q))
    );
  }
  res.json({ parts: rows });
});

app.post('/api/inventory', requireAuth(db), requireRole('admin', 'tecnico'), (req, res) => {
  const { sku, name, category = 'General', brand = '', stock = 0, min_stock = 3, unit_cost = 0, unit_price = 0, location = 'Estante A' } = req.body || {};
  if (!sku || !name) return res.status(400).json({ error: 'SKU y nombre de refacción son obligatorios.' });
  const cleanSku = String(sku).trim().toUpperCase();
  if (db.prepare('SELECT id FROM inventory_parts WHERE UPPER(sku) = ?').get(cleanSku)) {
    return res.status(409).json({ error: 'Ya existe una refacción con ese SKU.' });
  }
  const parsedCost = parseNonNegNumber(unit_cost, 0);
  const parsedPrice = parseNonNegNumber(unit_price, 0);
  if (parsedCost === null || parsedPrice === null) {
    return res.status(400).json({ error: 'Costo y precio deben ser números mayores o iguales a 0.' });
  }
  const r = db.prepare(`
    INSERT INTO inventory_parts (sku, name, category, brand, stock, min_stock, unit_cost, unit_price, location)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    cleanSku,
    String(name).trim(),
    String(category).trim(),
    String(brand).trim(),
    Math.max(0, parseInt(stock, 10) || 0),
    Math.max(0, parseInt(min_stock, 10) || 0),
    parsedCost,
    parsedPrice,
    String(location).trim()
  );
  res.status(201).json({ part: db.prepare('SELECT * FROM inventory_parts WHERE id = ?').get(Number(r.lastInsertRowid)) });
});

app.patch('/api/inventory/:id', requireAuth(db), requireRole('admin', 'tecnico'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM inventory_parts WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Refacción no encontrada.' });

  const sku = req.body.sku !== undefined ? String(req.body.sku).trim().toUpperCase() : existing.sku;
  const name = req.body.name !== undefined ? String(req.body.name).trim() : existing.name;
  const category = req.body.category !== undefined ? String(req.body.category).trim() : existing.category;
  const brand = req.body.brand !== undefined ? String(req.body.brand).trim() : existing.brand;
  const stock = req.body.stock !== undefined ? Math.max(0, parseInt(req.body.stock, 10) || 0) : existing.stock;
  const min_stock = req.body.min_stock !== undefined ? Math.max(0, parseInt(req.body.min_stock, 10) || 0) : existing.min_stock;
  const unit_cost = req.body.unit_cost !== undefined ? parseNonNegNumber(req.body.unit_cost) : existing.unit_cost;
  const unit_price = req.body.unit_price !== undefined ? parseNonNegNumber(req.body.unit_price) : existing.unit_price;
  if (!sku) return res.status(400).json({ error: 'El SKU es obligatorio.' });
  if (sku !== existing.sku.toUpperCase()) {
    const dupSku = db.prepare('SELECT id FROM inventory_parts WHERE UPPER(sku) = ? AND id != ?').get(sku, id);
    if (dupSku) return res.status(409).json({ error: 'Ya existe otra refacción con ese SKU.' });
  }
  if (unit_cost === null || unit_price === null) {
    return res.status(400).json({ error: 'Costo y precio deben ser números válidos (>= 0).' });
  }
  const location = req.body.location !== undefined ? String(req.body.location).trim() : existing.location;
  if (!name) return res.status(400).json({ error: 'El nombre de la refacción es obligatorio.' });

  let nextStock = stock;
  if (req.body.stock_delta !== undefined) {
    nextStock = Math.max(0, existing.stock + (parseInt(req.body.stock_delta, 10) || 0));
  }

  db.prepare(`
    UPDATE inventory_parts
    SET sku = ?, name = ?, category = ?, brand = ?, stock = ?, min_stock = ?, unit_cost = ?, unit_price = ?, location = ?,
        updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(sku, name, category, brand, nextStock, min_stock, unit_cost, unit_price, location, id);

  res.json({ part: db.prepare('SELECT * FROM inventory_parts WHERE id = ?').get(id) });
});

app.delete('/api/inventory/:id', requireAuth(db), requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const used = db.prepare('SELECT COUNT(*) AS count FROM ticket_parts WHERE part_id = ?').get(id).count;
  if (used > 0) {
    return res.status(409).json({ error: 'Esta refacción ya está registrada en órdenes de servicio y no puede eliminarse.' });
  }
  const r = db.prepare('DELETE FROM inventory_parts WHERE id = ?').run(id);
  if (r.changes === 0) return res.status(404).json({ error: 'Refacción no encontrada.' });
  res.json({ ok: true });
});

/* =====================================================================
   TICKETS & SERVICE ORDERS
   ===================================================================== */
app.get('/api/tickets', requireAuth(db), (req, res) => {
  const isClient = req.user.role === 'cliente';
  const status = String(req.query.status || '').trim();
  const priority = String(req.query.priority || '').trim();
  const q = String(req.query.q || '').trim().toLowerCase();

  let rows = db.prepare(`
    SELECT t.*,
      c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email, c.company AS customer_company,
      u.name AS tech_name,
      (SELECT GROUP_CONCAT(tp.quantity || 'x ' || tp.part_name, '; ')
         FROM ticket_parts tp WHERE tp.ticket_id = t.id) AS parts_summary
    FROM tickets t
    JOIN customers c ON c.id = t.customer_id
    LEFT JOIN users u ON u.id = t.assigned_to
    ORDER BY t.updated_at DESC, t.id DESC
  `).all();

  if (isClient) {
    const myCustomerId = getCustomerIdForUser(req.user.id);
    rows = rows.filter(t => t.customer_id === myCustomerId);
  }
  if (status && status !== 'todos') rows = rows.filter(t => t.status === status);
  if (priority && priority !== 'todas') rows = rows.filter(t => t.priority === priority);
  if (q) {
    rows = rows.filter(t =>
      [t.folio, t.customer_name, t.device_type, t.brand, t.model, t.serial_number, t.issue_description, t.tech_name]
        .some(v => String(v || '').toLowerCase().includes(q))
    );
  }

  res.json({ tickets: rows });
});

app.get('/api/tickets/:id', requireAuth(db), (req, res) => {
  const id = Number(req.params.id);
  const ticket = getTicketFull(id);
  if (!ticket) return res.status(404).json({ error: 'Orden no encontrada.' });

  if (req.user.role === 'cliente') {
    const myCustomerId = getCustomerIdForUser(req.user.id);
    if (ticket.customer_id !== myCustomerId) {
      return res.status(403).json({ error: 'No tienes acceso a esta orden.' });
    }
    ticket.comments = ticket.comments.filter(c => !c.is_internal);
  }

  res.json({ ticket });
});

app.post('/api/tickets', requireAuth(db), (req, res) => {
  const isClient = req.user.role === 'cliente';
  const body = req.body || {};

  let customerId = isClient ? getCustomerIdForUser(req.user.id) : Number(body.customer_id);
  if (!customerId || !db.prepare('SELECT id FROM customers WHERE id = ?').get(customerId)) {
    return res.status(400).json({ error: 'Selecciona un cliente válido.' });
  }
  if (!body.device_type || !body.brand || !body.model || !body.issue_description) {
    return res.status(400).json({ error: 'Tipo de equipo, marca, modelo y descripción de la falla son obligatorios.' });
  }

  const priority = VALID_PRIORITIES.includes(body.priority) ? body.priority : 'media';
  let assignedTo = null;
  if (!isClient && body.assigned_to) {
    const tech = db.prepare("SELECT id FROM users WHERE id = ? AND role IN ('admin', 'tecnico') AND active = 1").get(Number(body.assigned_to));
    if (!tech) return res.status(400).json({ error: 'Técnico asignado inválido o inactivo.' });
    assignedTo = tech.id;
  }
  const laborCost = !isClient ? parseNonNegNumber(body.labor_cost, 0) : 0;
  if (laborCost === null) {
    return res.status(400).json({ error: 'La mano de obra debe ser un número válido (>= 0).' });
  }
  const warrantyDays = !isClient ? Math.max(0, parseInt(body.warranty_days, 10) || 0) : 30;

  const ticketId = runTransaction(() => {
    const folio = generateNextFolio(db);
    const r = db.prepare(`
      INSERT INTO tickets (
        folio, customer_id, assigned_to, device_type, brand, model, serial_number,
        accessories, issue_description, status, priority, labor_cost, parts_cost, total_cost, warranty_days
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'recibido', ?, ?, 0, ?, ?)
    `).run(
      folio,
      customerId,
      assignedTo,
      String(body.device_type).trim(),
      String(body.brand).trim(),
      String(body.model).trim(),
      String(body.serial_number || '').trim(),
      String(body.accessories || '').trim(),
      String(body.issue_description).trim(),
      priority,
      laborCost,
      laborCost,
      warrantyDays
    );
    const id = Number(r.lastInsertRowid);
    db.prepare(`
      INSERT INTO ticket_comments (ticket_id, user_id, author_name, author_role, message, is_internal)
      VALUES (?, ?, ?, ?, ?, 0)
    `).run(id, req.user.id, req.user.name, req.user.role, 'Orden de servicio registrada en el sistema.');
    return id;
  });

  res.status(201).json({ ticket: getTicketFull(ticketId) });
});

app.patch('/api/tickets/:id', requireAuth(db), requireRole('admin', 'tecnico'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Orden no encontrada.' });

  const status = req.body.status !== undefined ? req.body.status : existing.status;
  const priority = req.body.priority !== undefined ? req.body.priority : existing.priority;
  if (!VALID_STATUSES.includes(status)) return res.status(400).json({ error: 'Estado no válido.' });
  if (!VALID_PRIORITIES.includes(priority)) return res.status(400).json({ error: 'Prioridad no válida.' });

  let assignedTo = existing.assigned_to;
  if (req.body.assigned_to !== undefined) {
    if (!req.body.assigned_to) {
      assignedTo = null;
    } else {
      const tech = db.prepare("SELECT id FROM users WHERE id = ? AND role IN ('admin', 'tecnico') AND active = 1").get(Number(req.body.assigned_to));
      if (!tech) return res.status(400).json({ error: 'Técnico asignado inválido o inactivo.' });
      assignedTo = tech.id;
    }
  }
  const deviceType = req.body.device_type !== undefined ? String(req.body.device_type).trim() : existing.device_type;
  const brand = req.body.brand !== undefined ? String(req.body.brand).trim() : existing.brand;
  const model = req.body.model !== undefined ? String(req.body.model).trim() : existing.model;
  const issueDescription = req.body.issue_description !== undefined ? String(req.body.issue_description).trim() : existing.issue_description;
  if (!deviceType || !brand || !model || !issueDescription) {
    return res.status(400).json({ error: 'Tipo, marca, modelo y falla reportada son obligatorios.' });
  }
  const diagnosis = req.body.diagnosis !== undefined ? String(req.body.diagnosis) : existing.diagnosis;
  const accessories = req.body.accessories !== undefined ? String(req.body.accessories) : existing.accessories;
  const serialNumber = req.body.serial_number !== undefined ? String(req.body.serial_number) : existing.serial_number;
  const laborCost = req.body.labor_cost !== undefined ? parseNonNegNumber(req.body.labor_cost) : existing.labor_cost;
  if (laborCost === null) {
    return res.status(400).json({ error: 'La mano de obra debe ser un número válido (>= 0).' });
  }
  const warrantyDays = req.body.warranty_days !== undefined ? Math.max(0, parseInt(req.body.warranty_days, 10) || 0) : existing.warranty_days;

  let setCompletedExpr = 'completed_at = ?';
  let completedVal = existing.completed_at;
  if ((status === 'listo' || status === 'entregado') && !existing.completed_at) {
    setCompletedExpr = "completed_at = datetime('now', 'localtime')";
    completedVal = undefined;
  } else if (!['listo', 'entregado'].includes(status)) {
    completedVal = null;
  }

  runTransaction(() => {
    if (completedVal === undefined) {
      db.prepare(`
        UPDATE tickets
        SET status = ?, priority = ?, assigned_to = ?, device_type = ?, brand = ?, model = ?,
            issue_description = ?, diagnosis = ?, accessories = ?, serial_number = ?,
            labor_cost = ?, warranty_days = ?, ${setCompletedExpr},
            updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `).run(status, priority, assignedTo, deviceType, brand, model, issueDescription, diagnosis, accessories, serialNumber, laborCost, warrantyDays, id);
    } else {
      db.prepare(`
        UPDATE tickets
        SET status = ?, priority = ?, assigned_to = ?, device_type = ?, brand = ?, model = ?,
            issue_description = ?, diagnosis = ?, accessories = ?, serial_number = ?,
            labor_cost = ?, warranty_days = ?, ${setCompletedExpr},
            updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `).run(status, priority, assignedTo, deviceType, brand, model, issueDescription, diagnosis, accessories, serialNumber, laborCost, warrantyDays, completedVal, id);
    }

    recalcTicketTotals(db, id);

    if (status !== existing.status) {
      db.prepare(`
        INSERT INTO ticket_comments (ticket_id, user_id, author_name, author_role, message, is_internal)
        VALUES (?, ?, ?, ?, ?, 0)
      `).run(
        id,
        req.user.id,
        req.user.name,
        req.user.role,
        `Estado actualizado: ${STATUS_LABELS[existing.status] || existing.status} → ${STATUS_LABELS[status] || status}.`
      );
    }
  });

  res.json({ ticket: getTicketFull(id) });
});

app.delete('/api/tickets/:id', requireAuth(db), requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  try {
    runTransaction(() => {
      const existing = db.prepare('SELECT id FROM tickets WHERE id = ?').get(id);
      if (!existing) throw Object.assign(new Error('Orden no encontrada.'), { statusCode: 404 });
      const parts = db.prepare('SELECT part_id, quantity FROM ticket_parts WHERE ticket_id = ?').all(id);
      for (const p of parts) {
        db.prepare("UPDATE inventory_parts SET stock = stock + ?, updated_at = datetime('now', 'localtime') WHERE id = ?").run(p.quantity, p.part_id);
      }
      db.prepare('DELETE FROM tickets WHERE id = ?').run(id);
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Add spare part to ticket (atomic stock deduction)
app.post('/api/tickets/:id/parts', requireAuth(db), requireRole('admin', 'tecnico'), (req, res) => {
  const ticketId = Number(req.params.id);
  const partId = Number(req.body?.part_id);
  const quantity = parsePositiveInt(req.body?.quantity);
  if (!partId || !quantity) {
    return res.status(400).json({ error: 'Selecciona una refacción y una cantidad entera mayor o igual a 1.' });
  }

  try {
    runTransaction(() => {
      const ticket = db.prepare('SELECT id FROM tickets WHERE id = ?').get(ticketId);
      if (!ticket) throw Object.assign(new Error('Orden no encontrada.'), { statusCode: 404 });

      const part = db.prepare('SELECT * FROM inventory_parts WHERE id = ?').get(partId);
      if (!part) throw Object.assign(new Error('Refacción no encontrada.'), { statusCode: 404 });
      if (part.stock < quantity) {
        throw Object.assign(
          new Error(`Stock insuficiente para "${part.name}" (disponibles: ${part.stock}).`),
          { statusCode: 409 }
        );
      }

      db.prepare(`
        UPDATE inventory_parts
        SET stock = stock - ?, updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `).run(quantity, partId);

      const subtotal = Math.round(part.unit_price * quantity * 100) / 100;
      db.prepare(`
        INSERT INTO ticket_parts (ticket_id, part_id, part_name, part_sku, quantity, unit_price, subtotal, added_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(ticketId, partId, part.name, part.sku, quantity, part.unit_price, subtotal, req.user.id);

      recalcTicketTotals(db, ticketId);

      db.prepare(`
        INSERT INTO ticket_comments (ticket_id, user_id, author_name, author_role, message, is_internal)
        VALUES (?, ?, ?, ?, ?, 0)
      `).run(ticketId, req.user.id, req.user.name, req.user.role, `Refacción agregada: ${quantity}× ${part.name} (${part.sku}).`);
    });

    res.status(201).json({ ticket: getTicketFull(ticketId) });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Remove spare part from ticket (restores stock)
app.delete('/api/tickets/:id/parts/:lineId', requireAuth(db), requireRole('admin', 'tecnico'), (req, res) => {
  const ticketId = Number(req.params.id);
  const lineId = Number(req.params.lineId);

  try {
    runTransaction(() => {
      const line = db.prepare('SELECT * FROM ticket_parts WHERE id = ? AND ticket_id = ?').get(lineId, ticketId);
      if (!line) throw Object.assign(new Error('Registro de refacción no encontrado.'), { statusCode: 404 });

      db.prepare(`
        UPDATE inventory_parts
        SET stock = stock + ?, updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `).run(line.quantity, line.part_id);

      db.prepare('DELETE FROM ticket_parts WHERE id = ?').run(lineId);
      recalcTicketTotals(db, ticketId);

      db.prepare(`
        INSERT INTO ticket_comments (ticket_id, user_id, author_name, author_role, message, is_internal)
        VALUES (?, ?, ?, ?, ?, 0)
      `).run(ticketId, req.user.id, req.user.name, req.user.role, `Refacción retirada (devuelta a inventario): ${line.quantity}× ${line.part_name} (${line.part_sku}).`);
    });

    res.json({ ticket: getTicketFull(ticketId) });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Add comment/timeline update
app.post('/api/tickets/:id/comments', requireAuth(db), (req, res) => {
  const ticketId = Number(req.params.id);
  const message = String(req.body?.message || '').trim();
  if (!message) return res.status(400).json({ error: 'Escribe un comentario.' });

  const ticket = db.prepare('SELECT id, customer_id FROM tickets WHERE id = ?').get(ticketId);
  if (!ticket) return res.status(404).json({ error: 'Orden no encontrada.' });

  const isClient = req.user.role === 'cliente';
  if (isClient && ticket.customer_id !== getCustomerIdForUser(req.user.id)) {
    return res.status(403).json({ error: 'No tienes acceso a esta orden.' });
  }

  const isInternal = !isClient && req.body?.is_internal ? 1 : 0;
  db.prepare(`
    INSERT INTO ticket_comments (ticket_id, user_id, author_name, author_role, message, is_internal)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(ticketId, req.user.id, req.user.name, req.user.role, message, isInternal);

  db.prepare("UPDATE tickets SET updated_at = datetime('now', 'localtime') WHERE id = ?").run(ticketId);

  const updated = getTicketFull(ticketId);
  if (isClient) updated.comments = updated.comments.filter(c => !c.is_internal);
  res.status(201).json({ ticket: updated });
});

app.use((err, req, res, next) => {
  console.error('[API ERROR]', err);
  res.status(500).json({ error: 'Error interno del servidor.' });
});

app.listen(PORT, () => {
  console.log(`TechDesk API escuchando en http://localhost:${PORT}`);
});
