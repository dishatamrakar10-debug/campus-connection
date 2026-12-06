function showToast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2500);
}
let currentUser = JSON.parse(localStorage.getItem('cc_user') || 'null');
let activeChatPeer = null;
let allMaterials = [];
let activeMatCategory = 'All';

// --- AUTH & PASSWORD GENERATOR ---
document.getElementById('gen-pass-btn').addEventListener('click', () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#';
  let pass = 'Lnct@';
  for (let i = 0; i < 6; i++) pass += chars[Math.floor(Math.random() * chars.length)];
  const input = document.getElementById('login-pass');
  input.type = 'text';
  input.value = pass;
});

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    name: document.getElementById('login-name').value,
    year: document.getElementById('login-year').value,
    branch: document.getElementById('login-branch').value,
    password: document.getElementById('login-pass').value
  };
  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  currentUser = await res.json();
  localStorage.setItem('cc_user', JSON.stringify(currentUser));
  initApp();
});

document.getElementById('logout-btn').addEventListener('click', () => {
  localStorage.removeItem('cc_user');
  currentUser = null;
  document.getElementById('app-screen').classList.add('hidden');
  document.getElementById('auth-screen').classList.remove('hidden');
});

// --- NAVIGATION ---
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const tab = btn.dataset.tab;
    document.querySelectorAll('.tab-section').forEach(s => s.classList.add('hidden'));
    document.getElementById(`tab-${tab}`).classList.remove('hidden');

    if (tab === 'community') loadStudents();
    if (tab === 'events') loadEvents();
    if (tab === 'materials') loadMaterials();
    if (tab === 'profile') loadProfile();
  });
});

// --- COMMUNITY & CHAT ---
async function loadStudents() {
  const year = document.getElementById('year-filter').value;
  const res = await fetch(`/api/students?year=${encodeURIComponent(year)}&excludeId=${currentUser.id}`);
  const students = await res.json();
  const grid = document.getElementById('students-grid');
  grid.innerHTML = students.map(s => `
    <div class="card">
      <div class="card-top">
        <div class="avatar">${s.name.split(' ').map(n => n[0]).join('').slice(0,2)}</div>
        <div>
          <strong>${s.name}</strong>
          <div class="muted small">${s.year} • ${s.branch} • ${s.college}</div>
        </div>
      </div>
      <div>${s.skills.split(',').map(sk => `<span class="tag">${sk.trim()}</span>`).join('')}</div>
      <button class="btn-outline" onclick='openChat(${JSON.stringify(s)})'>Message</button>
    </div>
  `).join('');
}

document.getElementById('year-filter').addEventListener('change', loadStudents);

window.openChat = async function(peer) {
  activeChatPeer = peer;
  document.getElementById('chat-peer-name').textContent = peer.name;
  document.getElementById('chat-peer-meta').textContent = `${peer.year} • ${peer.branch} • LNCT`;
  document.getElementById('chat-drawer').classList.remove('hidden');
  await loadMessages();
};

document.getElementById('close-chat').addEventListener('click', () => {
  document.getElementById('chat-drawer').classList.add('hidden');
});

async function loadMessages() {
  const res = await fetch(`/api/messages/${currentUser.id}/${activeChatPeer.id}`);
  const msgs = await res.json();
  const box = document.getElementById('chat-messages');
  box.innerHTML = msgs.length
    ? msgs.map(m => `<div class="msg ${m.sender_id === currentUser.id ? 'sent' : 'received'}">${m.text}</div>`).join('')
    : `<p class="muted small" style="text-align:center;margin-top:20px;">Say hi to ${activeChatPeer.name}!</p>`;
  box.scrollTop = box.scrollHeight;
}

document.getElementById('chat-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('chat-input');
  if (!input.value.trim()) return;
  await fetch('/api/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sender_id: currentUser.id, receiver_id: activeChatPeer.id, text: input.value })
  });
  input.value = '';
  loadMessages();
  setTimeout(async () => {
    const replies = [
      "Hey! Sure, let me know what help you need.",
      "Haan bilkul, notes aur PYQs Study Material tab mein bhi daal diye hain!",
      "Sure! Campus mein milte hain ya yahin pooch lo."
    ];
    const reply = replies[Math.floor(Math.random() * replies.length)];
    await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sender_id: activeChatPeer.id, receiver_id: currentUser.id, text: reply })
    });
    loadMessages();
  }, 1000);
});

// --- EVENTS ---
async function loadEvents() {
  const res = await fetch(`/api/events/${currentUser.id}`);
  const events = await res.json();
  document.getElementById('events-grid').innerHTML = events.map(ev => `
    <div class="card">
      <span class="date-badge">${ev.date} • ${ev.category}</span>
      <h3>${ev.title}</h3>
      <div class="muted small">📍 ${ev.venue}</div>
      <p class="muted">${ev.description}</p>
      <button class="${ev.registered ? 'btn-success' : 'btn-primary'}" onclick="toggleEvent(${ev.id})">
        ${ev.registered ? 'Registered ✓' : 'Register Now'}
      </button>
    </div>
  `).join('');
}

window.toggleEvent = async function(eventId) {
  await fetch('/api/events/toggle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: currentUser.id, event_id: eventId })
  });
  loadEvents();
  showToast('Event registration updated ✓');
};

// --- STUDY MATERIALS ---
async function loadMaterials() {
  const res = await fetch('/api/materials');
  allMaterials = await res.json();
  renderMaterials();
}

function renderMaterials() {
  const q = document.getElementById('material-search').value.toLowerCase();
  const filtered = allMaterials.filter(m => {
    const matchCat = activeMatCategory === 'All' || m.category === activeMatCategory;
    const matchSearch = m.title.toLowerCase().includes(q) || m.subject.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });
  document.getElementById('materials-list').innerHTML = filtered.map(m => `
    <div class="mat-item">
      <div>
        <strong>${m.title}</strong>
        <div class="muted small">${m.subject} • ${m.semester} • Shared by ${m.shared_by}</div>
      </div>
      <div style="display:flex;align-items:center;gap:10px;">
        <span class="tag">${m.category}</span>
        <a href="${m.link}" target="_blank" class="btn-outline" style="text-decoration:none;">Open</a>
      </div>
    </div>
  `).join('');
}

document.getElementById('material-search').addEventListener('input', renderMaterials);
document.querySelectorAll('.pill').forEach(p => {
  p.addEventListener('click', () => {
    document.querySelectorAll('.pill').forEach(x => x.classList.remove('active'));
    p.classList.add('active');
    activeMatCategory = p.dataset.cat;
    renderMaterials();
  });
});

document.getElementById('open-material-modal').addEventListener('click', () => {
  document.getElementById('material-modal').classList.remove('hidden');
});
document.getElementById('close-material-modal').addEventListener('click', () => {
  document.getElementById('material-modal').classList.add('hidden');
});

document.getElementById('material-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  await fetch('/api/materials', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: document.getElementById('mat-title').value,
      subject: document.getElementById('mat-subject').value,
      semester: document.getElementById('mat-sem').value,
      category: document.getElementById('mat-cat').value,
      link: document.getElementById('mat-link').value,
      shared_by: currentUser.name
    })
  });
  e.target.reset();
  document.getElementById('material-modal').classList.add('hidden');
  loadMaterials();
});

// --- PROFILE ---
async function loadProfile() {
  const res = await fetch(`/api/profile/${currentUser.id}`);
  const data = await res.json();
  document.getElementById('profile-avatar').textContent = data.name[0].toUpperCase();
  document.getElementById('profile-name').textContent = data.name;
  document.getElementById('profile-meta').textContent = `${data.year} • ${data.branch}`;
  document.getElementById('stat-events').textContent = data.registeredCount;
  document.getElementById('stat-materials').textContent = data.sharedCount;
}

function initApp() {
  if (!currentUser) return;
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-screen').classList.remove('hidden');
  loadStudents();
}

initApp();