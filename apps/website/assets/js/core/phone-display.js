'use strict';
((root) => {
  // Apresentação apenas: não infere telefone a partir de JID/LID nem altera o dado original.
  function format(value) {
    const raw = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
    if (!/^\+?[\d ()-]+$/.test(raw)) return '';
    const digits = raw.replace(/\D/g, '');
    if (!/^[1-9]\d{6,14}$/.test(digits)) return '';
    if (/^55\d{10,11}$/.test(digits)) {
      const local = digits.slice(4);
      return '+55 (' + digits.slice(2,4) + ') ' + local.slice(0,-4) + '-' + local.slice(-4);
    }
    if (/^1\d{10}$/.test(digits))return '+1 (' + digits.slice(1,4) + ') ' + digits.slice(4,7) + '-' + digits.slice(7);
    if (/^57\d{10}$/.test(digits))return '+57 ' + digits.slice(2,5) + ' ' + digits.slice(5,8) + '-' + digits.slice(8);
    if (/^351\d{9}$/.test(digits))return '+351 ' + digits.slice(3,6) + ' ' + digits.slice(6,9) + ' ' + digits.slice(9);
    // Sem metadados confiáveis de numeração, preservar E.164 completo.
    return '+' + digits;
  }
  const api=Object.freeze({format});
  if(typeof module==='object' && module.exports)module.exports=api;
  else root.TicoPhoneDisplay=api;
})(globalThis.window || globalThis);
