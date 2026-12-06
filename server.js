const express = require('express');
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, 'campus.db');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

let db;

function saveDB() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function runQuery(sql, params = []) {
  db.run(sql, params);
  saveDB();
}

async function startServer() {
  const SQL = await initSqlJs();
  db = fs.existsSync(DB_PATH)
    ? new SQL.Database(fs.readFileSync(DB_PATH))
    : new SQL.Database();

  // Create Tables
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      year TEXT NOT NULL,
      branch TEXT NOT NULL,
      college TEXT DEFAULT 'LNCT',
      password TEXT NOT NULL,
      skills TEXT DEFAULT 'Web Dev, C++'
    );
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL,
      receiver_id INTEGER NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      date TEXT NOT NULL,
      venue TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      event_id INTEGER NOT NULL,
      UNIQUE(user_id, event_id)
    );
    CREATE TABLE IF NOT EXISTS materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subject TEXT NOT NULL,
      semester TEXT NOT NULL,
      category TEXT NOT NULL,
      link TEXT NOT NULL,
      shared_by TEXT NOT NULL
    );
  `);

  // Seed initial LNCT data if database is empty
  if (queryAll('SELECT id FROM users').length === 0) {
    const sampleUsers = [
      ['Aarav Sharma', '4th Year', 'CSE', 'LNCT', 'pass123', 'DSA, Placement Prep, React'],
      ['Ananya Verma', '3rd Year', 'CSE', 'LNCT', 'pass123', 'UI/UX, JavaScript, Hackathons'],
      ['Rohit Patel', '4th Year', 'ECE', 'LNCT', 'pass123', 'Embedded, GATE Prep, C++'],
      ['Sneha Tiwari', '2nd Year', 'IT', 'LNCT', 'pass123', 'HTML/CSS, Python, Design'],
      ['Kabir Joshi', '3rd Year', 'CSE', 'LNCT', 'pass123', 'Node.js, Backend, Cloud'],
      ['Priya Nair', '1st Year', 'CSE', 'LNCT', 'pass123', 'C++, Web Basics']
    ];
    sampleUsers.forEach(u =>
      db.run('INSERT INTO users (name, year, branch, college, password, skills) VALUES (?, ?, ?, ?, ?, ?)', u)
    );
  }

  if (queryAll('SELECT id FROM events').length === 0) {
    const sampleEvents = [
      ['LNCT CodeSprint Hackathon', '18 Dec 2026', 'LNCT Main Auditorium', 'Hackathon', '24-hour inter-college coding challenge for all B.Tech students.'],
      ['Full-Stack Web Workshop', '22 Dec 2026', 'CSE Seminar Hall', 'Workshop', 'Hands-on session on Node.js, APIs, and project deployment by 4th-year seniors.'],
      ['Placement & DSA Talk', '28 Dec 2026', 'Block-B Hall 204', 'Career', 'Seniors placed in top product companies share interview strategies.'],
      ['Srishti Cultural Evening', '05 Jan 2027', 'LNCT Central Ground', 'Cultural', 'Annual music, dance, and club showcase night at campus.']
    ];
    sampleEvents.forEach(e =>
      db.run('INSERT INTO events (title, date, venue, category, description) VALUES (?, ?, ?, ?, ?)', e)
    );
  }

  if (queryAll('SELECT id FROM materials').length === 0) {
    const sampleMaterials = [
      ['DSA Mid-Sem Question Paper (2025)', 'Data Structures', '3rd Sem', 'Mid-Sem', 'https://drive.google.com', 'Aarav Sharma'],
      ['DBMS Complete RGPV End-Sem Paper', 'DBMS', '4th Sem', 'End-Sem', 'https://drive.google.com', 'Ananya Verma'],
      ['Engineering Maths-2 Unit 1-5 Notes', 'Mathematics-2', '2nd Sem', 'Notes', 'https://drive.google.com', 'Sneha Tiwari'],
      ['Operating Systems Mid-Sem Paper', 'OS', '4th Sem', 'Mid-Sem', 'https://drive.google.com', 'Kabir Joshi'],
      ['Engineering Physics Important PYQs', 'Physics', '1st Sem', 'End-Sem', 'https://drive.google.com', 'Rohit Patel']
    ];
    sampleMaterials.forEach(m =>
      db.run('INSERT INTO materials (title, subject, semester, category, link, shared_by) VALUES (?, ?, ?, ?, ?, ?)', m)
    );
  }

  saveDB();

  // --- API ROUTES ---

  // 1. Login / Register
  app.post('/api/login', (req, res) => {
    const { name, year, branch, password } = req.body;
    if (!name || !password) return res.status(400).json({ error: 'Name and password required' });

    const existing = queryAll('SELECT * FROM users WHERE LOWER(name) = LOWER(?)', [name.trim()]);
    if (existing.length > 0) {
      return res.json(existing[0]);
    }

    runQuery(
      'INSERT INTO users (name, year, branch, college, password, skills) VALUES (?, ?, ?, ?, ?, ?)',
      [name.trim(), year || '2nd Year', branch || 'CSE', 'LNCT', password, 'Student, LNCT']
    );
    const id = queryAll('SELECT last_insert_rowid() as id')[0].id;
    const newUser = queryAll('SELECT * FROM users WHERE id = ?', [id])[0];
    res.json(newUser);
  });

  // 2. Profile & Live Counts
  app.get('/api/profile/:userId', (req, res) => {
    const userId = Number(req.params.userId);
    const user = queryAll('SELECT * FROM users WHERE id = ?', [userId])[0];
    if (!user) return res.status(404).json({ error: 'User not found' });

    const regCount = queryAll('SELECT COUNT(*) as c FROM registrations WHERE user_id = ?', [userId])[0].c;
    const matCount = queryAll('SELECT COUNT(*) as c FROM materials WHERE LOWER(shared_by) = LOWER(?)', [user.name])[0].c;
    res.json({ ...user, registeredCount: regCount, sharedCount: matCount });
  });

  // 3. Junior-Senior Community
  app.get('/api/students', (req, res) => {
    const { year, excludeId } = req.query;
    let sql = 'SELECT id, name, year, branch, college, skills FROM users WHERE id != ?';
    const params = [Number(excludeId) || 0];
    if (year && year !== 'All') {
      sql += ' AND year = ?';
      params.push(year);
    }
    res.json(queryAll(sql, params));
  });

  // 4. Messages (Chat)
  app.get('/api/messages/:userId/:otherId', (req, res) => {
    const u1 = Number(req.params.userId);
    const u2 = Number(req.params.otherId);
    const msgs = queryAll(
      `SELECT * FROM messages 
       WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?) 
       ORDER BY id ASC`,
      [u1, u2, u2, u1]
    );
    res.json(msgs);
  });

  app.post('/api/messages', (req, res) => {
    const { sender_id, receiver_id, text } = req.body;
    if (!text || !text.trim()) return res.status(400).json({ error: 'Empty message' });
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    runQuery(
      'INSERT INTO messages (sender_id, receiver_id, text, created_at) VALUES (?, ?, ?, ?)',
      [sender_id, receiver_id, text.trim(), time]
    );
    res.json({ success: true });
  });

  // 5. Campus Events & Registration
  app.get('/api/events/:userId', (req, res) => {
    const userId = Number(req.params.userId);
    const events = queryAll('SELECT * FROM events ORDER BY id ASC');
    const regs = queryAll('SELECT event_id FROM registrations WHERE user_id = ?', [userId]).map(r => r.event_id);
    const result = events.map(e => ({ ...e, registered: regs.includes(e.id) }));
    res.json(result);
  });

  app.post('/api/events/toggle', (req, res) => {
    const { user_id, event_id } = req.body;
    const exists = queryAll('SELECT id FROM registrations WHERE user_id = ? AND event_id = ?', [user_id, event_id]);
    if (exists.length > 0) {
      runQuery('DELETE FROM registrations WHERE user_id = ? AND event_id = ?', [user_id, event_id]);
      res.json({ registered: false });
    } else {
      runQuery('INSERT INTO registrations (user_id, event_id) VALUES (?, ?)', [user_id, event_id]);
      res.json({ registered: true });
    }
  });

  // 6. Study Material & Papers
  app.get('/api/materials', (req, res) => {
    res.json(queryAll('SELECT * FROM materials ORDER BY id DESC'));
  });

  app.post('/api/materials', (req, res) => {
    const { title, subject, semester, category, link, shared_by } = req.body;
    if (!title || !subject) return res.status(400).json({ error: 'Missing fields' });
    runQuery(
      'INSERT INTO materials (title, subject, semester, category, link, shared_by) VALUES (?, ?, ?, ?, ?, ?)',
      [title.trim(), subject.trim(), semester || '2nd Sem', category || 'Notes', link || '#', shared_by || 'LNCT Student']
    );
    res.json({ success: true });
  });

  app.listen(PORT, () => {
    console.log(`Campus Connection running at http://localhost:${PORT}`);
  });
}

startServer();