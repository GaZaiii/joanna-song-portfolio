import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const sourceRoot = path.join(root, '作品集照片', '尼康z7ii', '成品');
const outputDir = path.join(root, 'assets', 'images', 'portfolio');
const dataPath = path.join(root, 'data', 'portfolio.json');
const imagePattern = /\.(?:jpe?g|png|webp|tiff?)$/i;
const groupOrder = new Map([['个人写真', 0], ['毕业照', 1], ['订婚', 2]]);
let savedLayout = new Map();
try {
  savedLayout = new Map(JSON.parse(await fs.readFile(dataPath, 'utf8')).map((project) => [project.id, project]));
} catch (_) {}

function hash(value) {
  return crypto.createHash('sha1').update(value).digest('hex').slice(0, 12);
}

function projectDetails(relativeDir, totalImages, selectedImages) {
  const parts = relativeDir.split(path.sep);
  const group = parts[0];
  const relationship = parts.length > 2 ? parts.at(-2) : '记录';
  const folder = parts.at(-1).trim();
  const date = folder.match(/^(\d{2})\.(\d{1,2})/);
  const year = date ? `20${date[1]}` : '年份待补充';
  const month = date ? date[2].padStart(2, '0') : '';
  let title = folder.replace(/^\d{2}\.\d{1,2}/, '').replace(new RegExp(`^${relationship}-?`), '').replace(/^-/, '');
  title = title.replace(/[、]+/g, ' / ').replace(/\s*-\s*/g, ' · ').trim();
  const kind = group === '订婚' ? '订婚记录' : group;
  const metaAudience = relationship !== '记录' ? ` · ${relationship}` : '';
  const selection = totalImages > selectedImages ? `本组共 ${totalImages} 张成片，网页选录 ${selectedImages} 张。` : `本章收录 ${totalImages} 张成片。`;
  return {
    group,
    relationship,
    title,
    meta: `${kind}${metaAudience} / ${month ? `${year}.${month}` : year}`,
    description: `“${title}”${kind}。${selection}`,
  };
}

function selectImages(images, limit = 25, preferred = []) {
  if (images.length <= limit) return images;
  const selected = Array.from({ length: limit }, (_, index) => images[Math.round(index * (images.length - 1) / (limit - 1))]);
  const fixed = new Set(preferred);
  preferred.forEach((source) => {
    if (!images.includes(source) || selected.includes(source)) return;
    const sourceIndex = images.indexOf(source);
    const candidates = selected
      .map((item, index) => ({ index, distance: Math.abs(images.indexOf(item) - sourceIndex) }))
      .filter(({ index }) => index > 0 && index < selected.length - 1 && !fixed.has(selected[index]))
      .sort((a, b) => a.distance - b.distance);
    if (candidates.length) selected[candidates[0].index] = source;
  });
  return selected.sort((a, b) => images.indexOf(a) - images.indexOf(b));
}

async function findProjects(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const directories = entries.filter((entry) => entry.isDirectory());
  if (directories.length) return (await Promise.all(directories.map((entry) => findProjects(path.join(dir, entry.name))))).flat();
  const images = entries
    .filter((entry) => entry.isFile() && imagePattern.test(entry.name))
    .map((entry) => path.join(dir, entry.name))
    .sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }));
  return images.length ? [{ dir, images }] : [];
}

await fs.mkdir(outputDir, { recursive: true });
const projects = (await findProjects(sourceRoot)).map((project) => ({ ...project, relativeDir: path.relative(sourceRoot, project.dir) }));
const [xinjiang] = await findProjects(path.join(root, '作品集照片', '理光gr4', '人像', '26.7-新疆骆驼-杂志', '组1'));
projects.push({
  ...xinjiang,
  preferred: true,
  relativeDir: path.join('个人写真', '女', '26.7-新疆骆驼-杂志'),
  details: {
    group: '个人写真',
    relationship: '女',
    title: '沙漠骆驼',
    meta: '写真 / 2026',
    description: '这是一组在新疆拍摄的光影照片，我第一次将光影应用到户外人像拍摄中，收获很大。\n拍摄设备：理光 GR4\n拍摄地点：新疆库尔勒市体育公园',
  },
});
projects.sort((a, b) => {
  if (a.preferred !== b.preferred) return Number(Boolean(b.preferred)) - Number(Boolean(a.preferred));
  const aRelative = a.relativeDir;
  const bRelative = b.relativeDir;
  const groupDifference = (groupOrder.get(aRelative.split(path.sep)[0]) ?? 99) - (groupOrder.get(bRelative.split(path.sep)[0]) ?? 99);
  return groupDifference || bRelative.localeCompare(aRelative, 'zh-CN', { numeric: true });
});

const imported = [];
for (const [projectIndex, project] of projects.entries()) {
  const relativeDir = project.relativeDir;
  const projectId = `library-${hash(relativeDir)}`;
  const saved = savedLayout.get(projectId);
  const savedUrls = new Set([saved?.imageUrl, ...(saved?.previewImages || [])]);
  const preferredSources = project.images.filter((source) => savedUrls.has(`assets/images/portfolio/${projectId}-${hash(path.relative(root, source))}.webp`));
  const selectedSources = selectImages(project.images, 25, preferredSources);
  const images = [];
  for (const [imageIndex, source] of selectedSources.entries()) {
    const imageId = `${projectId}-${hash(path.relative(root, source))}`;
    const filename = `${imageId}.webp`;
    const outputPath = path.join(outputDir, filename);
    let current = false;
    try {
      const [sourceStat, outputStat] = await Promise.all([fs.stat(source), fs.stat(outputPath)]);
      current = outputStat.mtimeMs >= sourceStat.mtimeMs;
    } catch (_) {}
    if (!current) {
      await sharp(source, { failOn: 'error' })
        .rotate()
        .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 84, effort: 4 })
        .toFile(outputPath);
    }
    const imageUrl = `assets/images/portfolio/${filename}`;
    images.push({ imageId, imageUrl });
    process.stdout.write(`\r${projectIndex + 1}/${projects.length} · ${imageIndex + 1}/${selectedSources.length}  `);
  }
  const details = project.details || projectDetails(relativeDir, project.images.length, images.length);
  const cover = images.find((image) => image.imageUrl === saved?.imageUrl) || images[Math.floor(images.length / 2)];
  const available = new Set(images.map((image) => image.imageUrl));
  const previewImages = (saved?.previewImages || []).filter((url, index, items) => available.has(url) && items.indexOf(url) === index).slice(0, 2);
  previewImages.push(...images.map((image) => image.imageUrl).filter((url) => url !== cover.imageUrl && !previewImages.includes(url)).slice(0, 2 - previewImages.length));
  imported.push({
    id: projectId,
    importedFrom: '作品集照片',
    ...details,
    note: '创作手记待补充。',
    imageUrl: cover.imageUrl,
    images,
    previewImages,
    focusX: Number.isFinite(saved?.focusX) ? saved.focusX : 50,
    focusY: Number.isFinite(saved?.focusY) ? saved.focusY : 50,
    savedOrder: Number.isInteger(saved?.order) ? saved.order : Number.MAX_SAFE_INTEGER,
    createdAt: new Date().toISOString(),
  });
}

imported.sort((a, b) => a.savedOrder - b.savedOrder);
const featuredGroups = new Set();
const library = imported.map((project, order) => {
  const key = `${project.group}/${project.relationship}`;
  const featured = !featuredGroups.has(key);
  featuredGroups.add(key);
  const { savedOrder: _, ...cleanProject } = project;
  return { ...cleanProject, featured, order };
});
const expectedCounts = new Map(projects.map((project) => [`library-${hash(project.relativeDir)}`, Math.min(25, project.images.length)]));
if (library.some((project) => project.images.length !== expectedCounts.get(project.id))) throw new Error('Portfolio image count check failed');
await fs.writeFile(dataPath, `${JSON.stringify(library, null, 2)}\n`, 'utf8');
console.log(`\n已导入 ${imported.length} 个项目，生成 ${imported.reduce((total, project) => total + project.images.length, 0)} 张网页图片。`);
