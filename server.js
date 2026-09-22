import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import multer from 'multer';
import sharp from 'sharp';

const app = express();
const port = Number(process.env.PORT || 3000);
const root = process.cwd();
const publicDir = path.join(root, 'public');
const uploadDir = path.join(root, 'assets', 'uploads');
const originalDir = path.join(root, 'storage', 'originals');
const dataDir = path.join(root, 'data');
const metadataPath = path.join(dataDir, 'photos.json');
const portfolioPath = path.join(dataDir, 'portfolio.json');
const uploadKey = process.env.UPLOAD_KEY || '';
const maxFileSize = Number(process.env.MAX_FILE_SIZE_BYTES || 30 * 1024 * 1024);
const r2 = process.env.R2_ENDPOINT && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET
  ? { endpoint: process.env.R2_ENDPOINT.replace(/\/$/, ''), accessKey: process.env.R2_ACCESS_KEY_ID, secretKey: process.env.R2_SECRET_ACCESS_KEY, bucket: process.env.R2_BUCKET }
  : null;
const r2Values = ['R2_ENDPOINT', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'].map((name) => process.env[name] || '');
if (r2Values.some(Boolean) && !r2Values.every(Boolean)) throw new Error('R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET must be set together');

if (process.env.NODE_ENV === 'production' && !uploadKey) {
  throw new Error('UPLOAD_KEY must be set in production');
}
if (process.env.NODE_ENV === 'production' && !r2) {
  throw new Error('R2 storage must be configured in production');
}

const allowedMime = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/tiff']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxFileSize, files: 20 },
  fileFilter: (_req, file, callback) => callback(null, allowedMime.has(file.mimetype)),
});

app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
app.use(express.json({ limit: '50kb' }));
app.use(requestId);
app.use((req, res, next) => {
  if (req.path.startsWith('/storage') || req.path.startsWith('/data') || req.path === '/server.js' || req.path === '/.env') return problem(res, req, 404, 'Not found', '资源不存在。', 'NOT_FOUND');
  return next();
});
app.get(['/', '/index.html'], (_req, res) => res.sendFile(path.join(root, 'index.html')));
app.get('/styles.css', (_req, res) => res.sendFile(path.join(root, 'styles.css')));
app.get('/script.js', (_req, res) => res.sendFile(path.join(root, 'script.js')));
app.use('/assets', express.static(path.join(root, 'assets'), { index: false, etag: true }));
if (!r2) app.use('/uploads', express.static(uploadDir, { fallthrough: false, maxAge: '7d' }));

function requestId(req, res, next) {
  const id = crypto.randomUUID();
  res.setHeader('X-Request-Id', id);
  req.requestId = id;
  next();
}

function problem(res, req, status, title, detail, code) {
  return res.status(status).json({
    type: `https://portfolio.local/errors/${code}`,
    title,
    status,
    detail,
    instance: req.path,
    request_id: req.requestId,
    errors: [],
  });
}

async function ensureStorage() {
  await Promise.all([
    fs.mkdir(uploadDir, { recursive: true }),
    fs.mkdir(originalDir, { recursive: true }),
    fs.mkdir(dataDir, { recursive: true }),
  ]);
  try { await fs.access(metadataPath); } catch { await fs.writeFile(metadataPath, '[]', 'utf8'); }
}

async function readPhotos() {
  if (r2) {
    try { return JSON.parse((await r2Request('GET', 'photos.json')).toString('utf8')); } catch (error) { if (error.statusCode !== 404) throw error; return []; }
  }
  try { return JSON.parse(await fs.readFile(metadataPath, 'utf8')); } catch { return []; }
}

async function writePhotos(photos) {
  if (r2) { await r2Request('PUT', 'photos.json', Buffer.from(JSON.stringify(photos, null, 2)), 'application/json'); return; }
  const tempPath = `${metadataPath}.${process.pid}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(photos, null, 2), 'utf8');
  await fs.rename(tempPath, metadataPath);
}

async function readPortfolio() {
  try { return JSON.parse(await fs.readFile(portfolioPath, 'utf8')); } catch { return []; }
}

async function writePortfolio(projects) {
  const tempPath = `${portfolioPath}.${process.pid}.tmp`;
  await fs.writeFile(tempPath, `${JSON.stringify(projects, null, 2)}\n`, 'utf8');
  await fs.rename(tempPath, portfolioPath);
}

function sha256(value) { return crypto.createHash('sha256').update(value).digest('hex'); }
function hmac(key, value) { return crypto.createHmac('sha256', key).update(value).digest(); }
function encodedPath(key) { return `/${r2.bucket}/${key.split('/').map(encodeURIComponent).join('/')}`; }
async function r2Request(method, key, body = null, contentType = 'application/octet-stream') {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const shortDate = amzDate.slice(0, 8);
  const url = new URL(`${r2.endpoint}${encodedPath(key)}`);
  const payloadHash = sha256(body || '');
  const headers = { host: url.host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate };
  if (body) headers['content-type'] = contentType;
  const signedHeaders = Object.keys(headers).sort();
  const canonicalHeaders = signedHeaders.map((name) => `${name}:${headers[name].trim()}\n`).join('');
  const canonicalRequest = [method, url.pathname, '', canonicalHeaders, signedHeaders.join(';'), payloadHash].join('\n');
  const scope = `${shortDate}/auto/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonicalRequest)].join('\n');
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${r2.secretKey}`, shortDate), 'auto'), 's3'), 'aws4_request');
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${r2.accessKey}/${scope}, SignedHeaders=${signedHeaders.join(';')}, Signature=${crypto.createHmac('sha256', signingKey).update(stringToSign).digest('hex')}`;
  const response = await fetch(url, { method, headers, body: body || undefined });
  if (!response.ok) { const error = new Error(`R2 request failed: ${response.status}`); error.statusCode = response.status; throw error; }
  return Buffer.from(await response.arrayBuffer());
}

app.get('/uploads/:filename', async (req, res, next) => {
  if (!r2) return next();
  try {
    const data = await r2Request('GET', `uploads/${path.basename(req.params.filename)}`);
    res.type('image/webp').set('Cache-Control', 'public, max-age=604800, immutable').send(data);
  } catch (error) { if (error.statusCode === 404) return problem(res, req, 404, 'Not found', '图片不存在。', 'NOT_FOUND'); next(error); }
});

function requireUploadKey(req, res, next) {
  if (!uploadKey) return next();
  const received = req.get('X-Upload-Key') || '';
  const expected = Buffer.from(uploadKey);
  const actual = Buffer.from(received);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return problem(res, req, 401, 'Upload key required', '请提供有效的上传密钥。', 'UPLOAD_KEY_REQUIRED');
  }
  return next();
}

function requireLocalEditor(req, res, next) {
  const address = req.socket.remoteAddress || '';
  if (process.env.NODE_ENV === 'production' || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address)) {
    return problem(res, req, 404, 'Not found', '资源不存在。', 'NOT_FOUND');
  }
  return next();
}

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

app.get('/api/portfolio', async (req, res, next) => {
  try { return res.json(await readPortfolio()); } catch (error) { return next(error); }
});

app.put('/api/portfolio/layout', requireLocalEditor, async (req, res, next) => {
  try {
    const layout = req.body?.projects;
    if (!Array.isArray(layout) || layout.length > 500) return problem(res, req, 422, 'Invalid layout', '作品编排数据无效。', 'INVALID_LAYOUT');
    const current = await readPortfolio();
    const currentById = new Map(current.map((project) => [project.id, project]));
    if (layout.length !== current.length || layout.some((item) => !item || typeof item.id !== 'string' || !currentById.has(item.id))) {
      return problem(res, req, 422, 'Invalid layout', '作品数量或编号不匹配，请刷新后再试。', 'INVALID_LAYOUT');
    }
    const seen = new Set();
    const normalized = layout.map((item, order) => {
      const project = currentById.get(item.id);
      const focusX = Number(item.focusX);
      const focusY = Number(item.focusY);
      const imageUrls = new Set((project.images || []).map((image) => image.imageUrl));
      const imageUrl = imageUrls.has(item.imageUrl) ? item.imageUrl : project.imageUrl;
      const previewImages = Array.isArray(item.previewImages) ? item.previewImages : [];
      const previewCount = Math.min(2, imageUrls.size);
      if (seen.has(item.id) || previewImages.length !== previewCount || previewImages.some((url) => !imageUrls.has(url)) || !Number.isFinite(focusX) || !Number.isFinite(focusY) || focusX < 0 || focusX > 100 || focusY < 0 || focusY > 100) {
        throw Object.assign(new Error('INVALID_LAYOUT'), { statusCode: 422 });
      }
      seen.add(item.id);
      return { ...project, imageUrl, previewImages, focusX, focusY, order };
    });
    const featuredGroups = new Set();
    normalized.forEach((project) => {
      const key = `${project.group}/${project.relationship}`;
      project.featured = !featuredGroups.has(key);
      featuredGroups.add(key);
    });
    await writePortfolio(normalized);
    return res.json(normalized);
  } catch (error) {
    if (error.statusCode === 422) return problem(res, req, 422, 'Invalid layout', '封面、小图或裁切位置无效，请刷新后再试。', 'INVALID_LAYOUT');
    return next(error);
  }
});

app.get('/api/photos', async (req, res, next) => {
  try { return res.json(await readPhotos()); } catch (error) { return next(error); }
});

app.post('/api/uploads', requireUploadKey, upload.array('photos', 20), async (req, res, next) => {
  try {
    const { title, meta, description } = req.body || {};
    const requestedCoverIndex = Number.parseInt(req.body?.coverIndex ?? '0', 10);
    const coverIndex = Number.isInteger(requestedCoverIndex) && requestedCoverIndex >= 0 ? requestedCoverIndex : 0;
    if (!title || !meta || !description) return problem(res, req, 422, 'Invalid upload metadata', '项目标题、说明和年份 / 类型不能为空。', 'INVALID_METADATA');
    if (!req.files?.length) return problem(res, req, 422, 'No photos uploaded', '请选择至少一张照片。', 'NO_PHOTOS');
    const photos = await readPhotos();
    const projectId = crypto.randomUUID();
    const processed = [];
    for (const file of req.files) {
      const imageId = crypto.randomUUID();
      const filename = `${imageId}.webp`;
      const processedBuffer = await sharp(file.buffer, { failOn: 'error' })
        .rotate()
        .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 88, effort: 4 }).toBuffer();
      if (r2) await r2Request('PUT', `uploads/${filename}`, processedBuffer, 'image/webp');
      else await fs.writeFile(path.join(uploadDir, filename), processedBuffer);
      if (process.env.KEEP_ORIGINALS === 'true') await fs.writeFile(path.join(originalDir, `${imageId}${path.extname(file.originalname).toLowerCase()}`), file.buffer, { mode: 0o600 });
      processed.push({ imageId, imageUrl: `/uploads/${filename}` });
    }
    const cover = processed[coverIndex] || processed[0];
    const record = { id: projectId, title: String(title).trim(), meta: String(meta).trim(), description: String(description).trim(), imageUrl: cover.imageUrl, images: processed, createdAt: new Date().toISOString() };
    photos.unshift(record);
    await writePhotos(photos);
    return res.status(201).json({ id: projectId, files: processed });
  } catch (error) { return next(error); }
});

app.put('/api/photos/:id', requireUploadKey, async (req, res, next) => {
  try {
    const { title, meta, description, coverIndex } = req.body || {};
    if (!title || !meta || !description) return problem(res, req, 422, 'Invalid project metadata', '项目标题、说明和年份 / 类型不能为空。', 'INVALID_METADATA');
    const photos = await readPhotos();
    const projectIndex = photos.findIndex((photo) => photo.id === req.params.id);
    if (projectIndex < 0) return problem(res, req, 404, 'Project not found', '项目不存在。', 'PROJECT_NOT_FOUND');
    const project = photos[projectIndex];
    const selected = Number.parseInt(coverIndex ?? '0', 10);
    const index = Number.isInteger(selected) && selected >= 0 ? selected : 0;
    const cover = project.images?.[index] || project.images?.[0];
    photos[projectIndex] = { ...project, title: String(title).trim(), meta: String(meta).trim(), description: String(description).trim(), imageUrl: cover?.imageUrl || project.imageUrl };
    await writePhotos(photos);
    return res.json(photos[projectIndex]);
  } catch (error) { return next(error); }
});

app.delete('/api/photos/:id', requireUploadKey, async (req, res, next) => {
  try {
    const photos = await readPhotos();
    const project = photos.find((photo) => photo.id === req.params.id);
    if (!project) return problem(res, req, 404, 'Project not found', '项目不存在。', 'PROJECT_NOT_FOUND');
    for (const image of project.images || []) {
      const filename = path.basename(image.imageUrl || '');
      if (filename.endsWith('.webp')) { if (r2) await r2Request('DELETE', `uploads/${filename}`); else await fs.rm(path.join(uploadDir, filename), { force: true }); }
    }
    await writePhotos(photos.filter((photo) => photo.id !== req.params.id));
    return res.status(204).end();
  } catch (error) { return next(error); }
});

app.use((error, req, res, _next) => {
  if (error instanceof multer.MulterError) return problem(res, req, 400, 'Upload rejected', error.code === 'LIMIT_FILE_SIZE' ? '单张照片超过 30MB 限制。' : '上传数量或格式不符合要求。', error.code);
  if (error?.message === 'File too large') return problem(res, req, 413, 'File too large', '单张照片超过 30MB 限制。', 'FILE_TOO_LARGE');
  console.error(JSON.stringify({ level: 'error', request_id: req.requestId, message: error?.message }));
  return problem(res, req, 500, 'Internal server error', '照片处理失败，请稍后重试。', 'INTERNAL_ERROR');
});

await ensureStorage();
app.listen(port, () => console.log(JSON.stringify({ level: 'info', message: 'portfolio server listening', port })));
