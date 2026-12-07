const admin = require('firebase-admin');
const path = require('path');

let db = null;
let bucket = null;
let initialized = false;

function initializeFirebase() {
  if (initialized) return { db, bucket };

  try {
    const privateKey = process.env.FIREBASE_PRIVATE_KEY
      ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
      : null;

    if (!process.env.FIREBASE_PROJECT_ID || !process.env.FIREBASE_CLIENT_EMAIL || !privateKey) {
      console.warn('⚠️ Firebase credentials not fully configured. Running in limited mode.');
      // Create a mock for development without Firebase
      db = createMockDb();
      bucket = createMockBucket();
      initialized = true;
      return { db, bucket };
    }

    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: privateKey
      }),
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET
    });

    db = admin.firestore();
    bucket = admin.storage().bucket();
    initialized = true;
    console.log('✅ Firebase initialized successfully');
  } catch (error) {
    console.error('❌ Firebase initialization error:', error.message);
    db = createMockDb();
    bucket = createMockBucket();
    initialized = true;
  }

  return { db, bucket };
}

function createMockDb() {
  const store = new Map();
  return {
    collection: (name) => ({
      doc: (id) => ({
        get: async () => {
          const key = `${name}/${id}`;
          const data = store.get(key);
          return {
            exists: !!data,
            id,
            data: () => data || null,
            ref: { id, path: key }
          };
        },
        set: async (data, options = {}) => {
          const key = `${name}/${id}`;
          if (options.merge && store.has(key)) {
            store.set(key, { ...store.get(key), ...data });
          } else {
            store.set(key, data);
          }
          return true;
        },
        update: async (data) => {
          const key = `${name}/${id}`;
          const existing = store.get(key) || {};
          store.set(key, { ...existing, ...data });
          return true;
        },
        delete: async () => {
          store.delete(`${name}/${id}`);
          return true;
        }
      }),
      add: async (data) => {
        const id = `mock_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
        store.set(`${name}/${id}`, { ...data, id });
        return { id };
      },
      where: () => ({
        where: () => ({
          orderBy: () => ({
            limit: () => ({
              get: async () => ({ docs: [], empty: true, size: 0 })
            }),
            get: async () => ({ docs: [], empty: true, size: 0 })
          }),
          limit: () => ({
            get: async () => ({ docs: [], empty: true, size: 0 })
          }),
          get: async () => ({ docs: [], empty: true, size: 0 })
        }),
        orderBy: () => ({
          limit: () => ({
            get: async () => ({ docs: [], empty: true, size: 0 })
          }),
          get: async () => ({ docs: [], empty: true, size: 0 })
        }),
        limit: () => ({
          get: async () => ({ docs: [], empty: true, size: 0 })
        }),
        get: async () => ({ docs: [], empty: true, size: 0 })
      }),
      orderBy: () => ({
        limit: () => ({
          get: async () => ({ docs: [], empty: true, size: 0 })
        }),
        get: async () => ({ docs: [], empty: true, size: 0 })
      }),
      limit: () => ({
        get: async () => ({ docs: [], empty: true, size: 0 })
      }),
      get: async () => {
        const docs = [];
        for (const [key, value] of store.entries()) {
          if (key.startsWith(`${name}/`)) {
            const id = key.split('/')[1];
            docs.push({
              id,
              data: () => value,
              exists: true,
              ref: { id, path: key }
            });
          }
        }
        return { docs, empty: docs.length === 0, size: docs.length };
      }
    })
  };
}

function createMockBucket() {
  return {
    file: (path) => ({
      save: async () => true,
      download: async () => [Buffer.from('')],
      delete: async () => true,
      getSignedUrl: async () => ['https://example.com/mock-file'],
      exists: async () => [false]
    }),
    upload: async () => [{ name: 'mock' }]
  };
}

module.exports = { initializeFirebase, admin };
