import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import { db, withTransaction } from './db.ts';
import {
  ALL_PERMISSIONS,
  authenticateOptional,
  type AuthedRequest,
  checkLoginRateLimit,
  createSession,
  DEFAULT_ROLE_PERMISSIONS,
  getClientIp,
  hashPassword,
  isValidHttpOrUploadUrl,
  isValidImei,
  type Permission,
  publicRateLimit,
  recordLoginAttempt,
  requireAuth,
  requirePermission,
  requireStaff,
  resolveSafeUploadPath,
  saveValidatedUpload,
  type UserRole,
  verifyPassword,
  writeAuditLog,
} from './security.ts';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function genRef(prefix: string): string {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  return `${prefix}-${datePart}-${rand}`;
}

function cleanStr(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function cleanNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function createApiRouter() {
  const router = express.Router();
  router.use(authenticateOptional);

  // ---------------------------------------------------------------------------
  // AUTH & FIRST-RUN OWNER BOOTSTRAP
  // ---------------------------------------------------------------------------
  router.get('/auth/bootstrap-status', (_req: Request, res: Response) => {
    const ownerRow = db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'OWNER'`).get() as {
      count: number;
    };
    res.json({ setupRequired: ownerRow.count === 0 });
  });

  router.post('/auth/setup-owner', (req: Request, res: Response) => {
    const fullName = cleanStr(req.body?.full_name, 120);
    const email = cleanStr(req.body?.email, 160).toLowerCase();
    const phone = cleanStr(req.body?.phone, 30);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.length < 6) {
      res.status(400).json({ error: 'يرجى إدخال الاسم والبريد الإلكتروني ورقم الجوال بشكل صحيح.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.' });
      return;
    }

    const ip = getClientIp(req);
    const ua = cleanStr(req.headers['user-agent'], 250);

    try {
      const result = withTransaction(() => {
        const ownerCheck = db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'OWNER'`).get() as {
          count: number;
        };
        if (ownerCheck.count > 0) {
          return { conflict: true as const };
        }

        const existingEmail = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
        if (existingEmail) {
          return { emailExists: true as const };
        }

        const passwordHash = hashPassword(password);
        const permissionsJson = JSON.stringify(DEFAULT_ROLE_PERMISSIONS.OWNER);
        const info = db
          .prepare(
            `INSERT INTO users (full_name, email, phone, password_hash, role, permissions_json)
             VALUES (?, ?, ?, ?, 'OWNER', ?)`
          )
          .run(fullName, email, phone, passwordHash, permissionsJson);

        const userId = Number(info.lastInsertRowid);
        writeAuditLog({
          userId,
          userEmail: email,
          action: 'OWNER_BOOTSTRAP',
          entityType: 'user',
          entityId: userId,
          details: { role: 'OWNER' },
          ipAddress: ip,
        });

        const session = createSession(userId, ip, ua);
        return {
          conflict: false as const,
          user: {
            id: userId,
            full_name: fullName,
            email,
            phone,
            role: 'OWNER' as UserRole,
            permissions: DEFAULT_ROLE_PERMISSIONS.OWNER,
          },
          session,
        };
      });

      if ('conflict' in result && result.conflict) {
        res.status(403).json({ error: 'تم إعداد حساب المالك مسبقاً ولا يمكن تكرار هذه العملية.' });
        return;
      }
      if ('emailExists' in result && result.emailExists) {
        res.status(409).json({ error: 'البريد الإلكتروني مسجل مسبقاً.' });
        return;
      }

      res.status(201).json({
        token: result.session.token,
        csrfToken: result.session.csrfToken,
        user: result.user,
      });
    } catch (err) {
      console.error('setup-owner error:', err);
      res.status(500).json({ error: 'تعذر إنشاء حساب المالك.' });
    }
  });

  router.post('/auth/register', publicRateLimit(10, 15 * 60 * 1000), (req: Request, res: Response) => {
    const fullName = cleanStr(req.body?.full_name, 120);
    const email = cleanStr(req.body?.email, 160).toLowerCase();
    const phone = cleanStr(req.body?.phone, 30);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.length < 6) {
      res.status(400).json({ error: 'يرجى التحقق من البيانات المدخلة.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.' });
      return;
    }

    const exists = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
    if (exists) {
      res.status(409).json({ error: 'البريد الإلكتروني مستخدم مسبقاً.' });
      return;
    }

    const ip = getClientIp(req);
    const ua = cleanStr(req.headers['user-agent'], 250);
    const passwordHash = hashPassword(password);
    const info = db
      .prepare(
        `INSERT INTO users (full_name, email, phone, password_hash, role, permissions_json)
         VALUES (?, ?, ?, ?, 'CUSTOMER', '[]')`
      )
      .run(fullName, email, phone, passwordHash);
    const userId = Number(info.lastInsertRowid);
    const session = createSession(userId, ip, ua);
    writeAuditLog({
      userId,
      userEmail: email,
      action: 'CUSTOMER_REGISTER',
      entityType: 'user',
      entityId: userId,
      ipAddress: ip,
    });

    res.status(201).json({
      token: session.token,
      csrfToken: session.csrfToken,
      user: {
        id: userId,
        full_name: fullName,
        email,
        phone,
        role: 'CUSTOMER',
        permissions: [],
      },
    });
  });

  router.post('/auth/login', (req: Request, res: Response) => {
    const email = cleanStr(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const ip = getClientIp(req);
    const ua = cleanStr(req.headers['user-agent'], 250);

    if (!email || !password) {
      res.status(400).json({ error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' });
      return;
    }

    const limit = checkLoginRateLimit(email, ip);
    if (!limit.allowed) {
      res.status(429).json({
        error: `تم حظر تسجيل الدخول مؤقتاً لكثرة المحاولات الخاطئة. حاول بعد ${Math.ceil(limit.retryAfterSec / 60)} دقيقة.`,
      });
      return;
    }

    const row = db
      .prepare(
        `SELECT id, full_name, email, phone, password_hash, role, permissions_json, is_active
         FROM users WHERE email = ?`
      )
      .get(email) as
      | {
          id: number;
          full_name: string;
          email: string;
          phone: string;
          password_hash: string;
          role: UserRole;
          permissions_json: string;
          is_active: number;
        }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      recordLoginAttempt(email, ip, false);
      writeAuditLog({
        userEmail: email,
        action: 'LOGIN_FAILED',
        entityType: 'auth',
        ipAddress: ip,
      });
      res.status(401).json({ error: 'بيانات الدخول غير صحيحة.' });
      return;
    }

    if (!row.is_active) {
      res.status(403).json({ error: 'تم تعطيل هذا الحساب. يرجى مراجعة مالك المتجر.' });
      return;
    }

    recordLoginAttempt(email, ip, true);
    const session = createSession(row.id, ip, ua);
    const permissions =
      row.role === 'OWNER'
        ? [...ALL_PERMISSIONS]
        : row.role === 'CUSTOMER'
          ? []
          : (JSON.parse(row.permissions_json || '[]') as Permission[]);

    writeAuditLog({
      userId: row.id,
      userEmail: row.email,
      action: 'LOGIN_SUCCESS',
      entityType: 'auth',
      ipAddress: ip,
    });

    res.json({
      token: session.token,
      csrfToken: session.csrfToken,
      user: {
        id: row.id,
        full_name: row.full_name,
        email: row.email,
        phone: row.phone,
        role: row.role,
        permissions,
      },
    });
  });

  router.post('/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.user) {
      db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(req.user.token_hash);
      writeAuditLog({
        userId: req.user.id,
        userEmail: req.user.email,
        action: 'LOGOUT',
        entityType: 'auth',
        ipAddress: getClientIp(req),
      });
    }
    res.json({ ok: true });
  });

  router.get('/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({
      csrfToken: req.user!.csrf_token,
      user: {
        id: req.user!.id,
        full_name: req.user!.full_name,
        email: req.user!.email,
        phone: req.user!.phone,
        role: req.user!.role,
        permissions: req.user!.permissions,
      },
    });
  });

  // ---------------------------------------------------------------------------
  // PROTECTED & PUBLIC UPLOAD SERVING
  // ---------------------------------------------------------------------------
  router.get('/uploads/products/:filename', (req: Request, res: Response) => {
    const resolved = resolveSafeUploadPath('products', req.params.filename);
    if (!resolved) {
      res.status(404).json({ error: 'الملف غير موجود.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolved);
  });

  router.get('/uploads/receipts/:filename', requireAuth, (req: AuthedRequest, res: Response) => {
    const canView =
      req.user!.role === 'OWNER' ||
      req.user!.permissions.includes('manage_orders') ||
      req.user!.permissions.includes('manage_debts');
    if (!canView) {
      res.status(403).json({ error: 'غير مصرح بعرض الإيصالات.' });
      return;
    }
    const resolved = resolveSafeUploadPath('receipts', req.params.filename);
    if (!resolved) {
      res.status(404).json({ error: 'الإيصال غير موجود.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolved);
  });

  // ---------------------------------------------------------------------------
  // PUBLIC STOREFRONT ENDPOINTS
  // ---------------------------------------------------------------------------
  router.get('/public/store-info', (_req: Request, res: Response) => {
    const settings = db
      .prepare(
        `SELECT store_name, phone, whatsapp, address, instagram_url, facebook_url, tiktok_url, x_url, bank_account_info
         FROM store_settings WHERE id = 1`
      )
      .get();
    res.json(settings || {});
  });

  router.get('/public/catalog', (req: Request, res: Response) => {
    const q = cleanStr(req.query.q, 120);
    const categoryId = cleanNum(req.query.categoryId, 0);
    const brandId = cleanNum(req.query.brandId, 0);
    const productType = cleanStr(req.query.type, 20);
    const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== '' ? cleanNum(req.query.minPrice, -1) : null;
    const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== '' ? cleanNum(req.query.maxPrice, -1) : null;

    const categories = db.prepare(`SELECT id, name_ar, slug, description FROM categories ORDER BY name_ar ASC`).all();
    const brands = db.prepare(`SELECT id, name, country FROM brands ORDER BY name ASC`).all();

    let sql = `
      SELECT p.id, p.category_id, p.brand_id, p.name, p.sku, p.product_type,
             p.price, p.stock_qty, p.warranty_months, p.specs_json, p.description, p.image_url,
             c.name_ar AS category_name, b.name AS brand_name,
             (SELECT COUNT(*) FROM phone_imeis pi WHERE pi.product_id = p.id AND pi.status = 'IN_STOCK') AS available_imeis
      FROM products p
      JOIN categories c ON c.id = p.category_id
      JOIN brands b ON b.id = p.brand_id
      WHERE p.is_active = 1
    `;
    const params: (string | number)[] = [];

    if (q) {
      sql += ` AND (p.name LIKE ? OR p.description LIKE ? OR p.sku LIKE ? OR b.name LIKE ?)`;
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    if (categoryId > 0) {
      sql += ` AND p.category_id = ?`;
      params.push(categoryId);
    }
    if (brandId > 0) {
      sql += ` AND p.brand_id = ?`;
      params.push(brandId);
    }
    if (productType === 'PHONE' || productType === 'ACCESSORY') {
      sql += ` AND p.product_type = ?`;
      params.push(productType);
    }
    if (minPrice !== null && minPrice >= 0) {
      sql += ` AND p.price >= ?`;
      params.push(minPrice);
    }
    if (maxPrice !== null && maxPrice >= 0) {
      sql += ` AND p.price <= ?`;
      params.push(maxPrice);
    }

    sql += ` ORDER BY p.id DESC`;
    const products = db.prepare(sql).all(...params);

    res.json({ categories, brands, products });
  });

  router.post(
    '/public/orders',
    publicRateLimit(15, 15 * 60 * 1000),
    upload.single('receipt'),
    (req: AuthedRequest, res: Response) => {
      const customerName = cleanStr(req.body?.customer_name, 120);
      const customerPhone = cleanStr(req.body?.customer_phone, 30);
      const customerAddress = cleanStr(req.body?.customer_address, 300);
      const paymentMethod = cleanStr(req.body?.payment_method, 30);
      const notes = cleanStr(req.body?.notes, 500);

      let items: Array<{ product_id: number; quantity: number }> = [];
      try {
        const rawItems = typeof req.body?.items === 'string' ? JSON.parse(req.body.items) : req.body?.items;
        if (Array.isArray(rawItems)) {
          items = rawItems.map((it) => ({
            product_id: Number(it?.product_id),
            quantity: Number(it?.quantity),
          }));
        }
      } catch {
        res.status(400).json({ error: 'تنسيق عناصر السلة غير صالح.' });
        return;
      }

      if (
        customerName.length < 2 ||
        customerPhone.length < 6 ||
        customerAddress.length < 4 ||
        !['CASH', 'BANK_TRANSFER'].includes(paymentMethod) ||
        items.length === 0
      ) {
        res.status(400).json({ error: 'يرجى إكمال بيانات العميل والسلة وطريقة الدفع.' });
        return;
      }

      let receiptPath = '';
      if (req.file) {
        const saved = saveValidatedUpload(req.file.buffer, 'receipts');
        if (!saved) {
          res.status(400).json({ error: 'صيغة إيصال التحويل غير صالحة (المسموح: JPG أو PNG أو WebP).' });
          return;
        }
        receiptPath = saved;
      }

      if (paymentMethod === 'BANK_TRANSFER' && !receiptPath) {
        res.status(400).json({ error: 'يرجى إرفاق صورة إيصال التحويل البنكي.' });
        return;
      }

      try {
        const created = withTransaction(() => {
          let totalAmount = 0;
          const resolvedItems: Array<{
            product_id: number;
            product_name: string;
            quantity: number;
            unit_price: number;
            subtotal: number;
          }> = [];

          for (const reqItem of items) {
            if (!Number.isInteger(reqItem.product_id) || !Number.isInteger(reqItem.quantity) || reqItem.quantity <= 0) {
              throw new Error('INVALID_ITEM');
            }
            const product = db
              .prepare(`SELECT id, name, price, stock_qty, is_active FROM products WHERE id = ?`)
              .get(reqItem.product_id) as
              | { id: number; name: string; price: number; stock_qty: number; is_active: number }
              | undefined;
            if (!product || !product.is_active) {
              throw new Error('PRODUCT_UNAVAILABLE');
            }
            if (product.stock_qty < reqItem.quantity) {
              throw new Error(`INSUFFICIENT_STOCK:${product.name}`);
            }

            const subtotal = Number((product.price * reqItem.quantity).toFixed(2));
            totalAmount = Number((totalAmount + subtotal).toFixed(2));
            resolvedItems.push({
              product_id: product.id,
              product_name: product.name,
              quantity: reqItem.quantity,
              unit_price: product.price,
              subtotal,
            });
          }

          const orderNumber = genRef('ORD');
          const transferStatus = paymentMethod === 'BANK_TRANSFER' ? 'PENDING_REVIEW' : 'NONE';
          const orderRes = db
            .prepare(
              `INSERT INTO orders (order_number, customer_id, customer_name, customer_phone, customer_address,
                                   payment_method, transfer_receipt_path, transfer_status, status, total_amount, notes)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'NEW', ?, ?)`
            )
            .run(
              orderNumber,
              req.user?.id ?? null,
              customerName,
              customerPhone,
              customerAddress,
              paymentMethod,
              receiptPath,
              transferStatus,
              totalAmount,
              notes
            );

          const orderId = Number(orderRes.lastInsertRowid);
          const insertOrderItem = db.prepare(
            `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, subtotal)
             VALUES (?, ?, ?, ?, ?, ?)`
          );
          const deductStock = db.prepare(
            `UPDATE products SET stock_qty = stock_qty - ?, updated_at = datetime('now') WHERE id = ?`
          );
          const logMovement = db.prepare(
            `INSERT INTO inventory_movements (product_id, movement_type, quantity, reference_type, reference_id, note, created_by)
             VALUES (?, 'OUT', ?, 'ORDER', ?, ?, ?)`
          );

          for (const item of resolvedItems) {
            insertOrderItem.run(orderId, item.product_id, item.product_name, item.quantity, item.unit_price, item.subtotal);
            deductStock.run(item.quantity, item.product_id);
            logMovement.run(
              item.product_id,
              item.quantity,
              orderId,
              `حجز/طلب إلكتروني رقم ${orderNumber}`,
              req.user?.id ?? null
            );
          }

          writeAuditLog({
            userId: req.user?.id ?? null,
            userEmail: req.user?.email ?? customerPhone,
            action: 'ORDER_CREATED',
            entityType: 'order',
            entityId: orderId,
            details: { orderNumber, totalAmount, paymentMethod },
            ipAddress: getClientIp(req),
          });

          return { id: orderId, order_number: orderNumber, total_amount: totalAmount };
        });

        res.status(201).json(created);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'INVALID_ITEM') {
          res.status(400).json({ error: 'بيانات المنتجات المطلوبة غير صالحة.' });
        } else if (msg === 'PRODUCT_UNAVAILABLE') {
          res.status(404).json({ error: 'أحد المنتجات المختارة غير متاح حالياً.' });
        } else if (msg.startsWith('INSUFFICIENT_STOCK:')) {
          const name = msg.split(':')[1];
          res.status(409).json({ error: `الكمية المطلوبة غير متوفرة للمنتج: ${name}` });
        } else {
          console.error('order create error:', err);
          res.status(500).json({ error: 'تعذر تسجيل الطلب حالياً.' });
        }
      }
    }
  );

  router.post('/public/repairs', publicRateLimit(15, 15 * 60 * 1000), (req: AuthedRequest, res: Response) => {
    const customerName = cleanStr(req.body?.customer_name, 120);
    const customerPhone = cleanStr(req.body?.customer_phone, 30);
    const deviceBrand = cleanStr(req.body?.device_brand, 80);
    const deviceModel = cleanStr(req.body?.device_model, 100);
    const deviceImei = cleanStr(req.body?.device_imei, 20);
    const problemDescription = cleanStr(req.body?.problem_description, 1000);

    if (
      customerName.length < 2 ||
      customerPhone.length < 6 ||
      deviceBrand.length < 2 ||
      deviceModel.length < 1 ||
      problemDescription.length < 5
    ) {
      res.status(400).json({ error: 'يرجى إكمال بيانات العميل والجهاز ووصف العطل.' });
      return;
    }

    if (deviceImei && !isValidImei(deviceImei)) {
      res.status(400).json({ error: 'رقم IMEI يجب أن يتكون من 15 رقماً بالضبط.' });
      return;
    }

    const ticketNumber = genRef('REP');
    const info = db
      .prepare(
        `INSERT INTO repair_tickets (ticket_number, customer_id, customer_name, customer_phone,
                                     device_brand, device_model, device_imei, problem_description, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'RECEIVED')`
      )
      .run(
        ticketNumber,
        req.user?.id ?? null,
        customerName,
        customerPhone,
        deviceBrand,
        deviceModel,
        deviceImei,
        problemDescription
      );

    writeAuditLog({
      userId: req.user?.id ?? null,
      userEmail: req.user?.email ?? customerPhone,
      action: 'REPAIR_REQUEST_CREATED',
      entityType: 'repair_ticket',
      entityId: Number(info.lastInsertRowid),
      details: { ticketNumber, deviceBrand, deviceModel },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ id: Number(info.lastInsertRowid), ticket_number: ticketNumber });
  });

  router.get('/public/track', publicRateLimit(30, 15 * 60 * 1000), (req: Request, res: Response) => {
    const code = cleanStr(req.query.code, 40).toUpperCase();
    const phone = cleanStr(req.query.phone, 30);

    if (!code || !phone) {
      res.status(400).json({ error: 'يرجى إدخال رقم الطلب أو التذكرة مع رقم الجوال للتحقق.' });
      return;
    }

    if (code.startsWith('ORD-')) {
      const order = db
        .prepare(
          `SELECT id, order_number, customer_name, payment_method, transfer_status, status, total_amount, created_at, updated_at
           FROM orders WHERE order_number = ? AND customer_phone = ?`
        )
        .get(code, phone) as { id: number } | undefined;

      if (!order) {
        res.status(404).json({ error: 'لم يتم العثور على طلب مطابق لهذه البيانات.' });
        return;
      }

      const items = db
        .prepare(`SELECT product_name, quantity, unit_price, subtotal FROM order_items WHERE order_id = ?`)
        .all(order.id);
      res.json({ type: 'ORDER', record: { ...order, items } });
      return;
    }

    if (code.startsWith('REP-')) {
      const ticket = db
        .prepare(
          `SELECT rt.id, rt.ticket_number, rt.customer_name, rt.device_brand, rt.device_model,
                  rt.problem_description, rt.intake_condition, rt.status, rt.parts_cost,
                  rt.labor_cost, rt.total_cost, rt.paid_amount, rt.received_at, rt.delivered_at,
                  u.full_name AS technician_name
           FROM repair_tickets rt
           LEFT JOIN users u ON u.id = rt.technician_id
           WHERE rt.ticket_number = ? AND rt.customer_phone = ?`
        )
        .get(code, phone) as { id: number } | undefined;

      if (!ticket) {
        res.status(404).json({ error: 'لم يتم العثور على طلب صيانة مطابق لهذه البيانات.' });
        return;
      }

      const parts = db
        .prepare(`SELECT part_name, quantity, unit_cost, subtotal FROM repair_parts WHERE ticket_id = ?`)
        .all(ticket.id);
      res.json({ type: 'REPAIR', record: { ...ticket, parts } });
      return;
    }

    res.status(400).json({ error: 'صيغة الرقم غير معروفة (يبدأ بـ ORD- للطلبات أو REP- للصيانة).' });
  });

  router.get('/customer/my-activity', requireAuth, (req: AuthedRequest, res: Response) => {
    const orders = db
      .prepare(
        `SELECT id, order_number, payment_method, transfer_status, status, total_amount, created_at
         FROM orders
         WHERE customer_id = ? OR customer_phone = ?
         ORDER BY id DESC`
      )
      .all(req.user!.id, req.user!.phone);

    const repairs = db
      .prepare(
        `SELECT id, ticket_number, device_brand, device_model, status, total_cost, paid_amount, received_at
         FROM repair_tickets
         WHERE customer_id = ? OR customer_phone = ?
         ORDER BY id DESC`
      )
      .all(req.user!.id, req.user!.phone);

    res.json({ orders, repairs });
  });

  // ---------------------------------------------------------------------------
  // ADMIN: CATALOG & INVENTORY
  // ---------------------------------------------------------------------------
  router.get('/admin/catalog', requireStaff, (_req: AuthedRequest, res: Response) => {
    const categories = db.prepare(`SELECT * FROM categories ORDER BY name_ar ASC`).all();
    const brands = db.prepare(`SELECT * FROM brands ORDER BY name ASC`).all();
    const products = db
      .prepare(
        `SELECT p.*, c.name_ar AS category_name, b.name AS brand_name,
                (SELECT COUNT(*) FROM phone_imeis pi WHERE pi.product_id = p.id AND pi.status = 'IN_STOCK') AS available_imeis
         FROM products p
         JOIN categories c ON c.id = p.category_id
         JOIN brands b ON b.id = p.brand_id
         ORDER BY p.id DESC`
      )
      .all();
    const movements = db
      .prepare(
        `SELECT m.*, p.name AS product_name, u.full_name AS actor_name
         FROM inventory_movements m
         JOIN products p ON p.id = m.product_id
         LEFT JOIN users u ON u.id = m.created_by
         ORDER BY m.id DESC LIMIT 60`
      )
      .all();
    res.json({ categories, brands, products, movements });
  });

  router.post('/admin/categories', requirePermission('manage_catalog'), (req: AuthedRequest, res: Response) => {
    const nameAr = cleanStr(req.body?.name_ar, 100);
    const slug = cleanStr(req.body?.slug, 100) || `cat-${Date.now()}`;
    const description = cleanStr(req.body?.description, 300);

    if (nameAr.length < 2) {
      res.status(400).json({ error: 'اسم التصنيف مطلوب.' });
      return;
    }

    try {
      const info = db
        .prepare(`INSERT INTO categories (name_ar, slug, description) VALUES (?, ?, ?)`)
        .run(nameAr, slug, description);
      writeAuditLog({
        userId: req.user!.id,
        userEmail: req.user!.email,
        action: 'CATEGORY_CREATED',
        entityType: 'category',
        entityId: Number(info.lastInsertRowid),
        details: { nameAr },
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ id: Number(info.lastInsertRowid), name_ar: nameAr, slug, description });
    } catch {
      res.status(409).json({ error: 'التصنيف أو المعرف موجود مسبقاً.' });
    }
  });

  router.delete('/admin/categories/:id', requirePermission('manage_catalog'), (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    try {
      db.prepare(`DELETE FROM categories WHERE id = ?`).run(id);
      res.json({ ok: true });
    } catch {
      res.status(409).json({ error: 'لا يمكن حذف تصنيف مرتبط بمنتجات حالية.' });
    }
  });

  router.post('/admin/brands', requirePermission('manage_catalog'), (req: AuthedRequest, res: Response) => {
    const name = cleanStr(req.body?.name, 100);
    const country = cleanStr(req.body?.country, 80);
    if (name.length < 2) {
      res.status(400).json({ error: 'اسم الشركة المصنعة مطلوب.' });
      return;
    }
    try {
      const info = db.prepare(`INSERT INTO brands (name, country) VALUES (?, ?)`).run(name, country);
      writeAuditLog({
        userId: req.user!.id,
        userEmail: req.user!.email,
        action: 'BRAND_CREATED',
        entityType: 'brand',
        entityId: Number(info.lastInsertRowid),
        details: { name },
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ id: Number(info.lastInsertRowid), name, country });
    } catch {
      res.status(409).json({ error: 'اسم الشركة مسجل مسبقاً.' });
    }
  });

  router.delete('/admin/brands/:id', requirePermission('manage_catalog'), (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    try {
      db.prepare(`DELETE FROM brands WHERE id = ?`).run(id);
      res.json({ ok: true });
    } catch {
      res.status(409).json({ error: 'لا يمكن حذف شركة مرتبطة بمنتجات حالية.' });
    }
  });

  router.post(
    '/admin/products',
    requirePermission('manage_catalog'),
    upload.single('image'),
    (req: AuthedRequest, res: Response) => {
      const categoryId = Number(req.body?.category_id);
      const brandId = Number(req.body?.brand_id);
      const name = cleanStr(req.body?.name, 160);
      const sku = cleanStr(req.body?.sku, 60) || genRef('SKU');
      const productType = cleanStr(req.body?.product_type, 20);
      const price = cleanNum(req.body?.price, -1);
      const costPrice = cleanNum(req.body?.cost_price, 0);
      const stockQty = Math.max(0, Math.floor(cleanNum(req.body?.stock_qty, 0)));
      const warrantyMonths = Math.max(0, Math.floor(cleanNum(req.body?.warranty_months, 0)));
      const description = cleanStr(req.body?.description, 2000);
      const specsRaw = cleanStr(req.body?.specs_json, 2000) || '{}';

      if (!categoryId || !brandId || name.length < 2 || !['PHONE', 'ACCESSORY'].includes(productType) || price < 0) {
        res.status(400).json({ error: 'يرجى إكمال الحقول الأساسية للمنتج والتسعير.' });
        return;
      }

      let imageUrl = cleanStr(req.body?.image_url, 300);
      if (req.file) {
        const saved = saveValidatedUpload(req.file.buffer, 'products');
        if (!saved) {
          res.status(400).json({ error: 'صيغة صورة المنتج غير مدعومة.' });
          return;
        }
        imageUrl = saved;
      }
      if (!isValidHttpOrUploadUrl(imageUrl)) {
        res.status(400).json({ error: 'رابط الصورة غير صالح.' });
        return;
      }

      try {
        const created = withTransaction(() => {
          const info = db
            .prepare(
              `INSERT INTO products (category_id, brand_id, name, sku, product_type, price, cost_price,
                                     stock_qty, warranty_months, specs_json, description, image_url)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              categoryId,
              brandId,
              name,
              sku,
              productType,
              price,
              costPrice,
              stockQty,
              warrantyMonths,
              specsRaw,
              description,
              imageUrl
            );

          const productId = Number(info.lastInsertRowid);
          if (stockQty > 0) {
            db.prepare(
              `INSERT INTO inventory_movements (product_id, movement_type, quantity, reference_type, reference_id, note, created_by)
               VALUES (?, 'IN', ?, 'PRODUCT_INIT', ?, 'رصيد افتتاحي عند إضافة المنتج', ?)`
            ).run(productId, stockQty, productId, req.user!.id);
          }

          writeAuditLog({
            userId: req.user!.id,
            userEmail: req.user!.email,
            action: 'PRODUCT_CREATED',
            entityType: 'product',
            entityId: productId,
            details: { name, sku, price, stockQty },
            ipAddress: getClientIp(req),
          });
          return productId;
        });

        res.status(201).json({ id: created, sku });
      } catch (err) {
        console.error('create product error:', err);
        res.status(409).json({ error: 'رمز SKU مستخدم مسبقاً أو التصنيف/الشركة غير موجود.' });
      }
    }
  );

  router.put(
    '/admin/products/:id',
    requirePermission('manage_catalog'),
    upload.single('image'),
    (req: AuthedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id) as
        | { image_url: string }
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'المنتج غير موجود.' });
        return;
      }

      const categoryId = Number(req.body?.category_id);
      const brandId = Number(req.body?.brand_id);
      const name = cleanStr(req.body?.name, 160);
      const productType = cleanStr(req.body?.product_type, 20);
      const price = cleanNum(req.body?.price, -1);
      const costPrice = cleanNum(req.body?.cost_price, 0);
      const warrantyMonths = Math.max(0, Math.floor(cleanNum(req.body?.warranty_months, 0)));
      const description = cleanStr(req.body?.description, 2000);
      const specsRaw = cleanStr(req.body?.specs_json, 2000) || '{}';
      const isActive = req.body?.is_active === '0' || req.body?.is_active === false ? 0 : 1;

      if (!categoryId || !brandId || name.length < 2 || !['PHONE', 'ACCESSORY'].includes(productType) || price < 0) {
        res.status(400).json({ error: 'بيانات التحديث غير مكتملة.' });
        return;
      }

      let imageUrl = cleanStr(req.body?.image_url, 300) || existing.image_url;
      if (req.file) {
        const saved = saveValidatedUpload(req.file.buffer, 'products');
        if (!saved) {
          res.status(400).json({ error: 'صيغة الصورة غير صالحة.' });
          return;
        }
        imageUrl = saved;
      }

      db.prepare(
        `UPDATE products
         SET category_id = ?, brand_id = ?, name = ?, product_type = ?, price = ?, cost_price = ?,
             warranty_months = ?, specs_json = ?, description = ?, image_url = ?, is_active = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        categoryId,
        brandId,
        name,
        productType,
        price,
        costPrice,
        warrantyMonths,
        specsRaw,
        description,
        imageUrl,
        isActive,
        id
      );

      writeAuditLog({
        userId: req.user!.id,
        userEmail: req.user!.email,
        action: 'PRODUCT_UPDATED',
        entityType: 'product',
        entityId: id,
        details: { name, price, isActive },
        ipAddress: getClientIp(req),
      });

      res.json({ ok: true });
    }
  );

  router.delete('/admin/products/:id', requirePermission('manage_catalog'), (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    try {
      db.prepare(`DELETE FROM products WHERE id = ?`).run(id);
      writeAuditLog({
        userId: req.user!.id,
        userEmail: req.user!.email,
        action: 'PRODUCT_DELETED',
        entityType: 'product',
        entityId: id,
        ipAddress: getClientIp(req),
      });
      res.json({ ok: true });
    } catch {
      res.status(409).json({ error: 'لا يمكن حذف منتج مرتبط بفواتير أو طلبات أو أرقام IMEI؛ يمكنك تعطيله بدلاً من الحذف.' });
    }
  });

  router.post('/admin/inventory/adjust', requirePermission('manage_catalog'), (req: AuthedRequest, res: Response) => {
    const productId = Number(req.body?.product_id);
    const delta = Math.trunc(cleanNum(req.body?.delta, 0));
    const note = cleanStr(req.body?.note, 300);

    if (!productId || delta === 0 || note.length < 2) {
      res.status(400).json({ error: 'يرجى تحديد المنتج والكمية والسبب.' });
      return;
    }

    try {
      withTransaction(() => {
        const prod = db.prepare(`SELECT stock_qty FROM products WHERE id = ?`).get(productId) as
          | { stock_qty: number }
          | undefined;
        if (!prod) throw new Error('NOT_FOUND');
        if (prod.stock_qty + delta < 0) throw new Error('NEGATIVE_STOCK');

        db.prepare(`UPDATE products SET stock_qty = stock_qty + ?, updated_at = datetime('now') WHERE id = ?`).run(
          delta,
          productId
        );
        db.prepare(
          `INSERT INTO inventory_movements (product_id, movement_type, quantity, reference_type, note, created_by)
           VALUES (?, ?, ?, 'MANUAL', ?, ?)`
        ).run(productId, delta > 0 ? 'IN' : 'ADJUSTMENT', Math.abs(delta), note, req.user!.id);

        writeAuditLog({
          userId: req.user!.id,
          userEmail: req.user!.email,
          action: 'INVENTORY_ADJUSTED',
          entityType: 'product',
          entityId: productId,
          details: { delta, note },
          ipAddress: getClientIp(req),
        });
      });
      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'NEGATIVE_STOCK') {
        res.status(400).json({ error: 'لا يمكن أن يصبح المخزون أقل من صفر.' });
      } else {
        res.status(404).json({ error: 'المنتج غير موجود.' });
      }
    }
  });

  // ---------------------------------------------------------------------------
  // ADMIN: IMEI REGISTRY (STRICT NO DUPLICATES)
  // ---------------------------------------------------------------------------
  router.get('/admin/imeis', requirePermission('manage_imei'), (req: AuthedRequest, res: Response) => {
    const productId = cleanNum(req.query.productId, 0);
    let sql = `
      SELECT pi.*, p.name AS product_name, p.sku, p.warranty_months
      FROM phone_imeis pi
      JOIN products p ON p.id = pi.product_id
    `;
    const params: number[] = [];
    if (productId > 0) {
      sql += ` WHERE pi.product_id = ?`;
      params.push(productId);
    }
    sql += ` ORDER BY pi.id DESC`;
    const imeis = db.prepare(sql).all(...params);
    res.json({ imeis });
  });

  router.post('/admin/imeis', requirePermission('manage_imei'), (req: AuthedRequest, res: Response) => {
    const productId = Number(req.body?.product_id);
    const imei1 = cleanStr(req.body?.imei_1, 20);
    const imei2 = cleanStr(req.body?.imei_2, 20);
    const color = cleanStr(req.body?.color, 50);
    const storage = cleanStr(req.body?.storage, 50);
    const incrementStock = req.body?.increment_stock !== false;

    if (!productId || !isValidImei(imei1)) {
      res.status(400).json({ error: 'يجب اختيار الجهاز وإدخال رقم IMEI صحيح من 15 رقماً.' });
      return;
    }
    if (imei2 && (!isValidImei(imei2) || imei2 === imei1)) {
      res.status(400).json({ error: 'رقم IMEI الثاني غير صالح أو مطابق للأول.' });
      return;
    }

    try {
      const result = withTransaction(() => {
        const prod = db.prepare(`SELECT id, product_type FROM products WHERE id = ?`).get(productId) as
          | { id: number; product_type: string }
          | undefined;
        if (!prod || prod.product_type !== 'PHONE') {
          throw new Error('NOT_PHONE');
        }

        const dup = db
          .prepare(`SELECT id FROM phone_imeis WHERE imei_1 = ? OR imei_2 = ? OR (? != '' AND (imei_1 = ? OR imei_2 = ?))`)
          .get(imei1, imei1, imei2, imei2, imei2);
        if (dup) {
          throw new Error('DUPLICATE_IMEI');
        }

        const info = db
          .prepare(
            `INSERT INTO phone_imeis (product_id, imei_1, imei_2, color, storage, status)
             VALUES (?, ?, ?, ?, ?, 'IN_STOCK')`
          )
          .run(productId, imei1, imei2 || null, color, storage);
        const imeiId = Number(info.lastInsertRowid);

        if (incrementStock) {
          db.prepare(`UPDATE products SET stock_qty = stock_qty + 1, updated_at = datetime('now') WHERE id = ?`).run(
            productId
          );
          db.prepare(
            `INSERT INTO inventory_movements (product_id, imei_id, movement_type, quantity, reference_type, reference_id, note, created_by)
             VALUES (?, ?, 'IN', 1, 'IMEI_REGISTER', ?, ?, ?)`
          ).run(productId, imeiId, imeiId, `تسجيل IMEI جديد (${imei1})`, req.user!.id);
        }

        writeAuditLog({
          userId: req.user!.id,
          userEmail: req.user!.email,
          action: 'IMEI_REGISTERED',
          entityType: 'phone_imei',
          entityId: imeiId,
          details: { productId, imei1, imei2: imei2 || null },
          ipAddress: getClientIp(req),
        });

        return imeiId;
      });

      res.status(201).json({ id: result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'NOT_PHONE') {
        res.status(400).json({ error: 'تسجيل IMEI متاح لمنتجات الجوالات فقط.' });
      } else if (msg === 'DUPLICATE_IMEI') {
        res.status(409).json({ error: 'رقم IMEI مسجل مسبقاً في النظام — يمنع تكرار IMEI.' });
      } else {
        res.status(500).json({ error: 'تعذر تسجيل رقم IMEI.' });
      }
    }
  });

  router.delete('/admin/imeis/:id', requirePermission('manage_imei'), (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    try {
      withTransaction(() => {
        const row = db.prepare(`SELECT id, product_id, status, imei_1 FROM phone_imeis WHERE id = ?`).get(id) as
          | { id: number; product_id: number; status: string; imei_1: string }
          | undefined;
        if (!row) throw new Error('NOT_FOUND');
        if (row.status !== 'IN_STOCK') throw new Error('LOCKED');

        db.prepare(`DELETE FROM phone_imeis WHERE id = ?`).run(id);
        db.prepare(
          `UPDATE products SET stock_qty = CASE WHEN stock_qty > 0 THEN stock_qty - 1 ELSE 0 END WHERE id = ?`
        ).run(row.product_id);
        writeAuditLog({
          userId: req.user!.id,
          userEmail: req.user!.email,
          action: 'IMEI_DELETED',
          entityType: 'phone_imei',
          entityId: id,
          details: { imei1: row.imei_1 },
          ipAddress: getClientIp(req),
        });
      });
      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'LOCKED') {
        res.status(409).json({ error: 'لا يمكن حذف رقم IMEI تم بيعه أو حجزه.' });
      } else {
        res.status(404).json({ error: 'السجل غير موجود.' });
      }
    }
  });

  // ---------------------------------------------------------------------------
  // ADMIN: ORDERS & TRANSFER VERIFICATION
  // ---------------------------------------------------------------------------
  router.get('/admin/orders', requirePermission('manage_orders'), (_req: AuthedRequest, res: Response) => {
    const orders = db.prepare(`SELECT * FROM orders ORDER BY id DESC`).all() as Array<{ id: number }>;
    const getItems = db.prepare(`SELECT * FROM order_items WHERE order_id = ?`);
    const enriched = orders.map((o) => ({ ...o, items: getItems.all(o.id) }));
    res.json({ orders: enriched });
  });

  router.patch('/admin/orders/:id/status', requirePermission('manage_orders'), (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    const status = cleanStr(req.body?.status, 30);
    const transferStatus = cleanStr(req.body?.transfer_status, 30);

    const allowedStatuses = ['NEW', 'CONFIRMED', 'PREPARING', 'SHIPPED', 'COMPLETED', 'CANCELLED'];
    const allowedTransfers = ['NONE', 'PENDING_REVIEW', 'APPROVED', 'REJECTED'];

    if (status && !allowedStatuses.includes(status)) {
      res.status(400).json({ error: 'حالة الطلب غير صالحة.' });
      return;
    }
    if (transferStatus && !allowedTransfers.includes(transferStatus)) {
      res.status(400).json({ error: 'حالة إيصال التحويل غير صالحة.' });
      return;
    }

    try {
      withTransaction(() => {
        const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(id) as
          | { id: number; order_number: string; status: string; transfer_status: string }
          | undefined;
        if (!order) throw new Error('NOT_FOUND');

        const nextStatus = status || order.status;
        const nextTransfer = transferStatus || order.transfer_status;

        // Restore stock if transitioning into CANCELLED from non-cancelled
        if (order.status !== 'CANCELLED' && nextStatus === 'CANCELLED') {
          const items = db.prepare(`SELECT product_id, quantity FROM order_items WHERE order_id = ?`).all(id) as Array<{
            product_id: number;
            quantity: number;
          }>;
          for (const item of items) {
            db.prepare(`UPDATE products SET stock_qty = stock_qty + ?, updated_at = datetime('now') WHERE id = ?`).run(
              item.quantity,
              item.product_id
            );
            db.prepare(
              `INSERT INTO inventory_movements (product_id, movement_type, quantity, reference_type, reference_id, note, created_by)
               VALUES (?, 'RETURN', ?, 'ORDER_CANCEL', ?, ?, ?)`
            ).run(item.product_id, item.quantity, id, `استرجاع مخزون لإلغاء الطلب ${order.order_number}`, req.user!.id);
          }
        }

        db.prepare(
          `UPDATE orders SET status = ?, transfer_status = ?, updated_at = datetime('now') WHERE id = ?`
        ).run(nextStatus, nextTransfer, id);

        writeAuditLog({
          userId: req.user!.id,
          userEmail: req.user!.email,
          action: 'ORDER_STATUS_UPDATED',
          entityType: 'order',
          entityId: id,
          details: { fromStatus: order.status, toStatus: nextStatus, transferStatus: nextTransfer },
          ipAddress: getClientIp(req),
        });
      });
      res.json({ ok: true });
    } catch {
      res.status(404).json({ error: 'الطلب غير موجود.' });
    }
  });

  // ---------------------------------------------------------------------------
  // ADMIN: POS SALES, INVOICES & DEBTS / INSTALLMENTS
  // ---------------------------------------------------------------------------
  router.get('/admin/sales', requireStaff, (req: AuthedRequest, res: Response) => {
    const canView =
      req.user!.role === 'OWNER' ||
      req.user!.permissions.includes('manage_sales') ||
      req.user!.permissions.includes('manage_debts');
    if (!canView) {
      res.status(403).json({ error: 'ليس لديك صلاحية عرض المبيعات.' });
      return;
    }

    const sales = db
      .prepare(
        `SELECT s.*, u.full_name AS cashier_name
         FROM sales s
         JOIN users u ON u.id = s.created_by
         ORDER BY s.id DESC`
      )
      .all() as Array<{ id: number }>;

    const getItems = db.prepare(
      `SELECT si.*, pi.imei_1
       FROM sale_items si
       LEFT JOIN phone_imeis pi ON pi.id = si.imei_id
       WHERE si.sale_id = ?`
    );
    const getPayments = db.prepare(
      `SELECT dp.*, u.full_name AS recorder_name
       FROM debt_payments dp
       JOIN users u ON u.id = dp.recorded_by
       WHERE dp.sale_id = ?
       ORDER BY dp.id DESC`
    );

    const enriched = sales.map((s) => ({
      ...s,
      items: getItems.all(s.id),
      payments: getPayments.all(s.id),
    }));
    res.json({ sales: enriched });
  });

  router.post('/admin/sales', requirePermission('manage_sales'), (req: AuthedRequest, res: Response) => {
    const customerName = cleanStr(req.body?.customer_name, 120);
    const customerPhone = cleanStr(req.body?.customer_phone, 30);
    const paymentType = cleanStr(req.body?.payment_type, 30);
    const discountAmount = Math.max(0, cleanNum(req.body?.discount_amount, 0));
    const paidInput = cleanNum(req.body?.paid_amount, -1);
    const orderId = req.body?.order_id ? Number(req.body.order_id) : null;
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

    if (
      customerName.length < 2 ||
      customerPhone.length < 6 ||
      !['CASH', 'TRANSFER', 'INSTALLMENT_DEBT'].includes(paymentType) ||
      rawItems.length === 0
    ) {
      res.status(400).json({ error: 'يرجى إكمال بيانات العميل والأصناف وطريقة السداد.' });
      return;
    }

    try {
      const created = withTransaction(() => {
        let grossTotal = 0;
        let totalCost = 0;

        const preparedItems: Array<{
          product_id: number;
          imei_id: number | null;
          product_name: string;
          quantity: number;
          unit_price: number;
          cost_price: number;
          subtotal: number;
          warranty_months: number;
        }> = [];

        for (const item of rawItems) {
          const productId = Number(item?.product_id);
          const quantity = Math.trunc(Number(item?.quantity));
          const imeiId = item?.imei_id ? Number(item.imei_id) : null;

          if (!productId || quantity <= 0) throw new Error('INVALID_ITEM');

          const prod = db
            .prepare(`SELECT id, name, product_type, price, cost_price, stock_qty, warranty_months FROM products WHERE id = ?`)
            .get(productId) as
            | {
                id: number;
                name: string;
                product_type: string;
                price: number;
                cost_price: number;
                stock_qty: number;
                warranty_months: number;
              }
            | undefined;

          if (!prod) throw new Error('PRODUCT_NOT_FOUND');
          if (prod.stock_qty < quantity) throw new Error(`INSUFFICIENT_STOCK:${prod.name}`);

          if (imeiId) {
            if (quantity !== 1) throw new Error('IMEI_SINGLE_UNIT');
            const imeiRow = db
              .prepare(`SELECT id, product_id, status FROM phone_imeis WHERE id = ?`)
              .get(imeiId) as { id: number; product_id: number; status: string } | undefined;
            if (!imeiRow || imeiRow.product_id !== prod.id || imeiRow.status !== 'IN_STOCK') {
              throw new Error('IMEI_UNAVAILABLE');
            }
          }

          const subtotal = Number((prod.price * quantity).toFixed(2));
          grossTotal = Number((grossTotal + subtotal).toFixed(2));
          totalCost = Number((totalCost + prod.cost_price * quantity).toFixed(2));

          preparedItems.push({
            product_id: prod.id,
            imei_id: imeiId,
            product_name: prod.name,
            quantity,
            unit_price: prod.price,
            cost_price: prod.cost_price,
            subtotal,
            warranty_months: prod.warranty_months,
          });
        }

        const totalAmount = Math.max(0, Number((grossTotal - discountAmount).toFixed(2)));
        const paidAmount =
          paymentType === 'INSTALLMENT_DEBT'
            ? Math.min(totalAmount, Math.max(0, paidInput >= 0 ? paidInput : 0))
            : totalAmount;
        const remainingAmount = Number((totalAmount - paidAmount).toFixed(2));
        const status = remainingAmount === 0 ? 'PAID' : paidAmount > 0 ? 'PARTIAL' : 'UNPAID';
        const profitAmount = Number((totalAmount - totalCost).toFixed(2));
        const invoiceNumber = genRef('INV');

        const saleInfo = db
          .prepare(
            `INSERT INTO sales (invoice_number, order_id, customer_name, customer_phone, payment_type,
                                total_amount, discount_amount, paid_amount, remaining_amount, profit_amount, status, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            invoiceNumber,
            orderId,
            customerName,
            customerPhone,
            paymentType,
            totalAmount,
            discountAmount,
            paidAmount,
            remainingAmount,
            profitAmount,
            status,
            req.user!.id
          );

        const saleId = Number(saleInfo.lastInsertRowid);

        for (const item of preparedItems) {
          db.prepare(
            `INSERT INTO sale_items (sale_id, product_id, imei_id, product_name, quantity, unit_price, cost_price, subtotal, warranty_months)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            saleId,
            item.product_id,
            item.imei_id,
            item.product_name,
            item.quantity,
            item.unit_price,
            item.cost_price,
            item.subtotal,
            item.warranty_months
          );

          db.prepare(`UPDATE products SET stock_qty = stock_qty - ?, updated_at = datetime('now') WHERE id = ?`).run(
            item.quantity,
            item.product_id
          );

          if (item.imei_id) {
            db.prepare(`UPDATE phone_imeis SET status = 'SOLD', sale_id = ? WHERE id = ?`).run(saleId, item.imei_id);
          }

          db.prepare(
            `INSERT INTO inventory_movements (product_id, imei_id, movement_type, quantity, reference_type, reference_id, note, created_by)
             VALUES (?, ?, 'OUT', ?, 'SALE', ?, ?, ?)`
          ).run(item.product_id, item.imei_id, item.quantity, saleId, `فاتورة بيع ${invoiceNumber}`, req.user!.id);
        }

        if (paidAmount > 0) {
          db.prepare(
            `INSERT INTO debt_payments (sale_id, amount, payment_method, note, recorded_by)
             VALUES (?, ?, ?, 'دفعة مقدمة عند إنشاء الفاتورة', ?)`
          ).run(saleId, paidAmount, paymentType === 'TRANSFER' ? 'TRANSFER' : 'CASH', req.user!.id);
        }

        writeAuditLog({
          userId: req.user!.id,
          userEmail: req.user!.email,
          action: 'SALE_CREATED',
          entityType: 'sale',
          entityId: saleId,
          details: { invoiceNumber, totalAmount, paidAmount, remainingAmount },
          ipAddress: getClientIp(req),
        });

        return { id: saleId, invoice_number: invoiceNumber, total_amount: totalAmount, remaining_amount: remainingAmount };
      });

      res.status(201).json(created);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('INSUFFICIENT_STOCK:')) {
        res.status(409).json({ error: `المخزون غير كافٍ للمنتج: ${msg.split(':')[1]}` });
      } else if (msg === 'IMEI_UNAVAILABLE') {
        res.status(409).json({ error: 'رقم IMEI المختار غير متاح أو مباع مسبقاً.' });
      } else if (msg === 'IMEI_SINGLE_UNIT') {
        res.status(400).json({ error: 'القطعة المرتبطة برقم IMEI يجب أن تكون بكمية 1.' });
      } else {
        res.status(400).json({ error: 'تعذر إصدار الفاتورة، تحقق من البيانات.' });
      }
    }
  });

  router.post(
    '/admin/sales/:id/payments',
    requirePermission('manage_debts'),
    upload.single('receipt'),
    (req: AuthedRequest, res: Response) => {
      const saleId = Number(req.params.id);
      const amount = cleanNum(req.body?.amount, 0);
      const paymentMethod = cleanStr(req.body?.payment_method, 20) || 'CASH';
      const note = cleanStr(req.body?.note, 300);

      if (amount <= 0 || !['CASH', 'TRANSFER'].includes(paymentMethod)) {
        res.status(400).json({ error: 'يرجى إدخال مبلغ صحيح وطريقة دفع صالحة.' });
        return;
      }

      let receiptPath = '';
      if (req.file) {
        const saved = saveValidatedUpload(req.file.buffer, 'receipts');
        if (!saved) {
          res.status(400).json({ error: 'صيغة ملف الإيصال غير صالحة.' });
          return;
        }
        receiptPath = saved;
      }

      try {
        const updated = withTransaction(() => {
          const sale = db
            .prepare(`SELECT id, invoice_number, total_amount, paid_amount, remaining_amount FROM sales WHERE id = ?`)
            .get(saleId) as
            | {
                id: number;
                invoice_number: string;
                total_amount: number;
                paid_amount: number;
                remaining_amount: number;
              }
            | undefined;

          if (!sale) throw new Error('NOT_FOUND');
          if (sale.remaining_amount <= 0) throw new Error('ALREADY_PAID');
          if (amount > sale.remaining_amount) throw new Error('EXCEEDS_REMAINING');

          const newPaid = Number((sale.paid_amount + amount).toFixed(2));
          const newRemaining = Number((sale.total_amount - newPaid).toFixed(2));
          const newStatus = newRemaining === 0 ? 'PAID' : 'PARTIAL';

          db.prepare(
            `INSERT INTO debt_payments (sale_id, amount, payment_method, receipt_path, note, recorded_by)
             VALUES (?, ?, ?, ?, ?, ?)`
          ).run(saleId, amount, paymentMethod, receiptPath, note, req.user!.id);

          db.prepare(`UPDATE sales SET paid_amount = ?, remaining_amount = ?, status = ? WHERE id = ?`).run(
            newPaid,
            newRemaining,
            newStatus,
            saleId
          );

          writeAuditLog({
            userId: req.user!.id,
            userEmail: req.user!.email,
            action: 'DEBT_PAYMENT_RECORDED',
            entityType: 'sale',
            entityId: saleId,
            details: { invoice: sale.invoice_number, amount, newRemaining },
            ipAddress: getClientIp(req),
          });

          return { paid_amount: newPaid, remaining_amount: newRemaining, status: newStatus };
        });

        res.json(updated);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'ALREADY_PAID') res.status(400).json({ error: 'هذه الفاتورة مسددة بالكامل بالفعل.' });
        else if (msg === 'EXCEEDS_REMAINING') res.status(400).json({ error: 'المبلغ المدفوع يتجاوز المتبقي على الفاتورة.' });
        else res.status(404).json({ error: 'الفاتورة غير موجودة.' });
      }
    }
  );

  // ---------------------------------------------------------------------------
  // ADMIN: REPAIR SYSTEM
  // ---------------------------------------------------------------------------
  router.get('/admin/repairs', requirePermission('manage_repairs'), (_req: AuthedRequest, res: Response) => {
    const tickets = db
      .prepare(
        `SELECT rt.*, u.full_name AS technician_name
         FROM repair_tickets rt
         LEFT JOIN users u ON u.id = rt.technician_id
         ORDER BY rt.id DESC`
      )
      .all() as Array<{ id: number }>;

    const getParts = db.prepare(`SELECT * FROM repair_parts WHERE ticket_id = ?`);
    const technicians = db
      .prepare(`SELECT id, full_name, role FROM users WHERE role IN ('OWNER', 'MANAGER', 'EMPLOYEE') AND is_active = 1`)
      .all();

    res.json({
      repairs: tickets.map((t) => ({ ...t, parts: getParts.all(t.id) })),
      technicians,
    });
  });

  router.post('/admin/repairs', requirePermission('manage_repairs'), (req: AuthedRequest, res: Response) => {
    const customerName = cleanStr(req.body?.customer_name, 120);
    const customerPhone = cleanStr(req.body?.customer_phone, 30);
    const deviceBrand = cleanStr(req.body?.device_brand, 80);
    const deviceModel = cleanStr(req.body?.device_model, 100);
    const deviceImei = cleanStr(req.body?.device_imei, 20);
    const problemDescription = cleanStr(req.body?.problem_description, 1000);
    const intakeCondition = cleanStr(req.body?.intake_condition, 500);
    const technicianId = req.body?.technician_id ? Number(req.body.technician_id) : null;
    const laborCost = Math.max(0, cleanNum(req.body?.labor_cost, 0));

    if (customerName.length < 2 || customerPhone.length < 6 || !deviceBrand || !deviceModel || !problemDescription) {
      res.status(400).json({ error: 'يرجى إكمال بيانات العميل والجهاز والعطل.' });
      return;
    }
    if (deviceImei && !isValidImei(deviceImei)) {
      res.status(400).json({ error: 'رقم IMEI يجب أن يكون 15 رقماً.' });
      return;
    }

    const ticketNumber = genRef('REP');
    const info = db
      .prepare(
        `INSERT INTO repair_tickets (ticket_number, customer_name, customer_phone, device_brand, device_model,
                                     device_imei, problem_description, intake_condition, technician_id,
                                     status, labor_cost, total_cost)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'RECEIVED', ?, ?)`
      )
      .run(
        ticketNumber,
        customerName,
        customerPhone,
        deviceBrand,
        deviceModel,
        deviceImei,
        problemDescription,
        intakeCondition,
        technicianId,
        laborCost,
        laborCost
      );

    writeAuditLog({
      userId: req.user!.id,
      userEmail: req.user!.email,
      action: 'REPAIR_INTAKE',
      entityType: 'repair_ticket',
      entityId: Number(info.lastInsertRowid),
      details: { ticketNumber, deviceBrand, deviceModel },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ id: Number(info.lastInsertRowid), ticket_number: ticketNumber });
  });

  router.patch('/admin/repairs/:id', requirePermission('manage_repairs'), (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    const ticket = db.prepare(`SELECT * FROM repair_tickets WHERE id = ?`).get(id) as
      | {
          id: number;
          status: string;
          technician_id: number | null;
          parts_cost: number;
          labor_cost: number;
          paid_amount: number;
          intake_condition: string;
          notes: string;
          delivered_at: string | null;
        }
      | undefined;

    if (!ticket) {
      res.status(404).json({ error: 'تذكرة الصيانة غير موجودة.' });
      return;
    }

    const allowed = ['RECEIVED', 'DIAGNOSING', 'WAITING_PARTS', 'IN_REPAIR', 'READY', 'DELIVERED', 'CANCELLED'];
    const status = cleanStr(req.body?.status, 30) || ticket.status;
    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'حالة الصيانة غير صالحة.' });
      return;
    }

    const technicianId =
      req.body?.technician_id !== undefined
        ? req.body.technician_id
          ? Number(req.body.technician_id)
          : null
        : ticket.technician_id;
    const laborCost =
      req.body?.labor_cost !== undefined ? Math.max(0, cleanNum(req.body.labor_cost, 0)) : ticket.labor_cost;
    const paidAmount =
      req.body?.paid_amount !== undefined ? Math.max(0, cleanNum(req.body.paid_amount, 0)) : ticket.paid_amount;
    const intakeCondition =
      req.body?.intake_condition !== undefined ? cleanStr(req.body.intake_condition, 500) : ticket.intake_condition;
    const notes = req.body?.notes !== undefined ? cleanStr(req.body.notes, 1000) : ticket.notes;

    const totalCost = Number((ticket.parts_cost + laborCost).toFixed(2));
    const deliveredAt = status === 'DELIVERED' ? ticket.delivered_at || new Date().toISOString() : ticket.delivered_at;

    db.prepare(
      `UPDATE repair_tickets
       SET status = ?, technician_id = ?, labor_cost = ?, total_cost = ?, paid_amount = ?,
           intake_condition = ?, notes = ?, delivered_at = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(status, technicianId, laborCost, totalCost, paidAmount, intakeCondition, notes, deliveredAt, id);

    writeAuditLog({
      userId: req.user!.id,
      userEmail: req.user!.email,
      action: 'REPAIR_UPDATED',
      entityType: 'repair_ticket',
      entityId: id,
      details: { status, totalCost, paidAmount },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, total_cost: totalCost });
  });

  router.post('/admin/repairs/:id/parts', requirePermission('manage_repairs'), (req: AuthedRequest, res: Response) => {
    const ticketId = Number(req.params.id);
    const productId = req.body?.product_id ? Number(req.body.product_id) : null;
    let partName = cleanStr(req.body?.part_name, 140);
    const quantity = Math.max(1, Math.trunc(cleanNum(req.body?.quantity, 1)));
    let unitCost = Math.max(0, cleanNum(req.body?.unit_cost, 0));

    try {
      const updated = withTransaction(() => {
        const ticket = db
          .prepare(`SELECT id, ticket_number, labor_cost FROM repair_tickets WHERE id = ?`)
          .get(ticketId) as { id: number; ticket_number: string; labor_cost: number } | undefined;
        if (!ticket) throw new Error('NOT_FOUND');

        if (productId) {
          const prod = db
            .prepare(`SELECT id, name, price, stock_qty FROM products WHERE id = ?`)
            .get(productId) as { id: number; name: string; price: number; stock_qty: number } | undefined;
          if (!prod) throw new Error('PRODUCT_NOT_FOUND');
          if (prod.stock_qty < quantity) throw new Error('INSUFFICIENT_STOCK');
          if (!partName) partName = prod.name;
          if (unitCost === 0) unitCost = prod.price;

          db.prepare(`UPDATE products SET stock_qty = stock_qty - ?, updated_at = datetime('now') WHERE id = ?`).run(
            quantity,
            productId
          );
          db.prepare(
            `INSERT INTO inventory_movements (product_id, movement_type, quantity, reference_type, reference_id, note, created_by)
             VALUES (?, 'OUT', ?, 'REPAIR_PART', ?, ?, ?)`
          ).run(productId, quantity, ticketId, `صرف قطعة غيار للصيانة ${ticket.ticket_number}`, req.user!.id);
        }

        if (!partName) throw new Error('MISSING_PART_NAME');
        const subtotal = Number((unitCost * quantity).toFixed(2));
        db.prepare(
          `INSERT INTO repair_parts (ticket_id, part_name, product_id, quantity, unit_cost, subtotal)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(ticketId, partName, productId, quantity, unitCost, subtotal);

        const partsSumRow = db
          .prepare(`SELECT COALESCE(SUM(subtotal), 0) AS total_parts FROM repair_parts WHERE ticket_id = ?`)
          .get(ticketId) as { total_parts: number };
        const partsCost = Number(partsSumRow.total_parts.toFixed(2));
        const totalCost = Number((partsCost + ticket.labor_cost).toFixed(2));

        db.prepare(
          `UPDATE repair_tickets SET parts_cost = ?, total_cost = ?, updated_at = datetime('now') WHERE id = ?`
        ).run(partsCost, totalCost, ticketId);

        writeAuditLog({
          userId: req.user!.id,
          userEmail: req.user!.email,
          action: 'REPAIR_PART_ADDED',
          entityType: 'repair_ticket',
          entityId: ticketId,
          details: { partName, quantity, subtotal },
          ipAddress: getClientIp(req),
        });

        return { parts_cost: partsCost, total_cost: totalCost };
      });
      res.status(201).json(updated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'INSUFFICIENT_STOCK') res.status(409).json({ error: 'المخزون غير كافٍ لقطعة الغيار المختارة.' });
      else if (msg === 'MISSING_PART_NAME') res.status(400).json({ error: 'يرجى كتابة اسم قطعة الغيار.' });
      else res.status(404).json({ error: 'تذكرة الصيانة أو المنتج غير موجود.' });
    }
  });

  // ---------------------------------------------------------------------------
  // ADMIN: REPORTS, STAFF RBAC, SETTINGS, AUDIT LOGS
  // ---------------------------------------------------------------------------
  router.get('/admin/reports', requirePermission('view_reports'), (_req: AuthedRequest, res: Response) => {
    const salesAgg = db
      .prepare(
        `SELECT COUNT(*) AS invoice_count,
                COALESCE(SUM(total_amount), 0) AS total_sales,
                COALESCE(SUM(paid_amount), 0) AS total_collected,
                COALESCE(SUM(remaining_amount), 0) AS total_debts,
                COALESCE(SUM(profit_amount), 0) AS total_profit
         FROM sales`
      )
      .get();

    const repairAgg = db
      .prepare(
        `SELECT COUNT(*) AS ticket_count,
                SUM(CASE WHEN status NOT IN ('DELIVERED', 'CANCELLED') THEN 1 ELSE 0 END) AS active_repairs,
                COALESCE(SUM(total_cost), 0) AS repair_revenue,
                COALESCE(SUM(paid_amount), 0) AS repair_collected
         FROM repair_tickets`
      )
      .get();

    const orderAgg = db
      .prepare(
        `SELECT COUNT(*) AS order_count,
                SUM(CASE WHEN status IN ('NEW', 'CONFIRMED', 'PREPARING') THEN 1 ELSE 0 END) AS pending_orders,
                SUM(CASE WHEN transfer_status = 'PENDING_REVIEW' THEN 1 ELSE 0 END) AS pending_transfers
         FROM orders`
      )
      .get();

    const stockAgg = db
      .prepare(
        `SELECT COUNT(*) AS product_count,
                COALESCE(SUM(stock_qty), 0) AS total_units,
                SUM(CASE WHEN stock_qty <= 2 THEN 1 ELSE 0 END) AS low_stock_count
         FROM products WHERE is_active = 1`
      )
      .get();

    const lowStockProducts = db
      .prepare(`SELECT id, name, sku, stock_qty FROM products WHERE is_active = 1 AND stock_qty <= 2 ORDER BY stock_qty ASC LIMIT 10`)
      .all();

    res.json({ salesAgg, repairAgg, orderAgg, stockAgg, lowStockProducts });
  });

  router.get('/admin/users', requirePermission('manage_users'), (_req: AuthedRequest, res: Response) => {
    const users = db
      .prepare(
        `SELECT id, full_name, email, phone, role, permissions_json, is_active, created_at
         FROM users ORDER BY id ASC`
      )
      .all();
    res.json({ users, allPermissions: ALL_PERMISSIONS });
  });

  router.post('/admin/users', requirePermission('manage_users'), (req: AuthedRequest, res: Response) => {
    const fullName = cleanStr(req.body?.full_name, 120);
    const email = cleanStr(req.body?.email, 160).toLowerCase();
    const phone = cleanStr(req.body?.phone, 30);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = cleanStr(req.body?.role, 20) as UserRole;
    const rawPerms = Array.isArray(req.body?.permissions) ? req.body.permissions : [];

    if (!['MANAGER', 'EMPLOYEE'].includes(role)) {
      res.status(400).json({ error: 'يمكن إنشاء حسابات MANAGER أو EMPLOYEE فقط من هذه اللوحة.' });
      return;
    }
    if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.length < 6 || password.length < 8) {
      res.status(400).json({ error: 'يرجى التحقق من البيانات وكلمة المرور (8 أحرف على الأقل).' });
      return;
    }

    const filteredPerms = rawPerms.filter(
      (p: unknown): p is Permission =>
        typeof p === 'string' && (ALL_PERMISSIONS as readonly string[]).includes(p) && p !== 'manage_users'
    );

    try {
      const info = db
        .prepare(
          `INSERT INTO users (full_name, email, phone, password_hash, role, permissions_json)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(fullName, email, phone, hashPassword(password), role, JSON.stringify(filteredPerms));

      writeAuditLog({
        userId: req.user!.id,
        userEmail: req.user!.email,
        action: 'STAFF_CREATED',
        entityType: 'user',
        entityId: Number(info.lastInsertRowid),
        details: { email, role, permissions: filteredPerms },
        ipAddress: getClientIp(req),
      });

      res.status(201).json({ id: Number(info.lastInsertRowid) });
    } catch {
      res.status(409).json({ error: 'البريد الإلكتروني مسجل مسبقاً.' });
    }
  });

  router.patch('/admin/users/:id', requirePermission('manage_users'), (req: AuthedRequest, res: Response) => {
    const targetId = Number(req.params.id);
    if (targetId === req.user!.id) {
      res.status(400).json({ error: 'لا يمكن تعديل صلاحيات أو تعطيل حساب المالك النشط حالياً.' });
      return;
    }

    const target = db.prepare(`SELECT id, role FROM users WHERE id = ?`).get(targetId) as
      | { id: number; role: UserRole }
      | undefined;
    if (!target) {
      res.status(404).json({ error: 'المستخدم غير موجود.' });
      return;
    }
    if (target.role === 'OWNER') {
      res.status(403).json({ error: 'لا يمكن تعديل حساب مالك آخر.' });
      return;
    }

    const role = cleanStr(req.body?.role, 20) as UserRole;
    const isActive = req.body?.is_active === false || req.body?.is_active === 0 ? 0 : 1;
    const rawPerms = Array.isArray(req.body?.permissions) ? req.body.permissions : [];
    const filteredPerms = rawPerms.filter(
      (p: unknown): p is Permission =>
        typeof p === 'string' && (ALL_PERMISSIONS as readonly string[]).includes(p) && p !== 'manage_users'
    );

    const nextRole = ['MANAGER', 'EMPLOYEE', 'CUSTOMER'].includes(role) ? role : target.role;
    db.prepare(
      `UPDATE users SET role = ?, permissions_json = ?, is_active = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(nextRole, nextRole === 'CUSTOMER' ? '[]' : JSON.stringify(filteredPerms), isActive, targetId);

    if (!isActive) {
      db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(targetId);
    }

    writeAuditLog({
      userId: req.user!.id,
      userEmail: req.user!.email,
      action: 'USER_PERMISSIONS_UPDATED',
      entityType: 'user',
      entityId: targetId,
      details: { nextRole, isActive, permissions: filteredPerms },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  });

  router.put('/admin/settings', requirePermission('manage_settings'), (req: AuthedRequest, res: Response) => {
    const storeName = cleanStr(req.body?.store_name, 140) || 'متجر البدر للجوالات والإكسسوارات';
    const phone = cleanStr(req.body?.phone, 40);
    const whatsapp = cleanStr(req.body?.whatsapp, 40);
    const address = cleanStr(req.body?.address, 250);
    const instagramUrl = cleanStr(req.body?.instagram_url, 250);
    const facebookUrl = cleanStr(req.body?.facebook_url, 250);
    const tiktokUrl = cleanStr(req.body?.tiktok_url, 250);
    const xUrl = cleanStr(req.body?.x_url, 250);
    const bankAccountInfo = cleanStr(req.body?.bank_account_info, 600);

    for (const u of [instagramUrl, facebookUrl, tiktokUrl, xUrl]) {
      if (u && !isValidHttpOrUploadUrl(u)) {
        res.status(400).json({ error: 'روابط التواصل الاجتماعي يجب أن تبدأ بـ https:// أو http://' });
        return;
      }
    }

    db.prepare(
      `UPDATE store_settings
       SET store_name = ?, phone = ?, whatsapp = ?, address = ?,
           instagram_url = ?, facebook_url = ?, tiktok_url = ?, x_url = ?,
           bank_account_info = ?, updated_at = datetime('now')
       WHERE id = 1`
    ).run(storeName, phone, whatsapp, address, instagramUrl, facebookUrl, tiktokUrl, xUrl, bankAccountInfo);

    writeAuditLog({
      userId: req.user!.id,
      userEmail: req.user!.email,
      action: 'SETTINGS_UPDATED',
      entityType: 'store_settings',
      entityId: 1,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  });

  router.get('/admin/audit-logs', requirePermission('view_audit'), (_req: AuthedRequest, res: Response) => {
    const logs = db.prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT 150`).all();
    res.json({ logs });
  });

  return router;
}
