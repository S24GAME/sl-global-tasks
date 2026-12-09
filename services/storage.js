const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
let sharp = null;
try {
  sharp = require('sharp');
} catch (e) {
  console.warn('⚠️ sharp not available — thumbnails disabled:', e.message);
}
const { initializeFirebase } = require('../firebase');
const config = require('../config');
const File = require('../models/File');

const LOCAL_UPLOAD_DIR = path.join(__dirname, '..', 'uploads');

// Ensure local upload dir exists
if (!fs.existsSync(LOCAL_UPLOAD_DIR)) {
  fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });
}

async function uploadFile(file, userId, options = {}) {
  const { category = 'general', relatedId = null, generateThumbnail = true } = options;
  const ext = path.extname(file.originalname) || getExtFromMime(file.mimetype);
  const filename = `${uuidv4()}${ext}`;
  const isImage = file.mimetype.startsWith('image/');
  const isVideo = file.mimetype.startsWith('video/');
  const type = isImage ? 'image' : isVideo ? 'video' : 'document';

  let url = '';
  let storagePath = '';
  let thumbnailUrl = '';

  const { bucket } = initializeFirebase();
  const hasFirebase = process.env.FIREBASE_STORAGE_BUCKET && process.env.FIREBASE_PROJECT_ID;

  if (hasFirebase) {
    storagePath = `uploads/${userId}/${filename}`;
    const blob = bucket.file(storagePath);
    await blob.save(file.buffer, {
      metadata: {
        contentType: file.mimetype,
        metadata: { userId, category, originalName: file.originalname }
      }
    });
    // Make public or use signed URL
    try {
      await blob.makePublic();
      url = `https://storage.googleapis.com/${process.env.FIREBASE_STORAGE_BUCKET}/${storagePath}`;
    } catch (e) {
      const [signed] = await blob.getSignedUrl({
        action: 'read',
        expires: Date.now() + 7 * 24 * 60 * 60 * 1000
      });
      url = signed;
    }

    if (isImage && generateThumbnail && sharp) {
      try {
        const thumbBuffer = await sharp(file.buffer)
          .resize(300, 300, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 80 })
          .toBuffer();
        const thumbPath = `uploads/${userId}/thumbs/${filename.replace(ext, '.jpg')}`;
        const thumbBlob = bucket.file(thumbPath);
        await thumbBlob.save(thumbBuffer, { metadata: { contentType: 'image/jpeg' } });
        try {
          await thumbBlob.makePublic();
          thumbnailUrl = `https://storage.googleapis.com/${process.env.FIREBASE_STORAGE_BUCKET}/${thumbPath}`;
        } catch (e) {
          const [signed] = await thumbBlob.getSignedUrl({
            action: 'read',
            expires: Date.now() + 7 * 24 * 60 * 60 * 1000
          });
          thumbnailUrl = signed;
        }
      } catch (e) {
        console.warn('Thumbnail generation failed:', e.message);
      }
    }
  } else {
    // Local storage fallback
    const userDir = path.join(LOCAL_UPLOAD_DIR, userId);
    if (!fs.existsSync(userDir)) fs.mkdirSync(userDir, { recursive: true });
    const localPath = path.join(userDir, filename);
    fs.writeFileSync(localPath, file.buffer);
    storagePath = localPath;
    url = `/uploads/${userId}/${filename}`;

    if (isImage && generateThumbnail && sharp) {
      try {
        const thumbDir = path.join(userDir, 'thumbs');
        if (!fs.existsSync(thumbDir)) fs.mkdirSync(thumbDir, { recursive: true });
        const thumbName = filename.replace(ext, '.jpg');
        const thumbPath = path.join(thumbDir, thumbName);
        await sharp(file.buffer)
          .resize(300, 300, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 80 })
          .toFile(thumbPath);
        thumbnailUrl = `/uploads/${userId}/thumbs/${thumbName}`;
      } catch (e) {
        console.warn('Thumbnail generation failed:', e.message);
      }
    }
  }

  const fileRecord = await File.create({
    userId,
    originalName: file.originalname,
    filename,
    path: storagePath,
    url,
    thumbnailUrl,
    mimeType: file.mimetype,
    size: file.size,
    type,
    category,
    relatedId
  });

  return fileRecord;
}

function getExtFromMime(mime) {
  const map = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'video/mp4': '.mp4',
    'video/webm': '.webm',
    'video/quicktime': '.mov'
  };
  return map[mime] || '';
}

async function getSecureDownloadUrl(fileId, userId, isAdmin = false) {
  const file = await File.findById(fileId);
  if (!file) throw new Error('File not found');
  if (!isAdmin && file.userId !== userId) throw new Error('Access denied');

  await File.incrementDownloads(fileId);
  return {
    url: file.url,
    originalName: file.originalName,
    mimeType: file.mimeType
  };
}

module.exports = {
  uploadFile,
  getSecureDownloadUrl,
  LOCAL_UPLOAD_DIR
};
