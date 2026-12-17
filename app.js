const $ = id => document.getElementById(id);
const storageKey = 'inkwork.studio.v1';
const example = 'Dear future me,\n\nKeep making things with your hands. A little ink and a quiet moment can go a long way.\n\nTake your time. Leave room for good ideas.\n\nUntil next time,\nAlex';
const groups = {
  lowercase: Array.from('abcdefghijklmnopqrstuvwxyz'),
  uppercase: Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ'),
  numbers: Array.from('0123456789'),
  punctuation: Array.from('.,:;!?…-–—_()[]{}"“”\'‘’/\\@#&%+*=<>^~|`$€£¥°·•'),
  accents: Array.from('äöüßÄÖÜẞàâáãåæçéèêëíìîïñóòôõøœúùûýÿšžğłčřş'),
  custom: []
};
const defaults = { style: 'demo', size: 20, spacing: 2.15, letterSpacing: 0.24, wordSpacing: 0.68, variation: 45, color: '#263d72', paper: 'plain', format: 'a4', seed: 56 };
const allowedColors = Array.from($('ink-options').querySelectorAll('button'), button => button.dataset.color);
const drawCanvas = $('draw-canvas');
const drawContext = drawCanvas.getContext('2d');
const preview = $('preview-scroll');
const pageCanvas = $('page-canvas');
const handwritingFont = document.fonts.load('20px Kalam').catch(() => []);
let storageError = false;
let state = loadState();
let activeChar = 'a';
let activeGroup = 'lowercase';
let page = 0;
let zoom = null;
let documentLayout;
let renderFrame;
let saveTimer;
let toastTimer;
let isExporting = false;
const pendingDrawings = new Map();
let activePointer = null;
let profileSync;
let activatingArenaOwner = false;
let activatingOnlinePlayers = false;
let sqliteLibrary;
let chessLab;
let freefallWeb;
let kittTower;
const localTower = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) &&
  !location.pathname.startsWith('/practice/');
let privateTower;
let pendingTowerSession;
const towerEndpoint = 'https://inkwork.psacard.online/api/trading-tower';

function validCharacter(char) {
  return typeof char === 'string' && char.length <= 80 && !Ink.isWhitespace(char) &&
    !/[\u0000-\u001f\u007f]/u.test(char) && Ink.graphemes(char).length === 1;
}

function validateSamples(value) {
  const result = Object.create(null);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
  for (const [char, variants] of Object.entries(value).slice(0, 1000)) {
    if (!validCharacter(char) || !Array.isArray(variants)) continue;
    const saved = variants.slice(0, Ink.maxVariants).filter(variant => Array.isArray(variant) &&
      variant.length > 0 && variant.length <= 25 && variant.every(stroke =>
        Array.isArray(stroke) && stroke.length > 0 && stroke.length <= 500 && stroke.every(point =>
          Array.isArray(point) && (point.length === 2 || point.length === 3) && point.every(Number.isFinite) &&
          point[0] >= 0 && point[0] <= Ink.pad.width && point[1] >= 0 && point[1] <= Ink.pad.height &&
          (point.length === 2 || (point[2] >= 0 && point[2] <= 1)))));
    if (saved.length) result[char] = saved;
  }
  return result;
}

function loadState(snapshot) {
  let saved = {};
  try {
    const data = snapshot ?? JSON.parse(localStorage.getItem(storageKey) || '{}');
    if (data && typeof data === 'object') saved = data;
  } catch {
    storageError = true;
  }
  const options = { ...defaults };
  const savedOptions = saved.options || {};
  const sliderMap = [
    ['size', 'size'],
    ['spacing', 'spacing'],
    ['letter-spacing', 'letterSpacing'],
    ['word-spacing', 'wordSpacing'],
    ['variation', 'variation']
  ];
  for (const [elId, key] of sliderMap) {
    const control = $(elId);
    if (control && Number.isFinite(savedOptions[key])) {
      options[key] = Math.min(+control.max, Math.max(+control.min, savedOptions[key]));
    }
  }
  if (saved.layoutVersion !== 2) {
    // Migrate older cramped layouts to smaller, well-spaced handwriting defaults.
    options.size = Number.isFinite(savedOptions.size) ? Math.min(26, Math.max(15, Math.round(savedOptions.size * 0.62))) : defaults.size;
    options.spacing = Math.max(defaults.spacing, options.spacing);
    options.letterSpacing = defaults.letterSpacing;
    options.wordSpacing = defaults.wordSpacing;
  }
  if (['demo', 'personal'].includes(savedOptions.style)) options.style = savedOptions.style;
  if (allowedColors.includes(savedOptions.color)) options.color = savedOptions.color;
  if (['grid', 'plain'].includes(savedOptions.paper) || (saved.paperVersion === 2 && savedOptions.paper === 'ruled')) {
    options.paper = savedOptions.paper;
  }
  if (Object.hasOwn(Ink.formats, savedOptions.format)) options.format = savedOptions.format;
  if (Number.isInteger(savedOptions.seed)) options.seed = savedOptions.seed >>> 0;
  return {
    draft: typeof saved.draft === 'string' ? saved.draft.slice(0, 30000) : example,
    options,
    samples: validateSamples(saved.samples),
    custom: Array.isArray(saved.custom) ? [...new Set(saved.custom.filter(validCharacter))].slice(0, 350) : [],
    paperVersion: 2,
    layoutVersion: 2
  };
}

function showSaveStatus() {
  const status = $('save-status');
  status.toggleAttribute('data-error', storageError);
  status.querySelector('span').textContent = storageError ? 'Local saving unavailable' : 'Saved on this device';
}

function persist() {
  clearTimeout(saveTimer);
  saveTimer = null;
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    storageError = false;
  } catch {
    storageError = true;
  }
  showSaveStatus();
}

function persistSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 220);
}

function notify(message, duration = 3100) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  if (duration) toastTimer = setTimeout(() => { $('toast').hidden = true; }, duration);
}

function refreshControls() {
  const { options } = state;
  $('font-style').value = options.style;
  $('paper-format').value = options.format;
  for (const [elId, key] of [['size', 'size'], ['spacing', 'spacing'], ['letter-spacing', 'letterSpacing'], ['word-spacing', 'wordSpacing'], ['variation', 'variation']]) {
    const control = $(elId);
    if (!control) continue;
    control.value = options[key];
    control.style.setProperty('--progress', (100 * (control.value - control.min) / (control.max - control.min)) + '%');
  }
  $('size-output').value = options.size + ' px';
  $('spacing-output').value = options.spacing.toFixed(2) + '×';
  $('letter-spacing-output').value = options.letterSpacing.toFixed(2) + '×';
  $('word-spacing-output').value = options.wordSpacing.toFixed(2) + '×';
  $('variation-output').value = options.variation + '%';
  for (const button of $('ink-options').querySelectorAll('button')) button.setAttribute('aria-pressed', button.dataset.color === options.color);
  for (const button of $('paper-options').querySelectorAll('button')) button.setAttribute('aria-pressed', button.dataset.paper === options.paper);
  const trained = Object.keys(state.samples).length;
  $('train-label').textContent = trained ? 'Edit my handwriting' : 'Train my handwriting';
  $('char-count').textContent = Ink.graphemes(state.draft).length.toLocaleString() + ' characters';
}

function changed(resetPage = false) {
  if (resetPage) page = 0;
  documentLayout = null;
  persistSoon();
  refreshControls();
  updatePreview();
}

function getLayout() {
  if (!documentLayout) documentLayout = Ink.layout(state.draft, { ...state.options }, state.samples);
  return documentLayout;
}

function fitScale(format) {
  const holder = getComputedStyle($('paper-holder'));
  const availableWidth = preview.clientWidth - parseFloat(holder.paddingLeft) - parseFloat(holder.paddingRight) - 2;
  const availableHeight = preview.clientHeight - parseFloat(holder.paddingTop) - parseFloat(holder.paddingBottom) - 2;
  return Math.max(.12, Math.min(1, availableWidth / format.width, availableHeight / format.height));
}

function updatePreview() {
  if ($('workspace').hidden || renderFrame) return;
  renderFrame = requestAnimationFrame(() => {
    renderFrame = null;
    if ($('workspace').hidden) return;
    const layout = getLayout();
    page = Math.min(page, layout.pages.length - 1);
    const scale = zoom ?? fitScale(layout.format);
    const viewWidth = Math.floor(layout.format.width * scale);
    const viewHeight = Math.floor(layout.format.height * scale);
    const density = Math.min(3, window.devicePixelRatio || 1);
    pageCanvas.style.width = viewWidth + 'px';
    pageCanvas.style.height = viewHeight + 'px';
    Ink.render(pageCanvas, layout, page, {
      width: Math.round(viewWidth * density),
      height: Math.round(viewHeight * density)
    });
    pageCanvas.setAttribute('aria-label', 'Handwriting preview, page ' + (page + 1) + ' of ' + layout.pages.length);
    $('previous-page').disabled = page === 0;
    $('next-page').disabled = page + 1 >= layout.pages.length;
    $('page-number').textContent = 'Page ' + (page + 1) + ' of ' + layout.pages.length;
    $('zoom-value').textContent = zoom === null ? 'Fit' : Math.round(100 * zoom) + '%';
    $('zoom-in').disabled = scale >= 2.5;
    $('zoom-out').disabled = scale <= .15;
    $('paper-dimensions').textContent = layout.format.label;
    $('coverage-note').toggleAttribute('data-missing', !!layout.missing.size);
    $('coverage-note').lastElementChild.textContent = layout.missing.size
      ? 'Demo ink for ' + layout.missing.size + ' untrained ' + (layout.missing.size === 1 ? 'character' : 'characters')
      : 'Live preview';
  });
}

function route() {
  const h = location.hash || '';
  const showBuiltInTower = localTower && h === '#trading-tower' && !!kittTower;
  const showPrivateTower = !showBuiltInTower && !!privateTower && ['#trading-tower', '#private-tower'].includes(h);
  const mode = showBuiltInTower ? 'kitt-tower' : showPrivateTower ? 'tower' : h.startsWith('#samples') ? 'samples' : h.startsWith('#chess') ? 'chess' : h.startsWith('#freefall') ? 'freefall' : h.startsWith('#assist') ? 'assist' : 'workspace';
  if (privateTower) {
    privateTower.panel.hidden = !showPrivateTower;
    if (showPrivateTower) {
      privateTower.tab.setAttribute('aria-current', 'page');
      privateTower.view.load();
    } else {
      privateTower.tab.removeAttribute('aria-current');
    }
  }
  const training = mode === 'samples';
  const isChess = mode === 'chess';
  const isFreefall = mode === 'freefall';
  const isAssist = mode === 'assist';
  const isTower = mode === 'kitt-tower';
  $('samples').hidden = !training;
  $('workspace').hidden = mode !== 'workspace';
  $('chess').hidden = !isChess;
  if ($('freefall')) $('freefall').hidden = !isFreefall;
  if ($('assist')) $('assist').hidden = !isAssist;
  if ($('trading-tower')) $('trading-tower').hidden = !isTower;
  if (!isChess) chessLab?.hide();
  if (!isFreefall) freefallWeb?.hide();
  if (!isTower) kittTower?.hide();
  $('export-wrap').style.visibility = mode === 'workspace' ? '' : 'hidden';
  closeExport();
  $('workspace-tab').toggleAttribute('aria-current', mode === 'workspace');
  $('samples-tab').toggleAttribute('aria-current', training);
  $('chess-tab').toggleAttribute('aria-current', isChess);
  if ($('freefall-tab')) $('freefall-tab').toggleAttribute('aria-current', isFreefall);
  if ($('assist-tab')) $('assist-tab').toggleAttribute('aria-current', isAssist);
  if ($('tower-tab')) $('tower-tab').toggleAttribute('aria-current', isTower);
  if (!showPrivateTower) $(isTower ? 'tower-tab' : isAssist ? 'assist-tab' : isFreefall ? 'freefall-tab' : isChess ? 'chess-tab' : training ? 'samples-tab' : 'workspace-tab').setAttribute('aria-current', 'page');
  if (training) {
    const available = characters();
    if (!available.includes(activeChar)) activeChar = available[0] || '';
    refreshTraining();
  } else if (isChess) {
    chessLab?.mount();
    chessLab?.show();
    chessLab?._syncRoomFromHash();
  } else if (isFreefall) {
    freefallWeb?.mount();
    freefallWeb?.show();
  } else if (isTower) {
    kittTower?.mount();
    kittTower?.show();
  } else if (isAssist) {
    const frame = $('assist-frame');
    if (frame && !frame.getAttribute('src')) frame.setAttribute('src', frame.dataset.src || 'assist/index.html');
  } else if (!showPrivateTower) {
    refreshControls();
    updatePreview();
  }
  window.scrollTo(0, 0);
}

function zoomBy(multiplier) {
  const scale = zoom ?? fitScale(getLayout().format);
  zoom = Math.min(2.5, Math.max(.15, Math.round(scale * multiplier * 100) / 100));
  updatePreview();
}

function showPage(offset) {
  page = Math.max(0, Math.min(page + offset, getLayout().pages.length - 1));
  preview.scrollTo(0, 0);
  updatePreview();
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function closeExport() {
  $('export-options').hidden = true;
  $('export-button').setAttribute('aria-expanded', 'false');
}

async function exportPage(type) {
  if (isExporting) return;
  closeExport();
  isExporting = true;
  $('export-button').disabled = true;
  await handwritingFont;
  const layout = getLayout();
  const currentPage = Math.min(page, layout.pages.length - 1);
  const title = layout.draft.trim().split(/\s+/u).slice(0, 5).join(' ')
    .normalize('NFKD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 45).toLowerCase();
  const basename = 'inkwork' + (title ? '-' + title : '');
  try {
    if (type === 'png') {
      notify('Preparing your image…', 0);
      download(await Ink.png(layout, currentPage), basename + '-page-' + (currentPage + 1) + '.png');
      notify('PNG ready. You can insert it in OneNote as a picture.');
    } else {
      const blob = await Ink.pdf(layout, (index, total) => notify('Preparing PDF · page ' + index + ' of ' + total, 0));
      download(blob, basename + '.pdf');
      notify('PDF ready · ' + layout.pages.length + (layout.pages.length === 1 ? ' page' : ' pages'));
    }
  } catch (error) {
    console.error(error);
    notify('Export failed. Try exporting the page again.', 5000);
  } finally {
    isExporting = false;
    $('export-button').disabled = false;
  }
}

function characters() {
  if (activeGroup === 'custom') return state.custom;
  if (activeGroup === 'draft') return [...new Set(Ink.graphemes(state.draft.normalize('NFC')).filter(validCharacter))];
  return groups[activeGroup];
}

function currentDrawing() {
  return pendingDrawings.get(activeChar) ?? [];
}

function practiceGuides() {
  const { width, height, top, middle, baseline, bottom } = Ink.pad;
  const ctx = drawContext;
  ctx.setTransform(drawCanvas.width / width, 0, 0, drawCanvas.height / height, 0, 0);
  ctx.clearRect(0, 0, width, height);
  for (const y of [top, middle, baseline, bottom]) {
    const main = y === baseline;
    ctx.beginPath();
    ctx.strokeStyle = main ? '#a9b5df' : '#dce2f3';
    ctx.lineWidth = main ? 1.2 : 1;
    ctx.setLineDash(main ? [] : [4, 5]);
    ctx.moveTo(15, y);
    ctx.lineTo(width - 15, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.fillStyle = '#59699a';
  ctx.font = '10px "Segoe UI", sans-serif';
  const canvasWidth = drawCanvas.getBoundingClientRect().width;
  const clip = canvasWidth ? (canvasWidth - drawCanvas.parentElement.clientWidth) / canvasWidth * width / 2 : 0;
  ctx.fillText('BASELINE', 17 + Math.max(0, clip), baseline + 14);
  const strokes = currentDrawing();
  if (!strokes.length && activeChar) {
    ctx.fillStyle = '#e2e6f4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = Ink.font(120);
    ctx.fillText(activeChar, width / 2, baseline);
    ctx.textAlign = 'start';
  }
  ctx.fillStyle = ctx.strokeStyle = '#293f76';
  Ink.strokeSample(ctx, strokes);
  const count = state.samples[activeChar]?.length ?? 0;
  $('undo').disabled = !$('draw-canvas').dataset.ready || !strokes.length || activePointer !== null;
  $('clear').disabled = $('undo').disabled;
  $('save-sample').disabled = $('undo').disabled || count >= Ink.maxVariants;
}

function svgIcon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const use = document.createElementNS(ns, 'use');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}

function refreshTraining() {
  const available = characters();
  $('char-group').value = activeGroup;
  $('draw-char').textContent = activeChar || 'a character';
  $('draw-canvas').dataset.ready = activeChar ? 'true' : '';
  $('draw-canvas').setAttribute('aria-label', activeChar ? 'Draw the character ' + activeChar : 'Handwriting practice pad');
  $('previous-char').disabled = $('next-char').disabled = available.length < 2;
  $('trained-count').textContent = Object.keys(state.samples).length;
  $('save-profile').disabled = !Object.keys(state.samples).length;
  const alphabet = $('alphabet');
  const lostFocus = alphabet.contains(document.activeElement);
  alphabet.replaceChildren();
  if (!available.length) {
    const empty = document.createElement('p');
    empty.textContent = activeGroup === 'draft' ? 'Add text in the workspace to see its characters here.' : 'Add a character below to start.';
    alphabet.append(empty);
  }
  for (const char of available) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = char;
    const count = state.samples[char]?.length ?? 0;
    button.title = char + ' · ' + count + (count === 1 ? ' sample' : ' samples');
    button.setAttribute('aria-pressed', char === activeChar);
    button.toggleAttribute('data-trained', !!count);
    button.addEventListener('click', () => selectCharacter(char));
    alphabet.append(button);
    if (lostFocus && char === activeChar) button.focus({ preventScroll: true });
  }
  refreshVariants();
  practiceGuides();
}

function refreshVariants() {
  const variants = state.samples[activeChar] ?? [];
  $('sample-count').textContent = variants.length + ' saved' + (variants.length === Ink.maxVariants ? ' · limit reached' : '');
  const list = $('variant-list');
  list.replaceChildren();
  if (!variants.length) {
    const empty = document.createElement('p');
    empty.textContent = 'Draw a character above and save your first sample.';
    list.append(empty);
  }
  for (const [index, strokes] of variants.entries()) {
    const card = document.createElement('div');
    card.className = 'variant';
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 108;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Sample ' + (index + 1) + ' for ' + activeChar);
    const ctx = canvas.getContext('2d');
    const shape = Ink.bounds(strokes);
    const scale = Math.min(.38, 112 / Math.max(shape.right - shape.left, 1));
    ctx.strokeStyle = ctx.fillStyle = '#293f76';
    ctx.translate(80 - (shape.left + shape.right) * scale / 2, 73 - Ink.pad.baseline * scale);
    ctx.scale(scale, scale);
    Ink.strokeSample(ctx, strokes);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'icon-button';
    remove.title = 'Delete sample ' + (index + 1);
    remove.setAttribute('aria-label', remove.title);
    remove.append(svgIcon('trash'));
    remove.addEventListener('click', () => {
      if (!confirm('Delete this handwriting sample?')) return;
      variants.splice(index, 1);
      if (!variants.length) delete state.samples[activeChar];
      documentLayout = null;
      persist();
      profileSync.changed();
      refreshTraining();
      requestAnimationFrame(() => $('save-sample').disabled ? $('char-group').focus() : $('save-sample').focus());
    });
    card.append(canvas, remove);
    list.append(card);
  }
}

function selectCharacter(char) {
  if (activePointer !== null) return;
  activeChar = char;
  refreshTraining();
}

function stepCharacter(direction) {
  const available = characters();
  const index = available.indexOf(activeChar);
  selectCharacter(available[(index + direction + available.length) % available.length]);
}

function addCharacters(event) {
  event.preventDefault();
  const input = $('custom-characters');
  const added = [...new Set(Ink.graphemes(input.value.normalize('NFC')).filter(validCharacter))];
  if (!added.length || activePointer !== null) return;
  state.custom = [...new Set([...state.custom, ...added])].slice(0, 350);
  const selected = added.find(char => state.custom.includes(char));
  if (!selected) {
    notify('The custom character list is full.');
    return;
  }
  activeGroup = 'custom';
  input.value = '';
  selectCharacter(selected);
  persist();
  profileSync.changed();
}

function pointerPoint(event) {
  const rect = drawCanvas.getBoundingClientRect();
  const { width, height } = Ink.pad;
  const x = Math.max(0, Math.min(width, (event.clientX - rect.left) * width / rect.width));
  const y = Math.max(0, Math.min(height, (event.clientY - rect.top) * height / rect.height));
  const point = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  if (event.pointerType === 'pen' && event.pressure > 0) point.push(Math.round(event.pressure * 100) / 100);
  return point;
}

function movePointer(event) {
  if (event.pointerId !== activePointer) return;
  const stroke = currentDrawing().at(-1);
  const next = pointerPoint(event);
  const last = stroke.at(-1);
  if (stroke.length < 500 && Math.hypot(next[0] - last[0], next[1] - last[1]) >= 1.3) stroke.push(next);
}

function saveSample() {
  const strokes = currentDrawing();
  if (!activeChar || !strokes.length || activePointer !== null) return;
  const variants = state.samples[activeChar] ??= [];
  if (variants.length >= Ink.maxVariants) return;
  variants.push(strokes);
  pendingDrawings.delete(activeChar);
  state.options.style = 'personal';
  documentLayout = null;
  persist();
  profileSync.changed();
  refreshTraining();
  notify(storageError ? 'Sample captured. Back up your samples to keep it.' : 'Saved sample ' + variants.length + ' for “' + activeChar + '”.');
}

async function importProfile(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 25 * 1024 * 1024) throw new Error('File is too large');
    const data = JSON.parse(await file.text());
    if (data.version !== 1 || data.type !== 'inkwork-profile') throw new Error('Unrecognized profile');
    const incoming = validateSamples(data.samples);
    if (!Object.keys(incoming).length) throw new Error('No usable samples');
    let imported = 0;
    for (const [char, variants] of Object.entries(incoming)) {
      const current = state.samples[char] ??= [];
      const existing = new Set(current.map(variant => JSON.stringify(variant)));
      for (const variant of variants) {
        const key = JSON.stringify(variant);
        if (current.length >= Ink.maxVariants || existing.has(key)) continue;
        current.push(variant);
        existing.add(key);
        imported++;
      }
    }
    const knownCharacters = new Set(Object.entries(groups).filter(([name]) => name !== 'custom').flatMap(([, chars]) => chars));
    const extraCharacters = Array.isArray(data.custom) ? data.custom.filter(validCharacter) : [];
    state.custom = [...new Set([...state.custom, ...extraCharacters, ...Object.keys(incoming).filter(char => !knownCharacters.has(char))])].slice(0, 350);
    state.options.style = 'personal';
    documentLayout = null;
    persist();
    profileSync.changed();
    refreshTraining();
    notify(imported ? 'Imported ' + imported + (imported === 1 ? ' handwriting sample.' : ' handwriting samples.') : 'No additional samples were added.');
    if (storageError) notify('Samples imported for this session. Local saving is unavailable.', 5000);
  } catch {
    notify('Choose an Inkwork backup JSON file with saved samples.', 4800);
  }
}

function showSyncStatus({ connected, linked, message, pending, failure, account, arenaSession, playerSession }) {
  const notice = $('sync-status');
  notice.hidden = !connected && !failure;
  notice.textContent = message;
  notice.toggleAttribute('data-error', !!failure);
  $('device-sync').toggleAttribute('data-linked', linked);
  $('device-sync').title = connected ? message : 'Device sync';
  $('sync-setup').hidden = connected;
  $('sync-connected').hidden = !connected;
  if (arenaSession) activatingArenaOwner = false;
  if (playerSession) activatingOnlinePlayers = false;
  $('sync-account-form').hidden = !!account && !activatingArenaOwner && !activatingOnlinePlayers;
  $('arena-owner-activate').hidden = account !== 'jameshimself' || !!arenaSession || activatingArenaOwner;
  $('sync-account-label').hidden = !account;
  $('sync-account-label').textContent = account ? 'Signed in as ' + (account === 'jameshimself' ? 'JamesHimself' : account) : '';
  $('sync-pair-actions').hidden = !linked;
  $('sync-now').disabled = !!pending;
  $('open-synced').hidden = location.protocol !== 'file:';
}

async function towerRequest(session, query, body) {
  const headers = { Authorization: 'Bearer ' + session };
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(towerEndpoint + query, {
    method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body),
    cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(15000)
  });
  const result = query === '?client' && response.ok ? await response.text() : await response.json();
  if (!response.ok) throw new Error(result.error || 'unavailable');
  return result;
}

async function refreshPrivateTower() {
  const session = profileSync?.arenaSession();
  if (privateTower && privateTower.session !== session) {
    privateTower.tab.remove();
    privateTower.panel.remove();
    privateTower = null;
    route();
  }
  if (!session || privateTower || pendingTowerSession === session) return;
  pendingTowerSession = session;
  let moduleUrl;
  try {
    const client = await towerRequest(session, '?client');
    moduleUrl = URL.createObjectURL(new Blob([client], { type: 'text/javascript' }));
    const module = await import(moduleUrl);
    if (profileSync.arenaSession() !== session || privateTower) return;
    const tab = document.createElement('a');
    tab.href = '#private-tower';
    tab.textContent = module.title + ' (Cloud)';
    const panel = document.createElement('section');
    panel.hidden = true;
    panel.setAttribute('aria-label', module.title);
    const view = module.mount(panel, {
      request(query, body) {
        if (profileSync.arenaSession() !== session) {
          refreshPrivateTower();
          throw new Error('not_found');
        }
        return towerRequest(session, query, body);
      },
      backup: () => chessLab._downloadFullBackup(true)
    });
    $('chess-tab').after(tab);
    $('chess').after(panel);
    privateTower = { tab, panel, view, session };
    if (['#trading-tower', '#private-tower'].includes(location.hash)) route();
  } catch {
    // This workspace is only linked when the server confirms the owner session.
  } finally {
    if (moduleUrl) URL.revokeObjectURL(moduleUrl);
    if (pendingTowerSession === session) pendingTowerSession = null;
  }
}

async function readTowerBackup() {
  const session = profileSync.arenaSession();
  if (!session) return null;
  const rows = [];
  let cursor = 0;
  let desktopResearch;
  do {
    const page = await towerRequest(session, '?backup=1&after=' + cursor);
    desktopResearch ||= page.desktopResearch;
    rows.push(...page.rows);
    cursor = page.cursor;
  } while (cursor);
  return { rows, desktopResearch };
}

async function readOnlineChessBackup() {
  const account = profileSync.playerSession();
  if (!account) return null;
  const onlineChess = { games: [], friends: [] };
  let cursor = '';
  do {
    const query = new URLSearchParams({ backup: '1', cursor });
    const response = await fetch('https://inkwork.psacard.online/api/players?' + query, {
      headers: { Authorization: 'Bearer ' + account }, cache: 'no-store', signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('Online chess archive unavailable.');
    const page = await response.json();
    onlineChess.games.push(...page.games);
    if (page.friends) onlineChess.friends = page.friends;
    cursor = page.cursor;
  } while (cursor);
  return onlineChess;
}

async function readSiteBackup(requireTower) {
  const handwritingStudio = structuredClone(state);
  const [chess, tower, freefall, phones] = await Promise.allSettled([
    readOnlineChessBackup(), readTowerBackup(), window.FreefallArchive.read(),
    window.InkworkPhoneFleet.backup(profileSync.arenaSession())
  ]);
  const omitted = [];
  if (chess.status === 'rejected') omitted.push('Online chess');
  if (tower.status === 'rejected') omitted.push('Trading Tower');
  if (freefall.status === 'rejected') omitted.push('Freefall conversation');
  if (phones.status === 'rejected') omitted.push('Phone history');
  if (requireTower && !tower.value) throw new Error('Could not include your private Tower records. Please retry.');
  return { handwritingStudio, onlineChess: chess.value, tradingTower: tower.value,
    freefallHistory: freefall.value, phoneFleet: phones.value, backupInfo: { omitted } };
}

function restoreBackupHandwriting(snapshot) {
  state = loadState(snapshot);
  $('draft').value = state.draft;
  page = 0;
  documentLayout = null;
  persist();
  refreshControls();
  updatePreview();
  profileSync.changed();
}

function loadSQLite() {
  if (!sqliteLibrary) {
    sqliteLibrary = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'sql-asm.js';
      script.addEventListener('load', () => resolve(initSqlJs()), { once: true });
      script.addEventListener('error', () => reject(new Error('Could not load SQLite.')), { once: true });
      document.head.append(script);
    }).catch(error => {
      sqliteLibrary = null;
      throw error;
    });
  }
  return sqliteLibrary;
}

async function exportDatabase() {
  const button = $('download-database');
  button.disabled = true;
  let database;
  try {
    const SQL = await loadSQLite();
    database = new SQL.Database();
    database.run(`CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE handwriting_samples (
        character TEXT NOT NULL, variant INTEGER NOT NULL, strokes_json TEXT NOT NULL,
        PRIMARY KEY(character, variant)
      );
      CREATE TABLE custom_characters (character TEXT PRIMARY KEY);
      INSERT INTO metadata VALUES ('format', 'inkwork-handwriting'), ('version', '1');`);
    database.run('BEGIN');
    for (const [char, variants] of Object.entries(state.samples)) {
      for (const [index, strokes] of variants.entries()) {
        database.run('INSERT INTO handwriting_samples VALUES (?, ?, ?)', [char, index + 1, JSON.stringify(strokes)]);
      }
    }
    for (const char of state.custom) database.run('INSERT INTO custom_characters VALUES (?)', [char]);
    database.run('COMMIT');
    download(new Blob([database.export()], { type: 'application/vnd.sqlite3' }), 'inkwork-handwriting.sqlite');
    notify('Handwriting database downloaded.');
  } catch {
    notify('Could not download the SQLite database. Try again.');
  } finally {
    database?.close();
    button.disabled = false;
  }
}

function syncError(message) {
  const notice = $('sync-status');
  notice.hidden = false;
  notice.textContent = message;
  notice.setAttribute('data-error', '');
}

function connectSyncLink(input) {
  if (profileSync.hasDifferentKey(input) && !confirm('Connect to a different Inkwork profile and merge your saved samples into it?')) return;
  try {
    profileSync.link(input);
    $('pairing-input').value = '';
  } catch (error) {
    syncError(error.message);
  }
}

function hidePairingDetails() {
  $('sync-qr-panel').hidden = true;
  $('sync-qr-image').removeAttribute('src');
  $('sync-copy-field').value = '';
  $('sync-copy-field').hidden = true;
}

function initializeSync() {
  profileSync = InkSync.connect({
    readProfile: () => structuredClone({ samples: state.samples, custom: state.custom }),
    cleanProfile: incoming => ({
      samples: validateSamples(incoming?.samples),
      custom: Array.isArray(incoming?.custom) ? incoming.custom.filter(validCharacter).slice(0, 350) : []
    }),
    applyProfile(profile) {
      const hadSamples = Object.keys(state.samples).length > 0;
      state.samples = profile.samples;
      state.custom = profile.custom;
      if (!hadSamples && Object.keys(state.samples).length) state.options.style = 'personal';
      documentLayout = null;
      persist();
      refreshControls();
      if (!$('samples').hidden) refreshTraining();
      updatePreview();
    },
    status: showSyncStatus
  });
  const join = new URLSearchParams(location.hash.slice(1)).get('sync');
  if (join) {
    history.replaceState(null, '', location.href.split('#')[0] + '#workspace');
    $('sync-dialog').showModal();
    connectSyncLink(join);
  }
}

$('draft').value = state.draft;
showSaveStatus();
refreshControls();

for (const link of document.querySelectorAll('a[href^="#"]')) {
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    if (link.id === 'use-handwriting') {
      state.options.style = 'personal';
      changed();
    }
    const target = link.getAttribute('href');
    if (location.hash !== target) history.pushState(null, '', target);
    route();
  });
}
window.addEventListener('hashchange', route);
window.addEventListener('pagehide', () => { if (saveTimer) persist(); });
new ResizeObserver(updatePreview).observe(preview);
new ResizeObserver(() => { if (!$('samples').hidden) practiceGuides(); }).observe(drawCanvas.parentElement);

$('draft').addEventListener('input', () => {
  state.draft = $('draft').value;
  changed();
});
$('reset-text').addEventListener('click', () => {
  if (state.draft && state.draft !== example && !confirm('Replace your current text with the example?')) return;
  $('draft').value = state.draft = example;
  changed(true);
});
for (const [id, option] of [['font-style', 'style'], ['paper-format', 'format'], ['size', 'size'], ['spacing', 'spacing'], ['letter-spacing', 'letterSpacing'], ['word-spacing', 'wordSpacing'], ['variation', 'variation']]) {
  const control = $(id);
  control.addEventListener('input', () => {
    state.options[option] = control.type === 'range' ? Number(control.value) : control.value;
    changed();
  });
}
for (const [id, option] of [['ink-options', 'color'], ['paper-options', 'paper']]) {
  $(id).addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    state.options[option] = button.dataset[option];
    changed();
  });
}

$('shuffle').addEventListener('click', () => {
  if (!state.options.variation) {
    notify('Increase Natural variation to shuffle the handwriting.');
    return;
  }
  state.options.seed = crypto.getRandomValues(new Uint32Array(1))[0];
  changed();
});
$('zoom-in').addEventListener('click', () => zoomBy(1.25));
$('zoom-out').addEventListener('click', () => zoomBy(.8));
$('zoom-fit').addEventListener('click', () => { zoom = null; updatePreview(); });
$('previous-page').addEventListener('click', () => showPage(-1));
$('next-page').addEventListener('click', () => showPage(1));

$('export-button').addEventListener('click', () => {
  const menu = $('export-options');
  menu.hidden = !menu.hidden;
  $('export-button').setAttribute('aria-expanded', !menu.hidden);
  if (!menu.hidden) $('export-png').focus();
});
document.addEventListener('click', event => { if (!$('export-wrap').contains(event.target)) closeExport(); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('export-options').hidden) {
    closeExport();
    $('export-button').focus();
  }
});
$('export-png').addEventListener('click', () => exportPage('png'));
$('export-pdf').addEventListener('click', () => exportPage('pdf'));

$('char-group').addEventListener('change', () => {
  if (activePointer !== null) {
    $('char-group').value = activeGroup;
    return;
  }
  activeGroup = $('char-group').value;
  selectCharacter(characters()[0] || '');
});
$('add-characters').addEventListener('submit', addCharacters);
$('previous-char').addEventListener('click', () => stepCharacter(-1));
$('next-char').addEventListener('click', () => stepCharacter(1));
drawCanvas.addEventListener('pointerdown', event => {
  if (!activeChar || activePointer !== null || event.button !== 0) return;
  event.preventDefault();
  const strokes = currentDrawing();
  if (strokes.length >= 25) return;
  activePointer = event.pointerId;
  drawCanvas.setPointerCapture(activePointer);
  strokes.push([pointerPoint(event)]);
  pendingDrawings.set(activeChar, strokes);
  practiceGuides();
});
drawCanvas.addEventListener('pointermove', event => {
  if (event.pointerId !== activePointer) return;
  for (const movement of event.getCoalescedEvents?.() || []) movePointer(movement);
  movePointer(event);
  practiceGuides();
});
drawCanvas.addEventListener('pointerup', event => {
  if (event.pointerId !== activePointer) return;
  movePointer(event);
  activePointer = null;
  practiceGuides();
});
drawCanvas.addEventListener('lostpointercapture', event => {
  if (event.pointerId !== activePointer) return;
  activePointer = null;
  practiceGuides();
});
$('undo').addEventListener('click', () => { currentDrawing().pop(); practiceGuides(); });
$('clear').addEventListener('click', () => { pendingDrawings.delete(activeChar); practiceGuides(); });
$('save-sample').addEventListener('click', saveSample);
$('save-profile').addEventListener('click', () => {
  const profile = { version: 1, type: 'inkwork-profile', samples: state.samples, custom: state.custom };
  download(new Blob([JSON.stringify(profile)], { type: 'application/json' }), 'inkwork-handwriting.json');
});
$('load-profile').addEventListener('click', () => $('profile-file').click());
$('profile-file').addEventListener('change', importProfile);
$('download-database').addEventListener('click', exportDatabase);

$('device-sync').addEventListener('click', () => $('sync-dialog').showModal());
$('close-sync').addEventListener('click', () => $('sync-dialog').close());
$('sync-dialog').addEventListener('close', hidePairingDetails);
$('account-username').addEventListener('input', () => {
  const owner = $('account-username').value.trim().toLowerCase() === 'jameshimself';
  $('arena-owner-code').hidden = $('arena-owner-code-label').hidden = !owner;
});
$('arena-owner-activate').addEventListener('click', () => {
  activatingArenaOwner = true;
  $('arena-owner-activate').hidden = true;
  $('sync-account-form').hidden = false;
  $('account-username').value = 'JamesHimself';
  $('account-username').dispatchEvent(new Event('input'));
  $('account-password').focus();
});
$('enable-sync').addEventListener('click', () => {
  try {
    if (!crypto.subtle) throw new Error('Open Inkwork in a modern browser to enable sync.');
    profileSync.start();
  } catch (error) {
    syncError(error.message);
  }
});
$('link-device').addEventListener('submit', event => {
  event.preventDefault();
  connectSyncLink($('pairing-input').value);
});
$('sync-account-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const buttons = [...form.querySelectorAll('button')];
  const username = $('account-username').value;
  const password = $('account-password').value;
  const ownerCode = $('arena-owner-code').value.trim();
  const savePassword = $('account-save-password').checked;
  const create = event.submitter?.value === 'create';
  buttons.forEach(button => { button.disabled = true; });
  $('account-password').value = '';
  $('arena-owner-code').value = '';
  const notice = $('sync-status');
  notice.hidden = false;
  notice.removeAttribute('data-error');
  notice.textContent = create ? 'Creating your account…' : 'Signing in…';
  try {
    const account = await profileSync.useAccount(username, password, create, () =>
      confirm('Merge the handwriting saved on this device into this account?'), ownerCode);
    if (account && savePassword && location.protocol !== 'file:' && typeof PasswordCredential === 'function' && navigator.credentials?.store) {
      try { navigator.credentials.store(new PasswordCredential({ id: account, password })).catch(() => {}); } catch {}
    }
  } catch (error) {
    syncError(error instanceof TypeError || error.name === 'TimeoutError'
      ? 'Could not reach the account service.' : error.message);
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
});
$('show-sync-qr').addEventListener('click', () => {
  if (!$('sync-qr-panel').hidden) {
    hidePairingDetails();
    return;
  }
  const link = profileSync.linkUrl();
  if (!link) return;
  const code = qrcode(0, 'M');
  code.addData(link);
  code.make();
  $('sync-qr-image').src = code.createDataURL(5, 20);
  $('sync-qr-panel').hidden = false;
});
$('copy-sync').addEventListener('click', async () => {
  const link = profileSync.linkUrl();
  if (!link) return;
  try {
    await navigator.clipboard.writeText(link);
    $('sync-status').textContent = 'Private sync link copied';
  } catch {
    const field = $('sync-copy-field');
    field.value = link;
    field.hidden = false;
    field.select();
  }
});
$('open-synced').addEventListener('click', () => {
  const link = profileSync.linkUrl();
  if (link) {
    window.open(link, '_blank', 'noopener,noreferrer');
    $('sync-dialog').close();
  }
});
$('sync-now').addEventListener('click', () => profileSync.syncNow());
$('disconnect-sync').addEventListener('click', () => {
  if (!confirm('Stop syncing on this device? Your saved samples will stay in this browser.')) return;
  profileSync.disconnect();
  hidePairingDetails();
});

initializeSync();
if (window.ChessLabUI && $('chess')) {
  chessLab = new window.ChessLabUI($('chess'), {
    notify, loadSQLite, siteBackup: { read: readSiteBackup, restoreHandwriting: restoreBackupHandwriting,
      restoreFreefall: entries => window.FreefallArchive.restore(entries) },
    arenaSession: () => profileSync.arenaSession(),
    arenaSignIn: () => $('sync-dialog').showModal(),
    playerSession: () => profileSync.playerSession(),
    playerSignIn: () => {
      const account = profileSync.account();
      if (account && !profileSync.playerSession()) {
        activatingOnlinePlayers = true;
        $('sync-account-form').hidden = false;
        $('account-username').value = account === 'jameshimself' ? 'JamesHimself' : account;
        $('account-username').dispatchEvent(new Event('input'));
      }
      $('sync-dialog').showModal();
      if (activatingOnlinePlayers) $('account-password').focus();
    }
  });
}
if (localTower && $('trading-tower')) {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = 'trading-tower.css';
  document.head.append(css);
  const script = document.createElement('script');
  script.src = 'trading-tower.js';
  script.onload = () => {
    if (!window.KittTradingTowerUI) return;
    kittTower = new window.KittTradingTowerUI($('trading-tower'), { notify });
    window.InkworkTradingTower = kittTower;
    $('tower-tab').hidden = false;
    if (location.hash === '#trading-tower') route();
  };
  document.head.append(script);
}
if (window.InkworkFreefallUI && $('freefall')) {
  freefallWeb = new window.InkworkFreefallUI($('freefall'), {
    getChessLab: () => chessLab,
    ownerSession: () => profileSync.arenaSession(),
    ownerSignIn: () => $('sync-dialog').showModal(),
    downloadBackup: () => chessLab._downloadFullBackup(),
    voiceActive: active => { $('ff-stop-voice').hidden = !active; },
    async onStudioCommand(raw) {
      const low = String(raw || '').toLowerCase().trim();
      if (/\b(?:open|go to|show|switch to)\s+(?:trading|trading\s+tower|tower|kitt)\b/.test(low)) {
        if (!kittTower && !privateTower) return 'Sign in as the owner in Sync to open Trading Tower.';
        location.hash = kittTower ? '#trading-tower' : '#private-tower'; route(); return 'Opened Trading Tower.';
      }
      if (kittTower) {
        kittTower.mount();
        const tradeReply = await kittTower.runCommand(raw);
        if (tradeReply) return tradeReply;
      }
      if (/\b(?:open|go to|show|switch to)\s+(?:chess|chess lab)\b/.test(low)) {
        location.hash = '#chess'; route(); return 'Opened Chess Lab.';
      }
      if (/\b(?:open|go to|show|switch to)\s+(?:handwriting|workspace|studio)\b/.test(low)) {
        location.hash = '#workspace'; route(); return 'Opened Handwriting Studio.';
      }
      if (/\b(?:open|go to|show|switch to)\s+(?:samples|my handwriting|draw)\b/.test(low)) {
        location.hash = '#samples'; route(); return 'Opened My Handwriting training pad.';
      }
      if (/\b(?:open|go to|show|switch to)\s+(?:assist|board assist)\b/.test(low)) {
        location.hash = '#assist'; route(); return 'Opened Universal Board Assist.';
      }
      if (/\b(?:open|go to|show|switch to)\s+freefall\b/.test(low)) {
        location.hash = '#freefall'; route(); return 'Already in Freefall.';
      }
      if (/\b(?:open\s+sync|sync\s+device|device\s+sync)\b/.test(low)) {
        $('sync-dialog')?.showModal(); return 'Opened Device Sync.';
      }
      if (/\b(?:smaller|tiny|compact)\s*(?:writing|text|font)?\b/.test(low) || low.includes('make writing smaller')) {
        state.options.size = 18;
        state.options.spacing = Math.max(2.15, state.options.spacing);
        state.options.letterSpacing = Math.max(0.26, state.options.letterSpacing || 0.24);
        state.options.wordSpacing = Math.max(0.72, state.options.wordSpacing || 0.68);
        changed();
        return 'Set handwriting to smaller & wider spacing (18 px, 0.26× letter, 0.72× word).';
      }
      if (/\b(?:larger|bigger|big)\s*(?:writing|text|font)?\b/.test(low)) {
        state.options.size = Math.min(42, Math.max(24, state.options.size + 4));
        changed();
        return `Increased handwriting size to ${state.options.size} px.`;
      }
      if (/\bmore\s+spac(?:ing|ed)\b/.test(low)) {
        state.options.spacing = Math.min(3.0, +(state.options.spacing + 0.25).toFixed(2));
        state.options.letterSpacing = Math.min(0.65, +((state.options.letterSpacing || 0.24) + 0.06).toFixed(2));
        state.options.wordSpacing = Math.min(1.4, +((state.options.wordSpacing || 0.68) + 0.12).toFixed(2));
        changed();
        return 'Increased line, letter, and word spacing.';
      }
      if (/\bshuffle\b/.test(low)) {
        state.options.seed = ((state.options.seed || 1) + 1) % 100000;
        changed();
        return 'Shuffled handwriting variation.';
      }
      const sizeMatch = low.match(/\b(?:size|text size)\s+(\d{1,2})\b/);
      if (sizeMatch) {
        state.options.size = Math.max(11, Math.min(42, Number(sizeMatch[1])));
        changed();
        return `Set text size to ${state.options.size} px.`;
      }
      if (/\bblue\s+ink\b/.test(low)) { state.options.color = '#263d72'; changed(); return 'Switched to blue ink.'; }
      if (/\bblack\s+ink\b/.test(low)) { state.options.color = '#25272d'; changed(); return 'Switched to black ink.'; }
      if (/\b(?:violet|purple)\s+ink\b/.test(low)) { state.options.color = '#4f427a'; changed(); return 'Switched to violet ink.'; }
      if (/\bgreen\s+ink\b/.test(low)) { state.options.color = '#2e6556'; changed(); return 'Switched to green ink.'; }
      if (/\b(?:ruled|lined)\s+paper\b/.test(low)) { state.options.paper = 'ruled'; changed(); return 'Switched to ruled paper.'; }
      if (/\bgrid\s+paper\b/.test(low)) { state.options.paper = 'grid'; changed(); return 'Switched to grid paper.'; }
      if (/\b(?:plain|white|blank)\s+paper\b/.test(low)) { state.options.paper = 'plain'; changed(); return 'Switched to plain paper.'; }
      if (/\ba4\b/.test(low)) { state.options.format = 'a4'; changed(); return 'Switched to A4 paper.'; }
      if (/\b(?:letter|us\s+letter)\b/.test(low)) { state.options.format = 'letter'; changed(); return 'Switched to US Letter paper.'; }
      const writeMatch = raw.match(/^(?:write|type)\s+(.+)$/i);
      if (writeMatch) {
        $('draft').value = state.draft = writeMatch[1];
        changed(true);
        location.hash = '#workspace'; route();
        return 'Wrote text in Handwriting Studio.';
      }
      if (/\bexport\s+png\b/.test(low)) { exportPage('png'); return 'Exporting PNG…'; }
      if (/\bexport\s+pdf\b/.test(low)) { exportPage('pdf'); return 'Exporting PDF…'; }
      return null;
    }
  });
  window.InkworkFreefall = freefallWeb;
  $('ff-stop-voice').addEventListener('click', () => freefallWeb.stopVoice());
}
window.addEventListener('inkwork-arena-account', refreshPrivateTower);
window.addEventListener('focus', refreshPrivateTower);
refreshPrivateTower();
route();
handwritingFont.then(() => {
  documentLayout = null;
  if (!$('samples').hidden) practiceGuides();
  updatePreview();
});
