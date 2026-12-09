const admin = require('firebase-admin');
let db = null, bucket = null, initialized = false;

function initializeFirebase() {
  if (initialized) return { db, bucket };
  try {
    const privateKey = process.env.FIREBASE_PRIVATE_KEY ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') : null;
    if (!process.env.FIREBASE_PROJECT_ID || !process.env.FIREBASE_CLIENT_EMAIL || !privateKey) {
      console.warn('⚠️ Firebase limited mode');
      db = createMockDb(); bucket = createMockBucket(); initialized = true; return { db, bucket };
    }
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey
      }),
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET
    });
    db = admin.firestore(); bucket = admin.storage().bucket(); initialized = true;
    console.log('✅ Firebase OK');
  } catch (e) {
    console.error('Firebase error:', e.message);
    db = createMockDb(); bucket = createMockBucket(); initialized = true;
  }
  return { db, bucket };
}

function createMockDb() {
  const store = new Map();
  function scan(name, limit = 100) {
    const docs = [];
    for (const [key, data] of store.entries()) {
      if (key.startsWith(name + '/')) {
        const id = key.slice(name.length + 1);
        docs.push({ id, data: () => data, exists: true });
      }
    }
    return { docs: docs.slice(0, limit), empty: !docs.length, size: Math.min(docs.length, limit) };
  }
  const chain = (name) => {
    const api = { where: () => api, orderBy: () => api, limit: (n) => ({ get: async () => scan(name, n || 100) }), get: async () => scan(name, 100) };
    return api;
  };
  return {
    collection: (name) => ({
      doc: (id) => ({
        get: async () => { const data = store.get(`${name}/${id}`); return { exists: !!data, id, data: () => data || null }; },
        set: async (data, opt = {}) => { const k = `${name}/${id}`; store.set(k, opt.merge && store.has(k) ? { ...store.get(k), ...data } : data); },
        update: async (data) => { const k = `${name}/${id}`; store.set(k, { ...(store.get(k) || {}), ...data }); },
        delete: async () => store.delete(`${name}/${id}`)
      }),
      add: async (data) => { const id = `mock_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`; store.set(`${name}/${id}`, { ...data, id }); return { id }; },
      where: () => chain(name), orderBy: () => chain(name),
      limit: (n) => ({ get: async () => scan(name, n || 100) }),
      get: async () => scan(name, 100)
    })
  };
}
function createMockBucket() {
  return { file: (path) => ({ save: async () => true, makePublic: async () => true, getSignedUrl: async () => [`https://mock.local/${path}`] }) };
}
module.exports = { initializeFirebase, admin };
