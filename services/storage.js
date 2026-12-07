const { bucket } = require('../firebase');
const crypto = require('crypto');
const fs = require('fs');

async function uploadBuffer(buffer, filename, mime) {
  if (!bucket) {
    const name = Date.now() + '-' + filename;
    fs.writeFileSync('uploads/' + name, buffer);
    return { name, url: '/uploads/' + name, path: 'uploads/' + name };
  }
  const name = Date.now() + '-' + crypto.randomBytes(6).toString('hex') + '-' + filename;
  const file = bucket.file('uploads/' + name);
  await file.save(buffer, { metadata: { contentType: mime } });
  const [url] = await file.getSignedUrl({ action: 'read', expires: Date.now() + 1000*60*60*24*365 });
  return { name, url, path: 'uploads/' + name };
}
module.exports = { uploadBuffer };
