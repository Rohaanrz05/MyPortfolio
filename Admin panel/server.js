const express = require('express');
const session = require('express-session');
const multer = require('multer');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const db = require('./database');
const { buildPortfolio, describeCv } = require('./lib/portfolio');

const app = express();
const PROD = process.env.NODE_ENV === 'production';
const CANONICAL = 'https://rohaanzahid.space';
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://rohaanzahid.space,https://books.rohaanzahid.space,https://daedalus.rohaanzahid.space').split(',');
let SECRET = process.env.SESSION_SECRET;
if (!SECRET) { SECRET = crypto.randomBytes(32).toString('hex'); console.warn('[warn] SESSION_SECRET not set - sessions reset on every restart.'); }

if (PROD) app.set('trust proxy', 1);
app.disable('x-powered-by');

// Security headers (no extra dependency)
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' });
  if (PROD) res.set('Strict-Transport-Security', 'max-age=15552000');
  next();
});
// Legacy GitHub Pages host -> canonical domain
app.use((req, res, next) => (/rohaanrz05\.github\.io$/i.test(req.hostname) ? res.redirect(301, CANONICAL + req.originalUrl.replace(/^\/MyPortfolio/i, '')) : next()));
// Read-only CORS allowlist (admin writes stay same-origin)
app.use('/api', (req, res, next) => {
  const o = req.get('Origin');
  if (o && ALLOWED_ORIGINS.includes(o) && req.method === 'GET' && req.path === '/portfolio') {
    res.set({ 'Access-Control-Allow-Origin': o, Vary: 'Origin' });
  }
  next();
});
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(session({
  name: 'rz.sid', secret: SECRET, resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: PROD, maxAge: 8 * 60 * 60 * 1000 }
}));

// Uploads: 5 MB, allowlisted types only
const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });
const OK_TYPES = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif', 'application/pdf': '.pdf' };
const upload = multer({
  storage: multer.diskStorage({
    destination: (r, f, cb) => cb(null, uploadDir),
    filename: (r, f, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${OK_TYPES[f.mimetype]}`)
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (r, f, cb) => (OK_TYPES[f.mimetype] ? cb(null, true) : cb(new Error('Only PNG, JPG, WEBP, GIF or PDF files are allowed')))
});

app.use('/uploads', express.static(uploadDir, { setHeaders: r => r.set('Content-Disposition', 'inline') }));
app.use('/admin', express.static(path.join(__dirname, 'admin')));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/admin', (q, r) => r.redirect(301, '/admin/'));
app.get('/', (q, r) => r.sendFile(path.join(__dirname, 'public', 'index.html')));

const authRequired = (req, res, next) => (req.session && req.session.isAdmin ? next() : res.status(401).json({ error: 'Please sign in again.' }));
const bad = (res, msg) => res.status(400).json({ error: msg });
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const safeUrl = v => { v = str(v, 500); return v === '' || /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(v) ? v : null; };

// ---- Auth (bcrypt + session, throttled) ----
const attempts = new Map();
app.post('/api/login', (req, res) => {
  const key = req.ip, now = Date.now();
  const a = (attempts.get(key) || []).filter(t => now - t < 15 * 60 * 1000);
  if (a.length >= 8) return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
  const user = db.prepare('SELECT * FROM admin WHERE username = ?').get(str(req.body.username, 80));
  const ok = bcrypt.compareSync(str(req.body.password, 200) || '-', user ? user.password : '$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali');
  if (!user || !ok) { a.push(now); attempts.set(key, a); return res.status(401).json({ error: 'Invalid username or password.' }); }
  attempts.delete(key);
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: 'Session error' });
    req.session.isAdmin = true;
    res.json({ success: true });
  });
});
app.post('/api/logout', (req, res) => req.session.destroy(() => { res.clearCookie('rz.sid'); res.json({ success: true }); }));
app.get('/api/check-auth', (req, res) => res.json({ authenticated: !!(req.session && req.session.isAdmin) }));

// ---- Public data ----
app.get('/api/portfolio', (req, res) => res.json(buildPortfolio()));

// CV bytes for the in-page viewer. Drive files are fetched server-side (no browser CORS problem).
app.get('/api/cv/file', async (req, res) => {
  const cv = describeCv((db.prepare('SELECT cv_url FROM profile WHERE id = 1').get() || {}).cv_url);
  if (cv.source !== 'drive') return res.redirect(cv.file);
  try {
    const r = await fetch(cv.download, { redirect: 'follow', signal: AbortSignal.timeout(15000) });
    const buf = Buffer.from(await r.arrayBuffer());
    if (!r.ok || buf.length > 15 * 1024 * 1024 || buf.subarray(0, 5).toString() !== '%PDF-') throw new Error('not a public PDF');
    res.set({ 'Content-Type': 'application/pdf', 'Cache-Control': 'public, max-age=300' }).send(buf);
  } catch (e) { res.status(502).json({ error: 'Drive file is not publicly downloadable as a PDF.' }); }
});

// ---- Profile & CV (Block 01 / 03) ----
app.put('/api/profile', authRequired, (req, res) => {
  const cur = db.prepare('SELECT * FROM profile WHERE id = 1').get();
  const b = req.body, next = { ...cur };
  for (const [k, max] of [['name', 80], ['title', 120], ['bio', 1200], ['location', 200], ['email', 120], ['phone', 40], ['linkedin', 300]]) if (k in b) next[k] = str(b[k], max);
  for (const k of ['github', 'cv_url']) if (k in b) { const u = safeUrl(b[k]); if (u === null) return bad(res, `${k} must be an http(s) link.`); next[k] = u; }
  if (next.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(next.email)) return bad(res, 'Enter a valid email address.');
  db.prepare('UPDATE profile SET name=?, title=?, bio=?, location=?, email=?, phone=?, github=?, linkedin=?, cv_url=? WHERE id=1')
    .run(next.name, next.title, next.bio, next.location, next.email, next.phone, next.github, next.linkedin, next.cv_url);
  res.json({ success: true, profile: { ...next, cv: describeCv(next.cv_url) } });
});

// ---- Custom buttons CRUD (Block 02) ----
const BTN = 'SELECT id,label,url,icon,is_external,position,sort_order,is_active FROM nav_buttons ORDER BY sort_order, id';
function btnFields(b, res) {
  const label = str(b.label, 40), url = safeUrl(b.url), icon = str(b.icon, 8) || '🔗';
  if (!label) return bad(res, 'Label is required.');
  if (!url) return bad(res, 'URL must start with https://, http://, mailto:, / or #.');
  return { label, url, icon, is_external: /^https?:/i.test(url) ? 1 : 0, is_active: b.is_active === 0 || b.is_active === false ? 0 : 1 };
}
app.get('/api/buttons', authRequired, (q, r) => r.json(db.prepare(BTN).all()));
app.post('/api/buttons', authRequired, (req, res) => {
  const f = btnFields(req.body, res); if (!f) return;
  if (db.prepare('SELECT 1 FROM nav_buttons WHERE url = ?').get(f.url)) return res.status(409).json({ error: 'A button with that URL already exists.' });
  const next = (db.prepare('SELECT COALESCE(MAX(sort_order),0)+1 n FROM nav_buttons').get()).n;
  const r = db.prepare('INSERT INTO nav_buttons (label,url,icon,is_external,position,sort_order,is_active) VALUES (?,?,?,?,?,?,?)').run(f.label, f.url, f.icon, f.is_external, 'header', next, f.is_active);
  res.status(201).json(db.prepare('SELECT * FROM nav_buttons WHERE id = ?').get(r.lastInsertRowid));
});
app.put('/api/buttons/reorder', authRequired, (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids.map(Number).filter(Number.isInteger) : null;
  if (!ids) return bad(res, 'ids[] required.');
  db.transaction(() => ids.forEach((id, i) => db.prepare('UPDATE nav_buttons SET sort_order = ? WHERE id = ?').run(i + 1, id)))();
  res.json(db.prepare(BTN).all());
});
app.put('/api/buttons/:id', authRequired, (req, res) => {
  const cur = db.prepare('SELECT * FROM nav_buttons WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Button not found.' });
  const f = btnFields({ ...cur, ...req.body }, res); if (!f) return;
  db.prepare('UPDATE nav_buttons SET label=?, url=?, icon=?, is_external=?, is_active=? WHERE id=?').run(f.label, f.url, f.icon, f.is_external, f.is_active, cur.id);
  res.json(db.prepare('SELECT * FROM nav_buttons WHERE id = ?').get(cur.id));
});
app.delete('/api/buttons/:id', authRequired, (req, res) => {
  const r = db.prepare('DELETE FROM nav_buttons WHERE id = ?').run(req.params.id);
  r.changes ? res.json({ success: true }) : res.status(404).json({ error: 'Button not found.' });
});

// ---- Generic content tables (Blocks 04-08): whitelisted columns only ----
const TABLES = {
  skills: ['name', 'category', 'proficiency'],
  experiences: ['role', 'company', 'period', 'status', 'points', 'cert_url', 'rec_url', 'report_url'],
  education: ['institution', 'degree', 'period', 'disciplines'],
  projects: ['title', 'description', 'github_url', 'live_url', 'image_url', 'tags'],
  certificates: ['title', 'issuer', 'issue_date', 'pdf_url', 'badge_icon']
};
const FILE_FIELD = { projects: 'image_url', certificates: 'pdf_url' };
function clean(table, body, file) {
  const out = {};
  for (const c of TABLES[table]) if (c in body) out[c] = c === 'proficiency' ? Math.max(0, Math.min(100, parseInt(body[c], 10) || 0)) : str(body[c], c === 'points' || c === 'description' ? 4000 : 500);
  if (file) out[FILE_FIELD[table]] = `/uploads/${file.filename}`;
  return out;
}
for (const table of Object.keys(TABLES)) {
  const cols = TABLES[table];
  app.post(`/api/${table}`, authRequired, upload.single('file'), (req, res) => {
    const d = clean(table, req.body, req.file);
    if (!d[cols[0]]) return bad(res, `${cols[0]} is required.`);
    const keys = Object.keys(d);
    const r = db.prepare(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map(k => d[k]));
    res.status(201).json(db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(r.lastInsertRowid));
  });
  app.put(`/api/${table}/:id`, authRequired, upload.single('file'), (req, res) => {
    const d = clean(table, req.body, req.file), keys = Object.keys(d);
    if (!keys.length) return bad(res, 'Nothing to update.');
    const r = db.prepare(`UPDATE ${table} SET ${keys.map(k => k + '=?').join(',')} WHERE id = ?`).run(...keys.map(k => d[k]), req.params.id);
    r.changes ? res.json(db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id)) : res.status(404).json({ error: 'Not found.' });
  });
  app.delete(`/api/${table}/:id`, authRequired, (req, res) => {
    const r = db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(req.params.id);
    r.changes ? res.json({ success: true }) : res.status(404).json({ error: 'Not found.' });
  });
}

app.use('/api', (q, res) => res.status(404).json({ error: 'Unknown API route.' }));
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'File is larger than 5 MB.' : err.message });
  if (err && err.message && /allowed/.test(err.message)) return res.status(400).json({ error: err.message });
  console.error(err); res.status(500).json({ error: 'Server error.' });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) app.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
module.exports = app;
