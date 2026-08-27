// 内容管理区：替换这些项目标题、说明与本地图片路径即可。
const projects = [
  { title: '潮汐之间', meta: '纪实 / 2025—26', description: '关于沿海家庭、反复告别，以及回到同一个地方时看见的变化。', image: '', color: 'var(--visual-one)', shape: 'var(--visual-two)' },
  { title: '午后两点', meta: '肖像 / 2024', description: '一组关于女性身体与日常空间的肖像实验，光线是唯一的叙述者。', image: '', color: 'var(--visual-two)', shape: 'var(--visual-three)' },
  { title: '周末市场', meta: '纪实 / 2023', description: '在城市最嘈杂的地方，寻找没有被安排过的亲密时刻。', image: '', color: 'var(--visual-three)', shape: 'var(--visual-one)' },
  { title: '山间来信', meta: '自然 / 2023', description: '关于短暂停留、天气和那些无法被带走的景色。', image: '', color: 'var(--visual-one)', shape: 'var(--visual-three)' },
];

const themes = {
  paper: '藏馆象牙',
  darkroom: '暗房苔绿',
  midnight: '午夜海军蓝',
  mist: '酒红雾棕',
};

const track = document.querySelector('#project-track');
const dialog = document.querySelector('#project-dialog');
const dialogVisual = document.querySelector('#dialog-visual');
const uploadDialog = document.querySelector('#upload-dialog');
const uploadForm = document.querySelector('#upload-form');
const uploadStatus = document.querySelector('#upload-status');
const coverPicker = document.querySelector('#cover-picker');
const coverOptions = document.querySelector('#cover-options');
const editDialog = document.querySelector('#edit-dialog');
const editForm = document.querySelector('#edit-form');
const editCoverOptions = document.querySelector('#edit-cover-options');
const editStatus = document.querySelector('#edit-status');
const slideshow = document.querySelector('#dialog-slideshow');
const dialogCounter = document.querySelector('#dialog-counter');
const dialogActions = document.querySelector('#dialog-actions');
let activeProject = null;
let activeImageIndex = 0;
let coverIndex = 0;

function safeImagePath(path) {
  if (!path || /^(?:[a-z]+:|\/\/|\.\.\/?)/i.test(path)) return '';
  const normalized = path.replace(/["'\\()?#]/g, '');
  return normalized.startsWith('assets/images/') || normalized.startsWith('/uploads/') ? normalized : '';
}

function setTheme(theme) {
  if (!themes[theme]) return;
  document.body.dataset.theme = theme;
  const themeName = document.querySelector('#theme-name');
  if (themeName) themeName.textContent = themes[theme];
  document.querySelectorAll('.theme-swatch').forEach((button) => {
    const isActive = button.dataset.theme === theme;
    button.classList.toggle('is-active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  });
  try { localStorage.setItem('portfolio-theme', theme); } catch (_) { /* Storage may be disabled. */ }
}

function openProject(project) {
  activeProject = project;
  document.querySelectorAll('.dialog-tab').forEach((tab) => {
    const active = tab.dataset.panel === 'planning-panel';
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.dialog-panel').forEach((panel) => { panel.hidden = panel.id !== 'planning-panel'; });
  dialog.classList.remove('showing-results');
  activeImageIndex = Math.max(0, (project.images || []).findIndex((image) => image.imageUrl === project.image));
  renderProjectImage();
  dialogActions.hidden = !project.uploaded;
  slideshow.hidden = !project.images?.length || project.images.length < 2;
  if (project.images?.length > 1) dialogCounter.textContent = `${activeImageIndex + 1} / ${project.images.length}`;
  document.querySelector('#dialog-meta').textContent = project.meta;
  document.querySelector('#dialog-title').textContent = project.title;
  document.querySelector('#dialog-description').textContent = project.description;
  dialog.showModal();
}

function renderProjectImage() {
  if (!activeProject) return;
  const imagePath = safeImagePath(activeProject.images?.[activeImageIndex]?.imageUrl || activeProject.image);
  dialogVisual.style.backgroundImage = imagePath ? `url("${imagePath}")` : '';
  dialogVisual.style.backgroundColor = activeProject.color;
  dialogVisual.style.backgroundPosition = 'center';
  dialogVisual.style.backgroundSize = 'cover';
  dialogVisual.setAttribute('aria-label', imagePath ? `${activeProject.title}项目照片 ${activeImageIndex + 1}` : `${activeProject.title}项目图片占位`);
  if (activeProject.images?.length > 1) dialogCounter.textContent = `${activeImageIndex + 1} / ${activeProject.images.length}`;
}

function applyProjectVisual(card, project) {
  const imagePath = safeImagePath(project.image);
  if (!imagePath) return;
  card.classList.add('has-image');
  card.style.backgroundImage = `url("${imagePath}")`;
}

function appendUploadedProjects(items) {
  items.forEach((item) => {
    projects.unshift({
      id: item.id,
      uploaded: true,
      title: item.title,
      meta: item.meta,
      description: item.description,
      image: item.imageUrl,
      images: item.images || [],
      color: 'var(--visual-one)',
      shape: 'var(--visual-two)',
    });
  });
}

function createProjectCard(project, index) {
  const card = document.createElement('article');
  card.className = 'project-card';
  card.tabIndex = 0;
  card.style.setProperty('--card-index', index);
  card.style.setProperty('--card-color', project.color);
  card.style.setProperty('--card-shape', project.shape);
  applyProjectVisual(card, project);
  card.setAttribute('aria-label', `打开项目：${project.title}`);
  card.addEventListener('pointermove', (event) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || event.pointerType === 'touch') return;
    const rect = card.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    card.style.setProperty('--magnet-x', `${x * 9}px`);
    card.style.setProperty('--magnet-y', `${y * 7}px`);
    card.style.setProperty('--tilt-x', `${x * 8}deg`);
    card.style.setProperty('--tilt-y', `${y * -8}deg`);
    card.style.setProperty('--shine-x', `${(x + 0.5) * 100}%`);
    card.style.setProperty('--shine-y', `${(y + 0.5) * 100}%`);
    card.style.setProperty('--shine-opacity', '1');
  });
  card.addEventListener('pointerleave', () => {
    card.style.setProperty('--magnet-x', '0px');
    card.style.setProperty('--magnet-y', '0px');
    card.style.setProperty('--tilt-x', '0deg');
    card.style.setProperty('--tilt-y', '0deg');
    card.style.setProperty('--shine-opacity', '0');
  });

  const number = document.createElement('span');
  number.textContent = String(index + 1).padStart(2, '0');
  const title = document.createElement('strong');
  title.textContent = project.title;
  const meta = document.createElement('small');
  meta.textContent = project.meta;
  card.append(number, title, meta);
  card.addEventListener('click', () => openProject(project));
  card.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openProject(project); } });
  return card;
}

function renderProjects() {
  track.replaceChildren(...projects.map(createProjectCard));
  requestAnimationFrame(() => track.dispatchEvent(new Event('scroll')));
}

function openEdit(project) {
  editForm.elements.id.value = project.id;
  editForm.elements.title.value = project.title;
  editForm.elements.meta.value = project.meta;
  editForm.elements.description.value = project.description;
  editStatus.textContent = '';
  editCoverOptions.replaceChildren();
  (project.images || [{ imageUrl: project.image }]).forEach((image, index) => {
    const option = document.createElement('label'); option.className = 'cover-option';
    const radio = document.createElement('input'); radio.type = 'radio'; radio.name = 'coverIndex'; radio.value = String(index); radio.checked = image.imageUrl === project.image;
    const preview = document.createElement('img'); preview.src = image.imageUrl; preview.alt = `第 ${index + 1} 张照片`;
    option.append(radio, preview); editCoverOptions.append(option);
  });
  editDialog.showModal();
}

async function deleteProject(project) {
  if (!window.confirm(`确定删除“${project.title}”吗？照片文件也会被删除。`)) return;
  try {
    let response = await fetch(`/api/photos/${encodeURIComponent(project.id)}`, { method: 'DELETE' });
    if (response.status === 401) {
      const key = window.prompt('请输入上传密钥：');
      if (!key) return;
      response = await fetch(`/api/photos/${encodeURIComponent(project.id)}`, { method: 'DELETE', headers: { 'X-Upload-Key': key } });
    }
    if (!response.ok) throw new Error('删除失败，请稍后重试。');
    const index = projects.findIndex((item) => item.id === project.id);
    if (index >= 0) projects.splice(index, 1);
    renderProjects();
    if (activeProject?.id === project.id) dialog.close();
  } catch (error) { window.alert(error.message); }
}

renderProjects();

async function loadUploadedProjects() {
  try {
    const response = await fetch('/api/photos');
    if (!response.ok) return;
    const items = await response.json();
    if (!Array.isArray(items) || items.length === 0) return;
    appendUploadedProjects(items);
    renderProjects();
  } catch (_) {
    // Opening index.html directly has no API; the static project cards still work.
  }
}

document.querySelectorAll('.theme-swatch').forEach((button) => {
  button.addEventListener('click', () => setTheme(button.dataset.theme));
});
const galleryNext = document.querySelector('#gallery-next');
const galleryProgress = document.querySelector('#gallery-progress');
const galleryCount = document.querySelector('#gallery-count');
const introStage = document.querySelector('#intro-stage');
const introVideo = document.querySelector('#intro-video');
const introAudio = document.querySelector('#intro-audio');
let dragging = false;
let dragStartX = 0;
let dragScrollLeft = 0;

function revealIntro() {
  if (!introStage || !document.body.classList.contains('intro-active')) return;
  document.body.classList.remove('intro-active');
  document.body.classList.add('intro-revealed');
}

function endIntro() {
  revealIntro();
  document.body.classList.add('intro-complete');
  introStage.classList.add('is-finished');
}

introAudio?.addEventListener('click', () => {
  introVideo.muted = !introVideo.muted;
  introAudio.textContent = introVideo.muted ? '声音 关' : '声音 开';
  introAudio.setAttribute('aria-label', introVideo.muted ? '播放视频声音' : '关闭视频声音');
  introAudio.setAttribute('aria-pressed', String(!introVideo.muted));
  if (!introVideo.muted) introVideo.play().catch(() => {});
});
introVideo?.addEventListener('timeupdate', () => {
  if (introVideo.currentTime >= 3) revealIntro();
});
introVideo?.addEventListener('ended', endIntro, { once: true });
introVideo?.addEventListener('error', revealIntro, { once: true });
document.querySelectorAll('.dialog-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.dialog-tab').forEach((item) => {
      const active = item === tab;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.dialog-panel').forEach((panel) => { panel.hidden = panel.id !== tab.dataset.panel; });
    dialog.classList.toggle('showing-results', tab.dataset.panel === 'results-panel');
  });
});
track.addEventListener('pointerdown', (event) => {
  dragging = true;
  dragStartX = event.clientX;
  dragScrollLeft = track.scrollLeft;
  track.classList.add('is-dragging');
  track.setPointerCapture(event.pointerId);
});

track.addEventListener('pointermove', (event) => {
  if (!dragging) return;
  track.scrollLeft = dragScrollLeft - (event.clientX - dragStartX) * 1.15;
});
track.addEventListener('pointerup', () => { dragging = false; track.classList.remove('is-dragging'); });
track.addEventListener('pointercancel', () => { dragging = false; track.classList.remove('is-dragging'); });
track.addEventListener('scroll', () => {
  const max = track.scrollWidth - track.clientWidth;
  const ratio = max > 0 ? track.scrollLeft / max : 0;
  galleryProgress.style.transform = `scaleX(${Math.max(0.25, ratio * 0.75 + 0.25)})`;
  const total = projects.length || 1;
  const visible = Math.min(total, Math.max(1, Math.round(track.clientWidth / 260)));
  const start = Math.min(total, Math.floor(ratio * Math.max(0, total - visible)) + 1);
  galleryCount.textContent = `${String(start).padStart(2, '0')} — ${String(Math.min(total, start + visible - 1)).padStart(2, '0')}`;
});
galleryNext.addEventListener('click', () => track.scrollBy({ left: track.clientWidth * 0.72, behavior: 'smooth' }));
window.addEventListener('scroll', () => {
  document.documentElement.style.setProperty('--scroll-depth', String(Math.min(window.scrollY, 900) * 0.06));
}, { passive: true });
document.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
document.querySelector('#dialog-prev').addEventListener('click', () => {
  if (!activeProject?.images?.length) return;
  activeImageIndex = (activeImageIndex - 1 + activeProject.images.length) % activeProject.images.length;
  renderProjectImage();
});
document.querySelector('#dialog-next').addEventListener('click', () => {
  if (!activeProject?.images?.length) return;
  activeImageIndex = (activeImageIndex + 1) % activeProject.images.length;
  renderProjectImage();
});
document.querySelector('#dialog-edit').addEventListener('click', () => openEdit(activeProject));
document.querySelector('#dialog-delete').addEventListener('click', () => deleteProject(activeProject));
document.querySelector('#upload-open').addEventListener('click', () => uploadDialog.showModal());
document.querySelector('#upload-close').addEventListener('click', () => uploadDialog.close());
uploadDialog.addEventListener('click', (event) => { if (event.target === uploadDialog) uploadDialog.close(); });
document.querySelector('#edit-close').addEventListener('click', () => editDialog.close());
editDialog.addEventListener('click', (event) => { if (event.target === editDialog) editDialog.close(); });
editForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(editForm));
  const key = data.uploadKey;
  delete data.uploadKey;
  editStatus.textContent = '正在保存……';
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers['X-Upload-Key'] = key;
    const response = await fetch(`/api/photos/${encodeURIComponent(data.id)}`, { method: 'PUT', headers, body: JSON.stringify(data) });
    const updated = await response.json();
    if (!response.ok) throw new Error(updated.detail || '保存失败，请稍后重试。');
    const project = projects.find((item) => item.id === updated.id);
    if (project) Object.assign(project, updated);
    renderProjects();
    if (activeProject?.id === updated.id) {
      Object.assign(activeProject, updated);
      activeImageIndex = Math.min(activeImageIndex, (activeProject.images?.length || 1) - 1);
      renderProjectImage();
    }
    editDialog.close();
  } catch (error) { editStatus.textContent = error.message; }
});
uploadForm.elements.photos.addEventListener('change', () => {
  const files = Array.from(uploadForm.elements.photos.files);
  coverIndex = 0;
  coverOptions.replaceChildren();
  coverPicker.hidden = files.length === 0;
  files.forEach((file, index) => {
    const option = document.createElement('label');
    option.className = 'cover-option';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'coverIndex';
    radio.value = String(index);
    radio.checked = index === 0;
    radio.addEventListener('change', () => { coverIndex = index; });
    const image = document.createElement('img');
    image.alt = `第 ${index + 1} 张照片`;
    image.src = URL.createObjectURL(file);
    image.addEventListener('load', () => URL.revokeObjectURL(image.src), { once: true });
    option.append(radio, image);
    coverOptions.append(option);
  });
});
uploadForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (window.location.protocol === 'file:') {
    uploadStatus.textContent = '当前是直接打开文件模式。请先运行 npm start，再打开 http://localhost:3000。';
    return;
  }
  const formData = new FormData(uploadForm);
  const files = uploadForm.elements.photos.files;
  if (files.length > 20) {
    uploadStatus.textContent = '一次最多上传 20 张照片，请减少选择后再试。';
    return;
  }
  formData.set('coverIndex', String(coverIndex));
  uploadStatus.textContent = '正在处理照片，请稍候……';
  const key = formData.get('uploadKey');
  formData.delete('uploadKey');
  try {
    const response = await fetch('/api/uploads', { method: 'POST', body: formData, headers: key ? { 'X-Upload-Key': key } : {} });
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || result.message || '上传失败');
    uploadStatus.textContent = `已处理 ${result.files.length} 张照片。刷新作品入口即可看到。`;
    uploadForm.reset();
    coverOptions.replaceChildren();
    coverPicker.hidden = true;
    coverIndex = 0;
  } catch (error) {
    uploadStatus.textContent = error instanceof TypeError
      ? '无法连接上传服务。请确认已运行 npm start，并从 http://localhost:3000 打开页面。'
      : error.message;
  }
});

let savedTheme = 'paper';
try { savedTheme = localStorage.getItem('portfolio-theme') || 'paper'; } catch (_) { /* Use default. */ }
setTheme(savedTheme);
loadUploadedProjects();
