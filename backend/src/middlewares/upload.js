const os = require('os');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('../config/cloudinary');
const env = require('../config/environment');
const ApiResponse = require('../utils/apiResponse');

const hasCloudinaryConfig = Boolean(
  env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret
);

// Prefer Cloudinary: it is the only storage that survives between Lambda
// invocations. When it is not configured, fall back to memory storage in
// production (no filesystem writes, so no EROFS on the read-only Lambda
// filesystem) and to os.tmpdir() locally (Lambda's writable /tmp).
const createStorage = () => {
  if (hasCloudinaryConfig) {
    return new CloudinaryStorage({
      cloudinary,
      params: {
        folder: 'sg-referidos',
        resource_type: 'auto',
        public_id: (req, file) => `${Date.now()}-${file.originalname.replace(/\.[^.]+$/, '')}`,
      },
    });
  }

  if (env.nodeEnv === 'production') {
    return multer.memoryStorage();
  }

  const tmpDir = path.join(os.tmpdir(), 'sg-referidos-uploads');
  fs.mkdirSync(tmpDir, { recursive: true });
  return multer.diskStorage({
    destination: (req, file, cb) => cb(null, tmpDir),
    filename: (req, file, cb) =>
      cb(null, `${Date.now()}-${file.originalname.replace(/[^\w.-]+/g, '_')}`),
  });
};

const storage = createStorage();

const fileFilter = (req, file, cb) => {
  const allowedImages = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  const allowedDocs = ['application/pdf'];
  const allowed = [...allowedImages, ...allowedDocs];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Allowed: JPEG, PNG, GIF, WebP, PDF'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: env.upload.maxSize },
});

const handleMulterError = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return ApiResponse.error(res, 'File too large. Max 10MB', 400);
    }
    return ApiResponse.error(res, err.message, 400);
  }
  if (err) return ApiResponse.error(res, err.message, 400);
  next();
};

module.exports = { upload, handleMulterError };
