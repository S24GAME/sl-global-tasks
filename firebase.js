const admin = require("firebase-admin");

let serviceAccount = null;
try {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  }
} catch (e) {
  console.log("FIREBASE parse error:", e.message);
}

if (!admin.apps.length) {
  if (serviceAccount) {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
  } else {
    console.log("WARNING: FIREBASE_SERVICE_ACCOUNT missing, running without Firebase");
    admin.initializeApp();
  }
}

let db = null;
let bucket = null;
try { db = admin.firestore(); } catch (e) { console.log("Firestore error:", e.message); }
try { bucket = admin.storage().bucket(); } catch (e) { console.log("Bucket disabled, using local upload"); }

module.exports = { admin, db, bucket };
