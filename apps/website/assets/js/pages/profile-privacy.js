'use strict';
(() => {
  const button = document.getElementById('privacy-download-summary');
  const status = document.getElementById('privacy-download-status');
  if (!button || !status) return;
  button.addEventListener('click', async () => {
    if (button.disabled) return;
    button.disabled = true;
    status.textContent = 'Preparando o resumo da sua conta…';
    try {
      const data = await window.TicoMemberApi.request('/user/privacy/summary');
      if (data?.scope !== 'account-summary') throw new Error('O servidor não confirmou o resumo.');
      const file = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'tico-resumo-da-conta.json';
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      status.textContent = 'Resumo baixado. Para obter uma cópia integral, abra um protocolo.';
    } catch (error) {
      if (error?.name !== 'AbortError') status.textContent = error.message || 'Não foi possível baixar o resumo.';
      else status.textContent = 'A sessão mudou. Entre novamente para solicitar seus dados.';
    } finally { button.disabled = false; }
  });
})();
