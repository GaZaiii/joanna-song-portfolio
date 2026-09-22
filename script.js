const projects = [];

const track = document.querySelector('#project-track');
const chapterNav = document.querySelector('#chapter-nav');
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
const uploadOpen = document.querySelector('#upload-open');
const localHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const selectedByRelationship = new Map();
let activeProject = null;
let activeImageIndex = 0;
let coverIndex = 0;
let localEditor = false;
let layoutDirty = false;

function clampedPercent(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(100, Math.max(0, number)) : 50;
}

function safeImagePath(path) {
  if (!path || /^(?:[a-z]+:|\/\/|\.\.\/?)/i.test(path)) return '';
  const normalized = path.replace(/["'\\()?#]/g, '');
  return normalized.startsWith('assets/images/') || normalized.startsWith('assets/uploads/') || normalized.startsWith('/uploads/') ? normalized : '';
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
  dialogActions.hidden = !localEditor || !project.uploaded;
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

function applyProjectVisual(card, visual, project) {
  const imagePath = safeImagePath(project.image);
  if (!imagePath) return;
  card.classList.add('has-image');
  visual.classList.add('has-image');
  const image = document.createElement('img');
  image.src = imagePath;
  image.alt = '';
  image.loading = 'lazy';
  image.decoding = 'async';
  image.style.objectPosition = `${project.focusX}% ${project.focusY}%`;
  visual.append(image);
}

function getPreviewImages(project) {
  const available = (project.images || []).map((image) => image.imageUrl).filter(Boolean);
  const selected = (project.previewImages || []).filter((url, index, items) => available.includes(url) && items.indexOf(url) === index);
  return [...selected, ...available.filter((url) => url !== project.image && !selected.includes(url))].slice(0, 2);
}

function appendProjects(items, uploaded) {
  items.forEach((item) => {
    if (projects.some((project) => project.title === item.title && project.meta === item.meta)) return;
    const project = {
      id: item.id,
      uploaded,
      group: item.group || (item.meta?.startsWith('写真') ? '个人写真' : '其他作品'),
      relationship: item.relationship || '记录',
      featured: item.featured,
      title: item.title,
      meta: item.meta,
      description: item.description,
      note: item.note || '创作手记待补充。',
      image: item.imageUrl,
      images: item.images || [],
      previewImages: Array.isArray(item.previewImages) ? item.previewImages.slice(0, 2) : [],
      order: Number.isInteger(item.order) ? item.order : projects.length,
      focusX: clampedPercent(item.focusX),
      focusY: clampedPercent(item.focusY),
      color: 'var(--visual-one)',
    };
    project.previewImages = getPreviewImages(project);
    projects.push(project);
  });
}

function markLayoutDirty() {
  layoutDirty = true;
  document.querySelectorAll('.layout-status').forEach((status) => { status.textContent = '尚未保存'; });
}

function moveProject(project, siblings, direction) {
  const sibling = siblings[siblings.indexOf(project) + direction];
  if (!sibling) return;
  const from = projects.indexOf(project);
  const to = projects.indexOf(sibling);
  [projects[from], projects[to]] = [projects[to], projects[from]];
  projects.filter((item) => !item.uploaded).forEach((item, order) => { item.order = order; });
  selectedByRelationship.set(`${project.group}/${project.relationship}`, project.id);
  markLayoutDirty();
  renderProjects();
}

async function saveLayout(button) {
  button.disabled = true;
  document.querySelectorAll('.layout-status').forEach((status) => { status.textContent = '正在保存……'; });
  try {
    const body = {
      projects: projects.filter((project) => !project.uploaded).map((project) => ({
        id: project.id,
        imageUrl: project.image,
        focusX: project.focusX,
        focusY: project.focusY,
        previewImages: project.previewImages,
      })),
    };
    const response = await fetch('/api/portfolio/layout', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || '保存失败，请稍后重试。');
    layoutDirty = false;
    document.querySelectorAll('.layout-status').forEach((status) => { status.textContent = '已写入部署文件'; });
  } catch (error) {
    document.querySelectorAll('.layout-status').forEach((status) => { status.textContent = error.message; });
  } finally {
    button.disabled = false;
  }
}

function createLayoutEditor(project, visual, process) {
  const editor = document.createElement('details');
  editor.className = 'local-layout-editor';
  const summary = document.createElement('summary');
  summary.textContent = '本地调整';
  const controls = document.createElement('div');
  controls.className = 'layout-controls';
  const coverLabel = document.createElement('label');
  coverLabel.textContent = '预览照片';
  const cover = document.createElement('select');
  (project.images || []).forEach((image, index) => {
    const option = document.createElement('option');
    option.value = image.imageUrl;
    option.textContent = `第 ${String(index + 1).padStart(2, '0')} 张`;
    option.selected = image.imageUrl === project.image;
    cover.append(option);
  });
  cover.addEventListener('change', () => {
    project.image = cover.value;
    const preview = visual.querySelector('img');
    if (preview) preview.src = safeImagePath(project.image);
    markLayoutDirty();
  });
  coverLabel.append(cover);
  const previewSelects = [];
  getPreviewImages(project).forEach((selectedImage, slot) => {
    const label = document.createElement('label');
    label.textContent = `小图 ${slot + 1}`;
    const select = document.createElement('select');
    select.className = 'layout-thumb-select';
    (project.images || []).forEach((image, index) => {
      const option = document.createElement('option');
      option.value = image.imageUrl;
      option.textContent = `第 ${String(index + 1).padStart(2, '0')} 张`;
      option.selected = image.imageUrl === selectedImage;
      select.append(option);
    });
    select.addEventListener('change', () => {
      project.previewImages[slot] = select.value;
      const thumbnail = process.querySelectorAll('img')[slot];
      if (thumbnail) thumbnail.src = safeImagePath(select.value);
      markLayoutDirty();
    });
    previewSelects.push(label);
    label.append(select);
  });
  const range = (labelText, property) => {
    const label = document.createElement('label');
    label.textContent = labelText;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.value = String(project[property]);
    input.addEventListener('input', () => {
      project[property] = Number(input.value);
      const preview = visual.querySelector('img');
      if (preview) preview.style.objectPosition = `${project.focusX}% ${project.focusY}%`;
      markLayoutDirty();
    });
    label.append(input);
    return label;
  };
  const save = document.createElement('button');
  save.className = 'layout-save';
  save.type = 'button';
  save.textContent = '保存到部署文件';
  save.addEventListener('click', () => saveLayout(save));
  const status = document.createElement('p');
  status.className = 'layout-status';
  status.setAttribute('role', 'status');
  status.textContent = layoutDirty ? '尚未保存' : '调整只在本机显示';
  controls.append(coverLabel, ...previewSelects, range('水平焦点', 'focusX'), range('垂直焦点', 'focusY'), save, status);
  editor.append(summary, controls);
  return editor;
}

function createProjectCard(project, index) {
  const card = document.createElement('article');
  card.className = 'project-card';
  if (index % 2) card.classList.add('is-reverse');
  card.id = `project-${project.id || index + 1}`;
  card.style.setProperty('--card-index', index);
  card.style.setProperty('--card-color', project.color);

  const visual = document.createElement('div');
  visual.className = 'project-visual';
  visual.dataset.index = String(index + 1).padStart(2, '0');
  visual.style.backgroundColor = project.color;
  visual.setAttribute('role', 'img');
  visual.setAttribute('aria-label', `${project.title}项目封面${project.image ? '' : '占位'}`);
  applyProjectVisual(card, visual, project);

  const frameLabel = document.createElement('span');
  frameLabel.className = 'project-frame-label';
  frameLabel.textContent = `IMAGE ${String(index + 1).padStart(2, '0')}${project.image ? '' : ' / 待上传'}`;
  visual.append(frameLabel);

  const copy = document.createElement('div');
  copy.className = 'project-card-copy';
  const number = document.createElement('span');
  number.className = 'project-number';
  number.textContent = String(index + 1).padStart(2, '0');
  const title = document.createElement('h4');
  title.textContent = project.title;
  const meta = document.createElement('small');
  meta.textContent = project.meta;
  const summaryLabel = document.createElement('span');
  summaryLabel.className = 'project-summary-label';
  summaryLabel.textContent = '项目摘要';
  const noteLabel = document.createElement('span');
  noteLabel.className = 'project-note-label';
  noteLabel.textContent = '创作手记';
  const description = document.createElement('p');
  description.textContent = project.description;
  const note = document.createElement('p');
  note.className = 'project-note';
  note.textContent = project.note || '创作手记待补充。';
  const process = document.createElement('div');
  process.className = 'project-process';
  project.previewImages = getPreviewImages(project);
  project.previewImages.forEach((imageUrl, imageIndex) => {
    const imagePath = safeImagePath(imageUrl);
    if (!imagePath) return;
    const sample = document.createElement('img');
    sample.src = imagePath;
    sample.alt = `${project.title}过程照片 ${imageIndex + 1}`;
    sample.loading = 'lazy';
    sample.decoding = 'async';
    process.append(sample);
  });
  const action = document.createElement('button');
  action.className = 'project-link';
  action.type = 'button';
  action.textContent = '继续阅读这一章';
  action.addEventListener('click', () => openProject(project));
  copy.append(number, title, meta, summaryLabel, description, noteLabel, note, process, action);
  if (localEditor && !project.uploaded) copy.append(createLayoutEditor(project, visual, process));
  card.append(visual, copy);
  return card;
}

function renderProjects() {
  const grouped = new Map();
  projects.forEach((project) => {
    const rawGroup = project.group || project.meta?.split('/')[0].trim() || '其他作品';
    const group = rawGroup === '写真' ? '个人写真' : rawGroup;
    const relationship = project.relationship || '记录';
    if (!grouped.has(group)) grouped.set(group, new Map());
    if (!grouped.get(group).has(relationship)) grouped.get(group).set(relationship, []);
    grouped.get(group).get(relationship).push(project);
  });
  const content = [];
  let projectIndex = 0;
  [...grouped].forEach(([group, relationships], groupIndex) => {
    const groupCount = [...relationships.values()].reduce((total, items) => total + items.length, 0);
    const marker = document.createElement('div');
    marker.className = 'project-group';
    marker.id = `project-group-${groupIndex + 1}`;
    marker.setAttribute('role', 'separator');
    marker.setAttribute('aria-label', `${group}，${groupCount} 组作品`);
    const title = document.createElement('span');
    title.textContent = group;
    const count = document.createElement('small');
    count.textContent = `${groupCount} 组`;
    marker.append(title, count);
    content.push(marker);
    relationships.forEach((items, relationship) => {
      const selectionKey = `${group}/${relationship}`;
      let selected = items.find((project) => project.id === selectedByRelationship.get(selectionKey)) || items.find((project) => project.featured) || items[0];
      selectedByRelationship.set(selectionKey, selected.id);
      const previewIndex = projectIndex++;
      let preview = createProjectCard(selected, previewIndex);
      const directory = document.createElement('section');
      directory.className = 'project-directory';
      const heading = document.createElement('h3');
      heading.textContent = relationship === '记录' ? group : `${group} · ${relationship}`;
      const list = document.createElement('div');
      list.className = 'project-directory-list';
      let orderButtons = [];
      const updateOrderButtons = () => {
        const selectedIndex = items.indexOf(selected);
        orderButtons.forEach((button, index) => { button.disabled = !items[selectedIndex + (index ? 1 : -1)]; });
      };
      items.forEach((project) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = project.title;
        const active = project === selected;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
        button.addEventListener('click', () => {
          if (project === selected) return;
          selected = project;
          selectedByRelationship.set(selectionKey, project.id);
          list.querySelectorAll('button').forEach((item) => {
            const itemActive = item === button;
            item.classList.toggle('is-active', itemActive);
            item.setAttribute('aria-pressed', String(itemActive));
          });
          updateOrderButtons();
          const nextPreview = createProjectCard(project, previewIndex);
          preview.replaceWith(nextPreview);
          preview = nextPreview;
        });
        list.append(button);
      });
      directory.append(heading, list);
      if (localEditor) {
        const order = document.createElement('div');
        order.className = 'directory-order';
        const label = document.createElement('span');
        label.textContent = '调整当前导览';
        orderButtons = [-1, 1].map((direction) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = direction < 0 ? '向前移动' : '向后移动';
          button.addEventListener('click', () => moveProject(selected, items, direction));
          order.append(button);
          return button;
        });
        order.prepend(label);
        const save = document.createElement('button');
        save.className = 'directory-save';
        save.type = 'button';
        save.textContent = '保存顺序';
        save.addEventListener('click', () => saveLayout(save));
        const status = document.createElement('p');
        status.className = 'layout-status';
        status.setAttribute('role', 'status');
        status.textContent = layoutDirty ? '尚未保存' : '仅本机可编辑';
        order.append(save, status);
        updateOrderButtons();
        directory.append(order);
      }
      content.push(directory, preview);
    });
  });
  track.replaceChildren(...content);
  chapterNav?.replaceChildren(...[...grouped].map(([group], index) => {
    const link = document.createElement('a');
    link.href = `#project-group-${index + 1}`;
    link.textContent = group;
    return link;
  }));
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

async function loadUploadedProjects() {
  try {
    let response = await fetch('/api/photos');
    let staticFallback = false;
    if (!response.ok) {
      response = await fetch('data/photos.json');
      staticFallback = true;
    }
    if (!response.ok) return [];
    let items = await response.json();
    if (!Array.isArray(items)) return [];
    if (staticFallback) {
      items = items.map((item) => ({
        ...item,
        imageUrl: item.imageUrl?.replace(/^\/uploads\//, 'assets/uploads/'),
        images: (item.images || []).map((image) => ({ ...image, imageUrl: image.imageUrl?.replace(/^\/uploads\//, 'assets/uploads/') })),
      }));
    }
    return items;
  } catch (_) {
    return [];
  }
}

async function loadProjects() {
  try {
    let libraryResponse = await fetch('/api/portfolio');
    if (localHost && libraryResponse.ok) {
      localEditor = true;
      uploadOpen.hidden = false;
    }
    if (!libraryResponse.ok) {
      libraryResponse = await fetch('data/portfolio.json');
    }
    const uploaded = await loadUploadedProjects();
    const library = libraryResponse.ok ? await libraryResponse.json() : [];
    appendProjects(Array.isArray(library) ? library : [], false);
    appendProjects(uploaded, true);
    const featuredGroups = new Set();
    projects.forEach((project) => {
      const key = `${project.group}/${project.relationship}`;
      project.featured = !featuredGroups.has(key);
      featuredGroups.add(key);
    });
    renderProjects();
  } catch (_) {
    renderProjects();
  }
}

const introStage = document.querySelector('#intro-stage');
const introVideo = document.querySelector('#intro-video');
const introStatus = document.querySelector('#intro-status');
const siteContent = document.querySelector('#site-content');
let introFinished = false;

function endIntro() {
  if (introFinished || !introStage) return;
  introFinished = true;
  document.body.classList.remove('intro-active');
  document.body.classList.add('intro-exiting');
  introStage.classList.add('is-exiting');
  introStage.setAttribute('inert', '');
  introStage.setAttribute('aria-hidden', 'true');
  siteContent?.removeAttribute('inert');
  siteContent?.setAttribute('aria-hidden', 'false');
  if (introStatus) introStatus.textContent = '序章播放完毕，主页已显示';

  const exitDelay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 950;
  window.setTimeout(() => {
    introStage.classList.remove('is-exiting');
    introStage.classList.add('is-background');
    document.body.classList.remove('intro-exiting', 'intro-titled');
    document.body.classList.add('intro-complete');
  }, exitDelay);
}

function startIntro() {
  if (!introVideo) return;
  introVideo.muted = false;
  introVideo.play()
    .catch(() => {
      introVideo.muted = true;
      introVideo.play().catch(endIntro);
    });
}

startIntro();

introVideo?.addEventListener('timeupdate', () => {
  const duration = Number.isFinite(introVideo.duration) ? introVideo.duration : 5;
  const progress = Math.min(introVideo.currentTime / duration, 1);
  if (progress >= 0.46) document.body.classList.add('intro-titled');
});
introVideo?.addEventListener('ended', endIntro, { once: true });
introVideo?.addEventListener('error', endIntro, { once: true });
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
uploadOpen.addEventListener('click', () => uploadDialog.showModal());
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

loadProjects();
