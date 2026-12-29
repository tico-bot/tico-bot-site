(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const labels = {
    whatsapp: 'Foto do WhatsApp',
    custom: 'Foto personalizada',
    none: 'Sem foto',
  };

  function getField(prefix, suffix) {
    return $('ppp-' + prefix + '-' + suffix);
  }

  function readValue(prefix, suffix, fallback = '') {
    const field = getField(prefix, suffix);
    return field && field.value !== undefined && field.value !== null
      ? String(field.value)
      : fallback;
  }

  function requireField(prefix, suffix) {
    const field = getField(prefix, suffix);
    if (!field) {
      throw new Error('Um campo do formulário não foi carregado (' + suffix + '). Atualize a página e tente novamente.');
    }
    return field;
  }

  function syncAgeFields(prefix) {
    const age = Number(getField(prefix, 'age')?.value);
    const adult = Number.isInteger(age) && age >= 18;
    const min = adult ? 18 : 13;
    const max = adult ? 100 : 17;
    const adultFields = getField(prefix, 'adult-fields');
    if (adultFields) adultFields.hidden = !adult;
    const contact = getField(prefix, 'contact');
    if (contact) { contact.disabled = !adult; if (!adult) contact.checked = false; }
    for (const suffix of ['age-min', 'age-max']) {
      const field = getField(prefix, suffix);
      if (!field) continue;
      field.min = String(min);
      field.max = String(max);
    }
  }

  function syncGenderFields(prefix) {
    const gender = getField(prefix, 'gender')?.value;
    const wrapper = getField(prefix, 'gender-other-wrap');
    if (wrapper) wrapper.hidden = gender !== 'outro';
  }

  function syncPhotoFields(prefix) {
    const type = getField(prefix, 'photo-type')?.value;
    const wrapper = getField(prefix, 'photo-file-wrap');
    if (wrapper) wrapper.hidden = type !== 'custom';
  }

  function collect(prefix, { creating = false, currentPhotoType = 'whatsapp' } = {}) {
    const age = Number(requireField(prefix, 'age').value);
    if (!Number.isInteger(age) || age < 13 || age > 100) {
      throw new Error('Informe uma idade inteira entre 13 e 100 anos.');
    }
    const minRaw = readValue(prefix, 'age-min').trim();
    const maxRaw = readValue(prefix, 'age-max').trim();
    if ((minRaw && !maxRaw) || (!minRaw && maxRaw)) {
      throw new Error('Preencha a idade mínima e máxima procurada, ou deixe os dois campos vazios.');
    }
    if (minRaw) {
      const min = Number(minRaw);
      const max = Number(maxRaw);
      const bandMin = age < 18 ? 13 : 18;
      const bandMax = age < 18 ? 17 : 100;
      if (!Number.isInteger(min) || !Number.isInteger(max)
          || min > max || min < bandMin || max > bandMax) {
        throw new Error('O intervalo procurado deve permanecer dentro da sua faixa etária.');
      }
    }

    const gender = readValue(prefix, 'gender') || null;
    const genderOther = readValue(prefix, 'gender-other').trim();
    if (gender === 'outro' && !genderOther) {
      throw new Error('Descreva brevemente sua identidade de gênero.');
    }

    const photoType = readValue(prefix, 'photo-type', 'whatsapp') || 'whatsapp';
    const selectedPhoto = getField(prefix, 'photo-file')?.files?.[0] || null;
    const photoFile = photoType === 'custom' ? selectedPhoto : null;
    if (photoType === 'custom' && !photoFile && currentPhotoType !== 'custom') {
      throw new Error('Escolha uma imagem para usar uma foto personalizada.');
    }

    const body = {
      nome: requireField(prefix, 'name').value.trim(),
      idade: age,
      bio: readValue(prefix, 'bio'),
      sexo: readValue(prefix, 'sex') || null,
      genero: gender,
      generoOutro: gender === 'outro' ? genderOther : '',
      preferenciaGenero: readValue(prefix, 'preference', 'todos') || 'todos',
      idadeBuscaMin: minRaw ? Number(minRaw) : null,
      idadeBuscaMax: maxRaw ? Number(maxRaw) : null,
      fotoTipo: photoType === 'custom'
        ? (currentPhotoType === 'custom' && !photoFile ? 'custom' : 'whatsapp')
        : photoType,
    };
    if (age >= 18) body.orientacaoSexual = readValue(prefix, 'orientation') || null;
    body.permitirContato = age >= 18 && getField(prefix, 'contact')?.checked === true;
    return { body, photoFile, photoType };
  }

  function imageToDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (!(file instanceof Blob) || !file.type.startsWith('image/')) {
        reject(new Error('Escolha um arquivo de imagem válido.'));
        return;
      }
      if (file.size > 8 * 1024 * 1024) {
        reject(new Error('A foto original não pode ultrapassar 8 MB.'));
        return;
      }
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = async () => {
        try {
          const scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = canvas.getContext('2d');
          if (!context) throw new Error('Não foi possível processar a imagem neste navegador.');
          context.drawImage(image, 0, 0, canvas.width, canvas.height);

          let blob = await new Promise(done => canvas.toBlob(done, 'image/webp', 0.76));
          if (!blob) throw new Error('Não foi possível converter a foto para WebP.');
          if (blob.size > 360 * 1024) {
            blob = await new Promise(done => canvas.toBlob(done, 'image/webp', 0.62));
          }
          if (!blob || blob.size > 360 * 1024) {
            throw new Error('A imagem ainda ficou muito grande. Escolha uma foto mais simples.');
          }
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
          reader.readAsDataURL(blob);
        } catch (error) {
          reject(error);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Não foi possível abrir esta imagem.'));
      };
      image.src = url;
    });
  }

  window.TicoPPPForm = Object.freeze({
    collect,
    imageToDataUrl,
    syncAgeFields,
    syncGenderFields,
    syncPhotoFields,
    photoLabel: type => labels[type] || 'Não definida',
  });
})();
