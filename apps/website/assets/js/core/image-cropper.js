(() => {
  'use strict';

  const SIZE = 480;
  const OUTPUT_SIZE = 640;
  const MAX_INPUT_SIZE = 8 * 1024 * 1024;
  let ui = null;
  let active = null;
  let drag = null;

  function ensureUI() {
    if (ui) return ui;
    const overlay = document.createElement('div');
    overlay.className = 'tico-image-cropper';
    overlay.hidden = true;
    overlay.innerHTML = [
      '<section class="tico-image-cropper__dialog" role="dialog" aria-modal="true" aria-labelledby="tico-crop-title" aria-describedby="tico-crop-help">',
      '  <header class="tico-image-cropper__header"><div><span class="tico-image-cropper__eyebrow">FOTO DE PERFIL</span><h2 id="tico-crop-title">Ajustar enquadramento</h2></div><button type="button" class="tico-image-cropper__close" data-crop-cancel aria-label="Cancelar recorte">&times;</button></header>',
      '  <p id="tico-crop-help" class="tico-image-cropper__help">Arraste a imagem para posicioná-la. Use o controle para ampliar ou reduzir.</p>',
      '  <canvas class="tico-image-cropper__canvas" width="480" height="480" aria-label="Pré-visualização do recorte. Arraste para reposicionar."></canvas>',
      '  <label class="tico-image-cropper__zoom"><span>Zoom</span><input type="range" min="1" max="4" step="0.01" value="1" aria-label="Zoom da foto" /><output>100%</output></label>',
      '  <footer class="tico-image-cropper__actions"><button type="button" class="tico-image-cropper__cancel" data-crop-cancel>Cancelar</button><button type="button" class="tico-image-cropper__confirm" data-crop-confirm>Usar esta foto</button></footer>',
      '</section>',
    ].join('');
    document.body.append(overlay);

    const canvas = overlay.querySelector('canvas');
    const zoom = overlay.querySelector('input[type="range"]');
    const output = overlay.querySelector('output');
    const confirm = overlay.querySelector('[data-crop-confirm]');
    const cancelButtons = [...overlay.querySelectorAll('[data-crop-cancel]')];
    ui = { overlay, dialog: overlay.querySelector('[role="dialog"]'), canvas, zoom, output, confirm, cancelButtons, context: canvas.getContext('2d') };

    zoom.addEventListener('input', () => {
      if (!active) return;
      active.zoom = Number(zoom.value);
      clampOffset();
      draw();
      output.value = Math.round(active.zoom * 100) + '%';
    });
    confirm.addEventListener('click', exportCrop);
    cancelButtons.forEach(button => button.addEventListener('click', () => finish(null)));
    overlay.addEventListener('click', event => {
      if (event.target === overlay) finish(null);
    });
    canvas.addEventListener('pointerdown', event => {
      if (!active) return;
      const rect = canvas.getBoundingClientRect();
      drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, offsetX: active.offsetX, offsetY: active.offsetY, scale: SIZE / rect.width };
      canvas.setPointerCapture?.(event.pointerId);
      canvas.classList.add('is-dragging');
    });
    canvas.addEventListener('pointermove', event => {
      if (!active || !drag || drag.pointerId !== event.pointerId) return;
      active.offsetX = drag.offsetX + (event.clientX - drag.x) * drag.scale;
      active.offsetY = drag.offsetY + (event.clientY - drag.y) * drag.scale;
      clampOffset();
      draw();
    });
    const stopDrag = event => {
      if (drag && drag.pointerId === event.pointerId) {
        drag = null;
        canvas.classList.remove('is-dragging');
      }
    };
    canvas.addEventListener('pointerup', stopDrag);
    canvas.addEventListener('pointercancel', stopDrag);
    document.addEventListener('keydown', handleKeydown);
    return ui;
  }

  function clampOffset() {
    if (!active) return;
    const scale = Math.max(SIZE / active.bitmap.width, SIZE / active.bitmap.height) * active.zoom;
    const width = active.bitmap.width * scale;
    const height = active.bitmap.height * scale;
    active.offsetX = Math.max(-(width - SIZE) / 2, Math.min((width - SIZE) / 2, active.offsetX));
    active.offsetY = Math.max(-(height - SIZE) / 2, Math.min((height - SIZE) / 2, active.offsetY));
  }

  function draw() {
    if (!active || !ui?.context) return;
    const { bitmap, zoom, offsetX, offsetY } = active;
    const scale = Math.max(SIZE / bitmap.width, SIZE / bitmap.height) * zoom;
    const width = bitmap.width * scale;
    const height = bitmap.height * scale;
    const context = ui.context;
    context.clearRect(0, 0, SIZE, SIZE);
    if (active.purpose !== 'sticker') {context.fillStyle = '#111';context.fillRect(0, 0, SIZE, SIZE);}
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, (SIZE - width) / 2 + offsetX, (SIZE - height) / 2 + offsetY, width, height);
  }

  function handleKeydown(event) {
    if (!active) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      finish(null);
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [ui.zoom, ...ui.cancelButtons, ui.confirm];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function finish(result) {
    if (!active) return;
    const current = active;
    active = null;
    drag = null;
    ui.overlay.hidden = true;
    document.body.classList.remove('tico-image-cropper-open');
    ui.canvas.classList.remove('is-dragging');
    current.bitmap.close?.();
    current.resolve(result);
    current.previousFocus?.focus?.();
  }

  function exportCrop() {
    if (!active || ui.confirm.disabled) return;
    ui.confirm.disabled = true;
    const current = active;
    const outputCanvas = document.createElement('canvas');
    outputCanvas.width = OUTPUT_SIZE;
    outputCanvas.height = OUTPUT_SIZE;
    const context = outputCanvas.getContext('2d', { alpha: active.purpose === 'sticker' });
    if (!context) {
      ui.confirm.disabled = false;
      finish(null);
      return;
    }
    const factor = OUTPUT_SIZE / SIZE;
    const scale = Math.max(SIZE / active.bitmap.width, SIZE / active.bitmap.height) * active.zoom * factor;
    const width = active.bitmap.width * scale;
    const height = active.bitmap.height * scale;
    const center = OUTPUT_SIZE / 2;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(active.bitmap, center - width / 2 + active.offsetX * factor, center - height / 2 + active.offsetY * factor, width, height);
    outputCanvas.toBlob(blob => {
      if (active !== current) return;
      if (!blob) {
        ui.confirm.disabled = false;
        finish(null);
        return;
      }
      finish(blob);
    }, active.purpose === 'sticker' ? 'image/png' : 'image/webp', 0.88);
  }

  async function open(file, options = {}) {
    if (!file || !String(file.type || '').startsWith('image/')) {
      throw new Error('Escolha um arquivo de imagem válido.');
    }
    if (file.size > MAX_INPUT_SIZE) throw new Error('A foto original não pode ultrapassar 8 MB.');
    if (!('createImageBitmap' in window)) throw new Error('Este navegador não oferece suporte ao recorte de imagens.');
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    if (!bitmap.width || !bitmap.height) {
      bitmap.close?.();
      throw new Error('Não foi possível abrir esta imagem.');
    }
    const elements = ensureUI();
    if (active) finish(null);
    elements.zoom.value = '1';
    elements.output.value = '100%';
    elements.confirm.disabled = false;
    const purpose=options.purpose==='sticker'?'sticker':'profile';
    elements.overlay.querySelector('.tico-image-cropper__eyebrow').textContent=purpose==='sticker'?'TICO STUDIO':'FOTO DE PERFIL';
    elements.confirm.textContent=purpose==='sticker'?'Usar este recorte':'Usar esta foto';
    active = {
      purpose,
      bitmap,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
      resolve: null,
      previousFocus: document.activeElement,
    };
    clampOffset();
    draw();
    elements.overlay.hidden = false;
    document.body.classList.add('tico-image-cropper-open');
    elements.confirm.focus();
    return new Promise(resolve => { active.resolve = resolve; });
  }

  window.TicoImageCropper = Object.freeze({ open });
})();
