    /* ===== COMUNICADOS PARA GRUPOS ===== */
    const API_MENSAGENS = window.TICO_MEDIA_API_BASE || window.TICO_SITE_API_BASE || API;
    let broadcastMode = 'all';
    let broadcastSendingMode = 'seguro';
    const BROADCAST_SEND_MODES = Object.freeze({
      seguro: { label: 'Seguro', seconds: 5 },
      equilibrado: { label: 'Equilibrado', seconds: 2.5 },
      rapido: { label: 'Rápido', seconds: 1 },
    });
    const broadcastSelectedGroups = new Set();
    let broadcastPollTimer = null;
    let broadcastWatchId = null;
    let broadcastPollBusy = false;
    let broadcastImage = null;
    let broadcastImageBusy = false;
    let broadcastImageVersion = 0;
    const BROADCAST_IMAGE_MAX_BYTES = 640 * 1024;
    const BROADCAST_IMAGE_MAX_SIDE = 1600;
    const BROADCAST_IMAGE_INPUT_LIMIT = 15 * 1024 * 1024;

    function atualizarImagemBroadcast() {
      const dataUrl = broadcastImage ? broadcastImage.dataUrl : '';
      for (const id of ['broadcast-image-thumb', 'broadcast-preview-image']) {
        if (dataUrl) $(id).src = dataUrl;
        else $(id).removeAttribute('src');
      }
      $('broadcast-image-selection').classList.toggle('hidden', !broadcastImage);
      $('broadcast-preview-image').classList.toggle('hidden', !broadcastImage);
      $('broadcast-image-name').textContent = broadcastImage?.name || '';
      $('broadcast-image-size').textContent = broadcastImage ? Math.ceil(broadcastImage.size / 1024) + ' KB · JPEG' : '';
      hide('broadcast-preview');
    }

    function limparImagemBroadcast() {
      broadcastImageVersion++;
      broadcastImageBusy = false;
      broadcastImage = null;
      $('broadcast-image-input').value = '';
      $('broadcast-image-status').textContent = 'JPG, PNG ou WebP. A imagem será enviada junto à mensagem, como legenda.';
      atualizarImagemBroadcast();
    }

    async function prepararImagemBroadcast(file) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
          file.size > BROADCAST_IMAGE_INPUT_LIMIT || !file.size) {
        throw new Error('Selecione uma imagem JPG, PNG ou WebP de até 15 MB.');
      }
      const bitmap = await createImageBitmap(file);
      try {
        if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 36_000_000) {
          throw new Error('Imagem muito grande. Reduza as dimensões e tente novamente.');
        }
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { alpha: false });
        for (const side of [BROADCAST_IMAGE_MAX_SIDE, 1280, 960, 720]) {
          const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          for (const quality of [0.9, 0.82, 0.72, 0.6]) {
            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
            if (blob && blob.type === 'image/jpeg' && blob.size <= BROADCAST_IMAGE_MAX_BYTES) {
              const dataUrl = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = reject;
                reader.readAsDataURL(blob);
              });
              return { name: file.name, size: blob.size, dataUrl, base64: dataUrl.split(',')[1] };
            }
          }
        }
        throw new Error('Não foi possível compactar a imagem para envio.');
      } finally {
        bitmap.close();
      }
    }

    $('broadcast-remove-image').addEventListener('click', limparImagemBroadcast);
    $('broadcast-image-input').addEventListener('change', async event => {
      const version = ++broadcastImageVersion;
      const file = event.target.files[0];
      broadcastImage = null;
      atualizarImagemBroadcast();
      if (!file) { limparImagemBroadcast(); return; }
      broadcastImageBusy = true;
      $('broadcast-image-status').textContent = 'Preparando a imagem...';
      try {
        const prepared = await prepararImagemBroadcast(file);
        if (version !== broadcastImageVersion) return;
        broadcastImage = prepared;
        $('broadcast-image-status').textContent = 'Imagem pronta. O texto será a legenda da mesma mensagem.';
        atualizarImagemBroadcast();
      } catch (error) {
        if (version !== broadcastImageVersion) return;
        limparImagemBroadcast();
        $('broadcast-image-status').textContent = error?.message || 'Não foi possível preparar a imagem.';
        toast($('broadcast-image-status').textContent, 'erro');
      } finally {
        if (version === broadcastImageVersion) broadcastImageBusy = false;
      }
    });

    function gruposBroadcastFiltrados() {
      const termo = $('broadcast-group-search').value.trim().toLowerCase();
      if (!termo) return gruposCache;
      return gruposCache.filter(grupo =>
        nomeExibicao(grupo).toLowerCase().includes(termo) ||
        String(grupo.idGrupo || '').toLowerCase().includes(termo)
      );
    }

    function renderBroadcastGroups(grupos = gruposCache) {
      const lista = $('broadcast-groups-list');
      if (!lista) return;
      const termo = $('broadcast-group-search').value.trim().toLowerCase();
      const filtrados = !termo ? grupos : grupos.filter(grupo =>
        nomeExibicao(grupo).toLowerCase().includes(termo) ||
        String(grupo.idGrupo || '').toLowerCase().includes(termo)
      );

      if (!filtrados.length) {
        lista.innerHTML = '<div class="broadcast-groups-empty">Nenhum grupo corresponde à pesquisa.</div>';
      } else {
        lista.innerHTML = filtrados.map(grupo => {
          const jid = escapeHtml(grupo.idGrupo);
          const nome = escapeHtml(nomeExibicao(grupo));
          const membros = Number(grupo.membros);
          const membrosLabel = Number.isFinite(membros) ? formatNum(membros) + ' membros' : 'Grupo cadastrado';
          return '<label class="broadcast-group-option">' +
            '<input type="checkbox" data-broadcast-jid="' + jid + '" ' +
            (broadcastSelectedGroups.has(grupo.idGrupo) ? 'checked' : '') + ' />' +
            '<span class="broadcast-group-check" aria-hidden="true"></span>' +
            '<span class="broadcast-group-copy"><strong>' + nome + '</strong><small>' + membrosLabel + '</small></span>' +
            '</label>';
        }).join('');
      }
      atualizarBroadcastSelecao();
    }

    function atualizarBroadcastSelecao() {
      const count = broadcastSelectedGroups.size;
      $('broadcast-selection-count').textContent =
        formatNum(count) + ' de ' + formatNum(gruposCache.length) + ' grupo(s) selecionado(s)';
      const modoTodos = document.querySelector('[data-broadcast-mode="all"]');
      const modoEscolher = document.querySelector('[data-broadcast-mode="selected"]');
      if (modoTodos) modoTodos.querySelector('small').textContent = formatNum(gruposCache.length) + ' grupo(s) cadastrados';
      if (modoEscolher) modoEscolher.querySelector('small').textContent =
        count ? formatNum(count) + ' grupo(s) selecionado(s)' : 'Selecionar destinatários específicos';
    }

    function definirModoBroadcast(modo) {
      broadcastMode = modo === 'selected' ? 'selected' : 'all';
      document.querySelectorAll('[data-broadcast-mode]').forEach(btn => {
        const ativo = btn.dataset.broadcastMode === broadcastMode;
        btn.classList.toggle('active', ativo);
        btn.setAttribute('aria-pressed', String(ativo));
      });
      $('broadcast-select-area').classList.toggle('hidden', broadcastMode !== 'selected');
      atualizarBroadcastSelecao();
    }

    document.querySelectorAll('[data-broadcast-mode]').forEach(btn => {
      btn.addEventListener('click', () => definirModoBroadcast(btn.dataset.broadcastMode));
    });

    document.querySelectorAll('[data-send-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const modo = btn.dataset.sendMode;
        if (!Object.hasOwn(BROADCAST_SEND_MODES, modo)) return;
        broadcastSendingMode = modo;
        document.querySelectorAll('[data-send-mode]').forEach(option => {
          const ativo = option.dataset.sendMode === modo;
          option.classList.toggle('active', ativo);
          option.setAttribute('aria-pressed', String(ativo));
        });
      });
    });

    $('broadcast-groups-list').addEventListener('change', event => {
      const input = event.target.closest('input[data-broadcast-jid]');
      if (!input) return;
      if (input.checked) broadcastSelectedGroups.add(input.dataset.broadcastJid);
      else broadcastSelectedGroups.delete(input.dataset.broadcastJid);
      atualizarBroadcastSelecao();
    });

    $('broadcast-group-search').addEventListener('input', () => renderBroadcastGroups());
    $('broadcast-select-all').addEventListener('click', () => {
      gruposBroadcastFiltrados().forEach(grupo => broadcastSelectedGroups.add(grupo.idGrupo));
      renderBroadcastGroups();
    });
    $('broadcast-clear-selection').addEventListener('click', () => {
      broadcastSelectedGroups.clear();
      renderBroadcastGroups();
    });

    $('msg-comunicado').addEventListener('input', () => {
      $('broadcast-char-count').textContent = $('msg-comunicado').value.length + ' / 4000';
      hide('broadcast-feedback');
      hide('broadcast-preview');
    });

    $('btn-preview-broadcast').addEventListener('click', async () => {
      if (broadcastImageBusy) { toast('Aguarde a preparação da imagem.', 'erro'); return; }
      const texto = $('msg-comunicado').value.trim();
      const imageVersion = broadcastImageVersion;
      if (!texto) {
        toast('Escreva a mensagem antes de pré-visualizar.', 'erro');
        return;
      }

      const button = $('btn-preview-broadcast');
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      try {
        const res = await fetch(API_MENSAGENS + '/admin/messages/broadcasts/preview', {
          method: 'POST',
          headers: adminHeaders(),
          body: JSON.stringify({ message: texto }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || typeof data.preview !== 'string') {
          throw new Error(data.error || 'Não foi possível pré-visualizar o comunicado.');
        }
        if (imageVersion !== broadcastImageVersion || texto !== $('msg-comunicado').value.trim()) return;
        $('broadcast-preview-text').textContent = data.preview;
        show('broadcast-preview');
      } catch (error) {
        toast(error?.message || 'Não foi possível pré-visualizar o comunicado.', 'erro');
      } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    });

    function renderBroadcastProgress(job) {
      show('broadcast-progress');
      const total = Number(job.total) || 0;
      const enviadas = Number(job.sentCount) || 0;
      const falhas = Number(job.failedCount) || 0;
      const processadas = enviadas + falhas;
      const percent = total ? Math.min(100, Math.round((processadas / total) * 100)) : 0;
      const modoEnvio = BROADCAST_SEND_MODES[job.sendingMode] || BROADCAST_SEND_MODES.seguro;
      const statusLabel = {
        queued: 'Na fila',
        sending: 'Enviando',
        completed: 'Concluído',
        completed_with_errors: 'Concluído com falhas',
        failed: 'Falhou',
      }[job.status] || 'Em andamento';

      $('broadcast-progress-title').textContent =
        job.status === 'completed' ? 'Comunicado enviado' :
        job.status === 'completed_with_errors' ? 'Envio finalizado parcialmente' :
        job.status === 'failed' ? 'Não foi possível concluir o envio' :
        'Enviando comunicado...';
      $('broadcast-progress-status').textContent = statusLabel;
      $('broadcast-progress-status').className = 'broadcast-status-pill status-' + job.status;
      $('broadcast-progress-sent').textContent = formatNum(enviadas);
      $('broadcast-progress-failed').textContent = formatNum(falhas);
      $('broadcast-progress-total').textContent = formatNum(total);
      $('broadcast-progress-bar').style.width = percent + '%';
      const detalheProgresso = formatNum(processadas) + ' de ' + formatNum(total) + ' destinatário(s) processado(s).';
      $('broadcast-progress-detail').textContent = detalheProgresso + ' Modo ' + modoEnvio.label + ' · pausa de ' + String(modoEnvio.seconds).replace('.', ',') + ' s entre grupos.';

      const targets = Array.isArray(job.targets) ? job.targets : [];
      $('broadcast-result-list').innerHTML = targets.map(target => {
        const state = target.status === 'sent' ? 'Enviada' :
          target.status === 'failed' ? 'Falhou' :
          target.status === 'sending' ? 'Enviando' : 'Aguardando';
        return '<div class="broadcast-result-row">' +
          '<span class="broadcast-result-name">' + escapeHtml(target.nome || target.jid) + '</span>' +
          '<span class="broadcast-result-state state-' + escapeHtml(target.status || 'pending') + '">' + state + '</span>' +
          (target.error ? '<small>' + escapeHtml(target.error) + '</small>' : '') +
          '</div>';
      }).join('');
    }

    async function consultarBroadcast(id) {
      if (broadcastPollBusy) return;
      broadcastPollBusy = true;
      try {
        const res = await fetch(API_MENSAGENS + '/admin/messages/broadcasts/' + encodeURIComponent(id), {
          headers: adminHeaders(),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.broadcast) throw new Error(data.error || 'Não foi possível consultar o progresso.');
        const job = data.broadcast;
        renderBroadcastProgress(job);
        if (['completed', 'completed_with_errors', 'failed'].includes(job.status)) {
          if (broadcastPollTimer) clearInterval(broadcastPollTimer);
          broadcastPollTimer = null;
          if (sessionStorage.getItem('tico_admin_broadcast_id') === id) {
            sessionStorage.removeItem('tico_admin_broadcast_id');
          }
          if (job.status === 'completed') toast('Comunicado enviado para ' + formatNum(job.sentCount) + ' grupo(s).');
          else if (job.status === 'completed_with_errors') toast('Envio finalizado: ' + formatNum(job.sentCount) + ' enviado(s) e ' + formatNum(job.failedCount) + ' com falha.', 'erro');
          else toast('O disparo não foi concluído. Consulte os detalhes.', 'erro');
        }
      } catch (error) {
        $('broadcast-progress-detail').textContent = error.message || 'Aguardando resposta do servidor...';
      } finally {
        broadcastPollBusy = false;
      }
    }

    function acompanharBroadcast(id) {
      if (!id || broadcastWatchId === id) return;
      if (broadcastPollTimer) clearInterval(broadcastPollTimer);
      broadcastWatchId = id;
      show('broadcast-progress');
      $('broadcast-progress-title').textContent = 'Carregando andamento...';
      void consultarBroadcast(id);
      broadcastPollTimer = setInterval(() => void consultarBroadcast(id), 1800);
    }

    function confirmarDisparoComunicado() {
      if (broadcastImageBusy) { toast('Aguarde a preparação da imagem.', 'erro'); return; }
      const message = $('msg-comunicado').value.trim();
      const imageBase64 = broadcastImage?.base64;
      const allGroups = broadcastMode === 'all';
      const groupJids = allGroups ? [] : [...broadcastSelectedGroups];
      const total = allGroups ? gruposCache.length : groupJids.length;

      if (!message) {
        toast('Digite o texto do comunicado.', 'erro');
        $('msg-comunicado').focus();
        return;
      }
      if (!total) {
        toast('Selecione ao menos um grupo para o envio.', 'erro');
        return;
      }

      const destino = allGroups ? 'todos os grupos cadastrados' : formatNum(total) + ' grupo(s) selecionado(s)';
      const sendingMode = broadcastSendingMode;
      const modoEnvio = BROADCAST_SEND_MODES[sendingMode];
      abrirModal(
        'Confirmar envio do comunicado',
        'O Tico enviará esta mensagem para ' + destino + (imageBase64 ? ' com a imagem anexada e o texto como legenda' : '') + ' no modo ' + modoEnvio.label + ', com pausa de ' + String(modoEnvio.seconds).replace('.', ',') + ' segundo(s) entre grupos. O envio não poderá ser desfeito. Deseja continuar?',
        async () => {
          const button = $('btn-send-broadcast');
          button.disabled = true;
          button.setAttribute('aria-busy', 'true');
          button.classList.add('is-loading');
          hide('broadcast-feedback');

          try {
            const res = await fetch(API_MENSAGENS + '/admin/messages/broadcasts' + (imageBase64 ? '/image' : ''), {
              method: 'POST',
              headers: adminHeaders(),
              body: JSON.stringify({ message, allGroups, groupJids, sendingMode, ...(imageBase64 ? { imageBase64 } : {}) }),
            });
            const data = await res.json().catch(() => ({}));
            if (res.status === 409 && data.broadcastId) {
              sessionStorage.setItem('tico_admin_broadcast_id', data.broadcastId);
              broadcastWatchId = null;
              acompanharBroadcast(data.broadcastId);
              throw new Error(data.error || 'Já existe um disparo em andamento; exibindo seu progresso.');
            }
            if (!res.ok || !data.broadcastId) throw new Error(data.error || 'Não foi possível iniciar o envio.');
            sessionStorage.setItem('tico_admin_broadcast_id', data.broadcastId);
            broadcastWatchId = null;
            $('broadcast-result-list').innerHTML = '';
            $('broadcast-progress-detail').textContent = 'Comunicado registrado. Aguardando início do envio.';
            acompanharBroadcast(data.broadcastId);
            toast('Disparo iniciado para ' + formatNum(data.total) + ' grupo(s).');
          } catch (error) {
            toast(error.message || 'Erro ao iniciar o disparo.', 'erro');
          } finally {
            button.disabled = false;
            button.removeAttribute('aria-busy');
            button.classList.remove('is-loading');
          }
        }
      );
    }

    $('btn-send-broadcast').addEventListener('click', confirmarDisparoComunicado);

