(() => {
  'use strict';

  const STORAGE_KEY = 'jlcam-settings-v1';
  const $ = (id) => document.getElementById(id);
  const ui = {
    statusDot: $('statusDot'), cameraStatus: $('cameraStatus'), profileButton: $('profileButton'),
    reviewButton: $('reviewButton'), reviewCount: $('reviewCount'), clockBadge: $('clockBadge'),
    locationBadge: $('locationBadge'), canvas: $('previewCanvas'), video: $('cameraVideo'),
    canvasEmpty: $('canvasEmpty'), previewPill: $('previewPill'), resolutionPill: $('resolutionPill'),
    recordingPill: $('recordingPill'), recordingTime: $('recordingTime'), cameraToggle: $('cameraToggle'),
    photoButton: $('photoButton'), sessionButton: $('sessionButton'), sessionButtonIcon: $('sessionButtonIcon'),
    sessionButtonLabel: $('sessionButtonLabel'), continuousPhotos: $('continuousPhotos'),
    photoInterval: $('photoInterval'), layoutPreset: $('layoutPreset'), resetSettings: $('resetSettings'),
    overlayScale: $('overlayScale'), scaleOutput: $('scaleOutput'), manualHeading: $('manualHeading'),
    headingOutput: $('headingOutput'), enableCompass: $('enableCompass'), compassStatus: $('compassStatus'),
    addCustomField: $('addCustomField'), customFields: $('customFields'), refreshWeather: $('refreshWeather'),
    weatherIcon: $('weatherIcon'), weatherTemp: $('weatherTemp'), weatherCondition: $('weatherCondition'),
    weatherDetails: $('weatherDetails'), latitude: $('latitude'), longitude: $('longitude'),
    zoneRadius: $('zoneRadius'), useGeolocation: $('useGeolocation'), applyLocation: $('applyLocation'),
    openMap: $('openMap'), trackingLocation: $('trackingLocation'), locationReadout: $('locationReadout'),
    profileModal: $('profileModal'), personName: $('personName'), personPhones: $('personPhones'),
    personEmail: $('personEmail'), signatureMode: $('signatureMode'), signatureDrawArea: $('signatureDrawArea'),
    signaturePad: $('signaturePad'), clearSignature: $('clearSignature'), saveSignature: $('saveSignature'),
    importSignature: $('importSignature'), signatureFile: $('signatureFile'),
    typedSignatureFields: $('typedSignatureFields'), signatureText: $('signatureText'),
    signatureFont: $('signatureFont'), mapModal: $('mapModal'), mapContainer: $('mapContainer'),
    mapStatus: $('mapStatus'), mapLat: $('mapLat'), mapLng: $('mapLng'), mapRadius: $('mapRadius'),
    mapUseGeolocation: $('mapUseGeolocation'), applyMapZone: $('applyMapZone'), reviewModal: $('reviewModal'),
    reviewGrid: $('reviewGrid'), selectAll: $('selectAll'), selectNone: $('selectNone'),
    deleteUnselected: $('deleteUnselected'), clearReview: $('clearReview'), exportReport: $('exportReport'),
    exportSelected: $('exportSelected'), toastContainer: $('toastContainer')
  };

  const defaultSettings = {
    layoutPreset: 'custom', title: '', note: '', showClock: false, showDate: false,
    showLocation: false, showWeather: false, showCompass: false, showIdentity: false,
    showSignature: false, showTitleNote: false, showCustom: false, overlayPosition: 'bottom-left',
    overlayTheme: 'glass', accentColor: '#8b5cf6', overlayScale: 1, dateFormat: 'long',
    timeFormat: '24', coordFormat: 'dms', personName: '', personPhones: '', personEmail: '',
    signatureMode: 'none', signatureText: '', signatureFont: 'cursive', signatureData: '',
    weatherMode: 'auto', effectsAuto: true, effectClouds: false, effectRain: false,
    effectSnow: false, effectFog: false, effectLightning: false, effectStars: false,
    effectWind: false, effectRainbow: false, latitude: null, longitude: null, zoneRadius: 150,
    trackingLocation: false, manualHeading: 0, facingMode: 'environment', resolution: '1280x720',
    continuousPhotos: true, photoInterval: 1000, customFields: []
  };

  let settings = loadSettings();
  let signatureImage = null;
  let weatherRequest = 0;
  let geoWatch = null;
  const context = ui.canvas.getContext('2d');
  const state = {
    stream: null, recording: false, stopping: false, recorder: null, recordChunks: [],
    recordStream: null, recordingStartedAt: 0, recordingTimer: null, photoTimer: null,
    photoPending: false, captures: [], weather: null, weatherDaily: null, heading: Number(settings.manualHeading) || 0,
    compassListening: false, map: null, marker: null, circle: null, accuracy: null
  };

  init();

  function init() {
    bindEvents();
    syncControls();
    resizeCanvas();
    updateClock();
    updateLocationUI();
    updateWeatherUI();
    updateReviewUI();
    updateSessionUI();
    window.setInterval(updateClock, 1000);
    requestAnimationFrame(drawFrame);
    if (hasLocation() && settings.weatherMode === 'auto') fetchWeather();
    if (settings.trackingLocation) updateGeoTracking();
  }

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return { ...defaultSettings, ...saved, customFields: Array.isArray(saved.customFields) ? saved.customFields : [] };
    } catch (error) {
      return JSON.parse(JSON.stringify(defaultSettings));
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (error) {
      toast('Le stockage local est indisponible.', 'error');
    }
  }

  function bindEvents() {
    document.querySelectorAll('[data-setting]').forEach((input) => {
      const eventName = input.tagName === 'SELECT' || ['checkbox', 'range', 'number', 'color'].includes(input.type) ? 'change' : 'input';
      input.addEventListener(eventName, () => {
        const key = input.dataset.setting;
        const value = readSetting(input);
        if (key === 'layoutPreset' && value !== 'custom') {
          applyPreset(value);
          return;
        }
        settings[key] = value;
        if (key === 'layoutPreset') settings.layoutPreset = 'custom';
        saveSettings();
        handleSettingChange(key);
      });
    });

    document.querySelectorAll('.panel-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.panel-tab').forEach((item) => item.classList.toggle('active', item === tab));
        document.querySelectorAll('.tab-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `tab-${tab.dataset.tab}`));
      });
    });

    ui.cameraToggle.addEventListener('click', toggleCamera);
    ui.photoButton.addEventListener('click', () => capturePhoto(false));
    ui.sessionButton.addEventListener('click', toggleSession);
    ui.profileButton.addEventListener('click', () => openModal('profileModal'));
    ui.reviewButton.addEventListener('click', () => { renderReview(); openModal('reviewModal'); });
    ui.resetSettings.addEventListener('click', resetSettings);
    ui.addCustomField.addEventListener('click', addCustomField);
    ui.refreshWeather.addEventListener('click', fetchWeather);
    ui.useGeolocation.addEventListener('click', useGeolocation);
    ui.applyLocation.addEventListener('click', applyManualLocation);
    ui.openMap.addEventListener('click', openMap);
    ui.mapUseGeolocation.addEventListener('click', useGeolocation);
    ui.applyMapZone.addEventListener('click', applyMapZone);
    ui.enableCompass.addEventListener('click', enableCompass);
    ui.manualHeading.addEventListener('input', () => {
      state.heading = Number(ui.manualHeading.value) || 0;
      settings.manualHeading = state.heading;
      ui.headingOutput.textContent = `${Math.round(state.heading)}°`;
      saveSettings();
    });
    ui.clearSignature.addEventListener('click', clearSignature);
    ui.saveSignature.addEventListener('click', saveSignature);
    ui.importSignature.addEventListener('click', () => ui.signatureFile.click());
    ui.signatureFile.addEventListener('change', importSignature);
    ui.selectAll.addEventListener('click', () => setAllSelected(true));
    ui.selectNone.addEventListener('click', () => setAllSelected(false));
    ui.deleteUnselected.addEventListener('click', deleteUnselected);
    ui.clearReview.addEventListener('click', clearReview);
    ui.exportSelected.addEventListener('click', exportSelected);
    ui.exportReport.addEventListener('click', exportReport);

    document.querySelectorAll('[data-close]').forEach((button) => {
      button.addEventListener('click', () => closeModal(button.dataset.close));
    });
    document.querySelectorAll('.modal').forEach((modal) => {
      modal.addEventListener('click', (event) => {
        if (event.target === modal) closeModal(modal.id);
      });
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') document.querySelectorAll('.modal:not([hidden])').forEach((modal) => closeModal(modal.id));
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (event.key.toLowerCase() === 'p' && !ui.photoButton.disabled) capturePhoto(false);
      if (event.key.toLowerCase() === 'v' && !ui.sessionButton.disabled) toggleSession();
    });

    ui.mapRadius.addEventListener('input', () => {
      if (state.circle) state.circle.setRadius(Math.max(1, Number(ui.mapRadius.value) || 150));
    });
    [ui.mapLat, ui.mapLng].forEach((input) => input.addEventListener('change', () => {
      const lat = Number(ui.mapLat.value);
      const lng = Number(ui.mapLng.value);
      if (Number.isFinite(lat) && Number.isFinite(lng)) setMapZone(lat, lng);
    }));
    setupSignaturePad();
    window.addEventListener('beforeunload', () => {
      if (state.stream) state.stream.getTracks().forEach((track) => track.stop());
      state.captures.forEach((capture) => URL.revokeObjectURL(capture.url));
    });
  }

  function readSetting(input) {
    if (input.type === 'checkbox') return input.checked;
    if (input.type === 'range' || input.type === 'number') return input.value === '' ? null : Number(input.value);
    return input.value;
  }

  function handleSettingChange(key) {
    if (key === 'overlayScale') ui.scaleOutput.textContent = `${Math.round(Number(settings.overlayScale) * 100)} %`;
    if (key === 'resolution') resizeCanvas();
    if (key === 'facingMode' && state.stream) restartCamera();
    if (key === 'continuousPhotos' || key === 'photoInterval') restartPhotoTimer();
    if (key === 'trackingLocation') updateGeoTracking();
    if (key === 'weatherMode') {
      if (settings.weatherMode === 'auto') fetchWeather();
      else applyManualWeather();
    }
    if (key === 'effectsAuto') syncEffectControls();
    if (key === 'signatureMode') syncSignatureFields();
    if (['latitude', 'longitude', 'zoneRadius'].includes(key)) updateLocationUI();
    updateLocationUI();
    updateWeatherUI();
  }

  function syncControls() {
    document.querySelectorAll('[data-setting]').forEach((input) => {
      const value = settings[input.dataset.setting];
      if (input.type === 'checkbox') input.checked = Boolean(value);
      else input.value = value === null || value === undefined ? '' : value;
    });
    ui.scaleOutput.textContent = `${Math.round(Number(settings.overlayScale) * 100)} %`;
    ui.manualHeading.value = state.heading;
    ui.headingOutput.textContent = `${Math.round(state.heading)}°`;
    syncEffectControls();
    syncSignatureFields();
    renderCustomFields();
    syncLocationInputs();
    updateLocationUI();
    updateWeatherUI();
  }

  function applyPreset(preset) {
    const presets = {
      minimal: { showClock: false, showDate: false, showLocation: false, showWeather: false, showCompass: false, showIdentity: false, showSignature: false, showTitleNote: false, showCustom: false },
      report: { showClock: true, showDate: true, showLocation: true, showWeather: true, showCompass: false, showIdentity: true, showSignature: true, showTitleNote: true, showCustom: true },
      expedition: { showClock: true, showDate: true, showLocation: true, showWeather: true, showCompass: true, showIdentity: false, showSignature: false, showTitleNote: true, showCustom: true },
      creator: { showClock: true, showDate: false, showLocation: false, showWeather: true, showCompass: true, showIdentity: true, showSignature: true, showTitleNote: true, showCustom: true }
    };
    settings = { ...settings, ...presets[preset], layoutPreset: preset };
    saveSettings();
    syncControls();
    toast(`Modèle « ${preset} » appliqué. Vous pouvez encore tout ajuster.`, 'success');
  }

  function resetSettings() {
    if (!window.confirm('Réinitialiser tous les réglages, le profil et la signature ?')) return;
    settings = JSON.parse(JSON.stringify(defaultSettings));
    state.heading = 0;
    signatureImage = null;
    try { localStorage.removeItem(STORAGE_KEY); } catch (error) { }
    clearSignaturePad();
    syncControls();
    toast('Réglages réinitialisés.', 'success');
  }

  function toast(message, type = '') {
    const item = document.createElement('div');
    item.className = `toast ${type}`.trim();
    item.textContent = message;
    ui.toastContainer.append(item);
    window.setTimeout(() => item.remove(), 4800);
  }

  function openModal(id) {
    const modal = $(id);
    if (!modal) return;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeModal(id) {
    const modal = $(id);
    if (!modal) return;
    modal.hidden = true;
    if (!document.querySelector('.modal:not([hidden])')) document.body.style.overflow = '';
  }

  async function toggleCamera() {
    if (state.stream) stopCamera();
    else await startCamera();
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast('La caméra nécessite un navigateur compatible et une page HTTPS ou localhost.', 'error');
      return;
    }
    ui.cameraToggle.disabled = true;
    try {
      const video = { facingMode: settings.facingMode, width: { ideal: 1920 }, height: { ideal: 1080 } };
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: true });
      } catch (error) {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
        toast('Vidéo active sans audio : le microphone n’est pas disponible.', 'error');
      }
      state.stream = stream;
      ui.video.srcObject = stream;
      await ui.video.play();
      ui.canvasEmpty.hidden = true;
      ui.cameraToggle.textContent = 'Désactiver la caméra';
      ui.photoButton.disabled = false;
      ui.sessionButton.disabled = false;
      resizeCanvas();
      updateSessionUI();
      toast('Caméra active. Vous gardez le contrôle de chaque capture.', 'success');
    } catch (error) {
      toast(`Caméra indisponible : ${error.message}`, 'error');
    } finally {
      ui.cameraToggle.disabled = false;
    }
  }

  function stopCamera() {
    if (state.recording) stopSession();
    if (state.stream) state.stream.getTracks().forEach((track) => track.stop());
    state.stream = null;
    ui.video.srcObject = null;
    ui.canvasEmpty.hidden = false;
    ui.cameraToggle.textContent = 'Activer la caméra';
    ui.photoButton.disabled = true;
    ui.sessionButton.disabled = true;
    updateSessionUI();
  }

  async function restartCamera() {
    const wasRecording = state.recording;
    stopCamera();
    await startCamera();
    if (wasRecording) toast('La session a été interrompue pour changer de caméra.', 'error');
  }

  function resizeCanvas() {
    let width = 1280;
    let height = 720;
    if (settings.resolution === 'source' && ui.video.videoWidth && ui.video.videoHeight) {
      width = ui.video.videoWidth;
      height = ui.video.videoHeight;
    } else if (settings.resolution !== 'source') {
      [width, height] = settings.resolution.split('x').map(Number);
    }
    if (!Number.isFinite(width) || !Number.isFinite(height)) return;
    if (ui.canvas.width !== width || ui.canvas.height !== height) {
      ui.canvas.width = width;
      ui.canvas.height = height;
    }
    ui.resolutionPill.textContent = `${width} × ${height}`;
  }

  function updateSessionUI() {
    ui.recordingPill.hidden = !state.recording;
    ui.sessionButton.classList.toggle('is-recording', state.recording);
    ui.sessionButtonIcon.textContent = state.recording ? '■' : '●';
    ui.sessionButtonLabel.textContent = state.stopping ? 'Arrêt…' : state.recording ? 'Arrêter la session' : 'Démarrer la session';
    ui.previewPill.innerHTML = state.recording ? '<i></i> EN RECORD' : '<i></i> APERÇU';
    ui.statusDot.className = `status-dot${state.recording ? ' recording' : state.stream ? ' online' : ''}`;
    ui.cameraStatus.textContent = state.recording ? 'Session en cours' : state.stream ? 'Caméra active' : 'Caméra hors ligne';
  }

  async function toggleSession() {
    if (state.recording) {
      stopSession();
      return;
    }
    if (!state.stream) await startCamera();
    if (!state.stream) return;
    startRecording();
  }

  function startRecording() {
    if (!window.MediaRecorder) {
      toast('MediaRecorder n’est pas disponible dans ce navigateur.', 'error');
      return;
    }
    let recordStream;
    let composed = true;
    try {
      if (typeof ui.canvas.captureStream === 'function') {
        recordStream = ui.canvas.captureStream(30);
        state.stream.getAudioTracks().forEach((track) => recordStream.addTrack(track));
      } else {
        recordStream = state.stream.clone();
        composed = false;
      }
      const types = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
      const mimeType = typeof MediaRecorder.isTypeSupported === 'function' ? types.find((type) => MediaRecorder.isTypeSupported(type)) : '';
      state.recorder = new MediaRecorder(recordStream, mimeType ? { mimeType } : undefined);
    } catch (error) {
      toast(`Enregistrement impossible : ${error.message}`, 'error');
      return;
    }
    const recorder = state.recorder;
    state.recordStream = recordStream;
    state.recordChunks = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size) state.recordChunks.push(event.data);
    };
    recorder.onerror = () => {
      state.stopping = false;
      state.recording = false;
      window.clearInterval(state.recordingTimer);
      window.clearInterval(state.photoTimer);
      state.recordingTimer = null;
      state.photoTimer = null;
      updateSessionUI();
      toast('Une erreur est survenue pendant l’enregistrement.', 'error');
    };
    recorder.onstop = () => {
      const blob = new Blob(state.recordChunks, { type: recorder.mimeType || 'video/webm' });
      state.recording = false;
      state.stopping = false;
      state.recorder = null;
      state.recordStream = null;
      window.clearInterval(state.recordingTimer);
      window.clearInterval(state.photoTimer);
      state.recordingTimer = null;
      state.photoTimer = null;
      updateSessionUI();
      if (blob.size) {
        addCapture(blob, 'video');
        openModal('reviewModal');
        renderReview();
      } else {
        toast('La vidéo est vide. Réessayez la session.', 'error');
      }
    };
    recorder.start(250);
    state.recording = true;
    state.stopping = false;
    state.recordingStartedAt = Date.now();
    updateSessionUI();
    updateRecordingTime();
    state.recordingTimer = window.setInterval(updateRecordingTime, 1000);
    restartPhotoTimer();
    if (!composed) toast('Aperçu composite non pris en charge : la vidéo brute est enregistrée.', 'error');
    else toast('Session lancée : vidéo et photos automatiques sont sous votre contrôle.', 'success');
  }

  function stopSession() {
    if (!state.recording && !state.recorder) return;
    state.stopping = true;
    window.clearInterval(state.photoTimer);
    state.photoTimer = null;
    updateSessionUI();
    if (state.recorder && state.recorder.state !== 'inactive') state.recorder.stop();
    else {
      state.recording = false;
      state.stopping = false;
      updateSessionUI();
    }
  }

  function updateRecordingTime() {
    const elapsed = Math.max(0, Math.floor((Date.now() - state.recordingStartedAt) / 1000));
    const minutes = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const seconds = String(elapsed % 60).padStart(2, '0');
    ui.recordingTime.textContent = `${minutes}:${seconds}`;
  }

  function restartPhotoTimer() {
    window.clearInterval(state.photoTimer);
    state.photoTimer = null;
    if (state.recording && settings.continuousPhotos) {
      state.photoTimer = window.setInterval(() => capturePhoto(true), Math.max(500, Number(settings.photoInterval) || 1000));
    }
  }

  function capturePhoto(auto = false) {
    if (!state.stream) {
      if (!auto) toast('Activez d’abord la caméra.', 'error');
      return;
    }
    if (state.photoPending) return;
    state.photoPending = true;
    ui.canvas.toBlob((blob) => {
      state.photoPending = false;
      if (blob) addCapture(blob, 'photo');
      else if (!auto) toast('La photo n’a pas pu être créée.', 'error');
    }, 'image/jpeg', 0.92);
  }

  function addCapture(blob, type) {
    const date = new Date();
    const extension = type === 'photo' ? 'jpg' : blob.type.includes('mp4') ? 'mp4' : 'webm';
    const capture = {
      id: `${date.getTime()}-${Math.random().toString(16).slice(2)}`,
      type, blob, url: URL.createObjectURL(blob), createdAt: date.toISOString(), selected: true,
      name: `jlcam-${type}-${date.toISOString().replace(/[:.]/g, '-')}.${extension}`
    };
    state.captures.push(capture);
    updateReviewUI();
    toast(`${type === 'photo' ? 'Photo' : 'Vidéo'} ajoutée à la sélection.`, 'success');
  }

  function updateReviewUI() {
    ui.reviewCount.textContent = state.captures.length;
    if (!ui.reviewGrid) return;
    renderReview();
  }

  function renderReview() {
    ui.reviewGrid.replaceChildren();
    if (!state.captures.length) {
      const empty = document.createElement('div');
      empty.className = 'review-empty';
      const title = document.createElement('strong');
      title.textContent = 'Votre sélection est vide';
      const text = document.createElement('span');
      text.textContent = 'Prenez une photo ou lancez une session pour commencer.';
      empty.append(title, text);
      ui.reviewGrid.append(empty);
      return;
    }
    state.captures.forEach((capture) => {
      const card = document.createElement('article');
      card.className = `review-card ${capture.selected ? 'selected' : 'not-selected'}`;
      const media = document.createElement('div');
      media.className = 'review-media';
      if (capture.type === 'photo') {
        const image = document.createElement('img');
        image.src = capture.url;
        image.alt = `Photo ${capture.name}`;
        media.append(image);
      } else {
        const video = document.createElement('video');
        video.src = capture.url;
        video.controls = true;
        video.preload = 'metadata';
        media.append(video);
      }
      const info = document.createElement('div');
      info.className = 'review-info';
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = capture.selected;
      checkbox.addEventListener('change', () => {
        capture.selected = checkbox.checked;
        card.classList.toggle('selected', capture.selected);
        card.classList.toggle('not-selected', !capture.selected);
      });
      const labelText = document.createElement('span');
      labelText.textContent = 'Conserver';
      const meta = document.createElement('small');
      meta.textContent = `${capture.type === 'photo' ? 'Photo' : 'Vidéo'} · ${new Date(capture.createdAt).toLocaleString('fr-FR')}`;
      labelText.append(meta);
      label.append(checkbox, labelText);
      const remove = document.createElement('button');
      remove.className = 'remove-capture';
      remove.type = 'button';
      remove.textContent = 'Supprimer';
      remove.addEventListener('click', () => removeCapture(capture.id));
      info.append(label, remove);
      card.append(media, info);
      ui.reviewGrid.append(card);
    });
  }

  function setAllSelected(selected) {
    state.captures.forEach((capture) => { capture.selected = selected; });
    renderReview();
  }

  function removeCapture(id) {
    const capture = state.captures.find((item) => item.id === id);
    if (!capture) return;
    URL.revokeObjectURL(capture.url);
    state.captures = state.captures.filter((item) => item.id !== id);
    updateReviewUI();
  }

  function deleteUnselected() {
    const kept = state.captures.filter((capture) => capture.selected);
    if (kept.length === state.captures.length) {
      toast('Tous les éléments sont sélectionnés.', 'error');
      return;
    }
    state.captures.filter((capture) => !capture.selected).forEach((capture) => URL.revokeObjectURL(capture.url));
    state.captures = kept;
    updateReviewUI();
    toast(`${state.captures.length} élément(s) conservé(s) dans la sélection.`, 'success');
  }

  function clearReview() {
    if (state.recording) {
      toast('Arrêtez la session avant de vider la sélection.', 'error');
      return;
    }
    if (!state.captures.length) return;
    if (!window.confirm('Vider tous les éléments de cette sélection ?')) return;
    state.captures.forEach((capture) => URL.revokeObjectURL(capture.url));
    state.captures = [];
    updateReviewUI();
  }

  function exportSelected() {
    const selected = state.captures.filter((capture) => capture.selected);
    if (!selected.length) {
      toast('Sélectionnez au moins un élément à exporter.', 'error');
      return;
    }
    selected.forEach((capture, index) => {
      window.setTimeout(() => downloadUrl(capture.url, capture.name), index * 350);
    });
    toast(`${selected.length} élément(s) préparé(s) pour l’export.`, 'success');
  }

  function exportReport() {
    const selected = state.captures.filter((capture) => capture.selected);
    const report = {
      application: 'Jlcam', exportedAt: new Date().toISOString(),
      location: hasLocation() ? { latitude: Number(settings.latitude), longitude: Number(settings.longitude), radiusMeters: Number(settings.zoneRadius), accuracy: state.accuracy } : null,
      weather: state.weather, profile: { name: settings.personName, phones: settings.personPhones, email: settings.personEmail, signatureMode: settings.signatureMode, signatureText: settings.signatureText },
      overlay: { title: settings.title, note: settings.note, customFields: settings.customFields },
      captures: selected.map((capture) => ({ name: capture.name, type: capture.type, createdAt: capture.createdAt }))
    };
    downloadBlob(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }), 'jlcam-rapport.json');
    toast('Rapport JSON exporté.', 'success');
  }

  function downloadUrl(url, name) {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
  }

  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    downloadUrl(url, name);
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function drawFrame(timestamp) {
    const width = ui.canvas.width;
    const height = ui.canvas.height;
    context.clearRect(0, 0, width, height);
    if (state.stream && ui.video.readyState >= 2 && ui.video.videoWidth) drawVideoCover();
    else drawBackdrop(width, height, timestamp);
    drawSky(context, width, height, timestamp);
    drawMetadata(context, width, height);
    requestAnimationFrame(drawFrame);
  }

  function drawVideoCover() {
    const video = ui.video;
    const canvasRatio = ui.canvas.width / ui.canvas.height;
    const videoRatio = video.videoWidth / video.videoHeight;
    let sx = 0;
    let sy = 0;
    let sw = video.videoWidth;
    let sh = video.videoHeight;
    if (videoRatio > canvasRatio) {
      sw = video.videoHeight * canvasRatio;
      sx = (video.videoWidth - sw) / 2;
    } else {
      sh = video.videoWidth / canvasRatio;
      sy = (video.videoHeight - sh) / 2;
    }
    context.drawImage(video, sx, sy, sw, sh, 0, 0, ui.canvas.width, ui.canvas.height);
  }

  function drawBackdrop(width, height, timestamp) {
    const night = !isDaytime();
    const gradient = context.createLinearGradient(0, 0, width, height);
    if (night) {
      gradient.addColorStop(0, '#050817');
      gradient.addColorStop(0.55, '#11183a');
      gradient.addColorStop(1, '#251b45');
    } else {
      gradient.addColorStop(0, '#182b52');
      gradient.addColorStop(0.55, '#31527a');
      gradient.addColorStop(1, '#b08078');
    }
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
    const glow = context.createRadialGradient(width * 0.75, height * 0.2, 0, width * 0.75, height * 0.2, width * 0.65);
    glow.addColorStop(0, night ? 'rgba(139,92,246,0.18)' : 'rgba(251,191,36,0.2)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = 'rgba(255,255,255,0.035)';
    context.lineWidth = 1;
    const grid = Math.max(40, width / 20);
    for (let x = 0; x < width; x += grid) {
      context.beginPath(); context.moveTo(x, 0); context.lineTo(x, height); context.stroke();
    }
    for (let y = 0; y < height; y += grid) {
      context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke();
    }
  }

  function isDaytime() {
    if (state.weather && Number.isFinite(Number(state.weather.is_day))) return Number(state.weather.is_day) === 1;
    const hour = new Date().getHours();
    return hour >= 6 && hour < 19;
  }

  function getCondition() {
    if (settings.weatherMode !== 'auto') return settings.weatherMode;
    if (!state.weather) return 'clouds';
    return conditionFromCode(Number(state.weather.weather_code));
  }

  function conditionFromCode(code) {
    if (code === 0 || code === 1) return 'clear';
    if (code === 2 || code === 3) return 'clouds';
    if (code === 45 || code === 48) return 'fog';
    if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'rain';
    if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow';
    if ([95, 96, 99].includes(code)) return 'storm';
    return 'clouds';
  }

  function weatherLabel(code) {
    const labels = { 0: 'Ciel dégagé', 1: 'Plutôt dégagé', 2: 'Partiellement nuageux', 3: 'Couvert', 45: 'Brouillard', 48: 'Brouillard givrant', 51: 'Bruine légère', 53: 'Bruine', 55: 'Bruine dense', 61: 'Pluie faible', 63: 'Pluie', 65: 'Forte pluie', 71: 'Neige faible', 73: 'Neige', 75: 'Forte neige', 80: 'Averses', 81: 'Averses', 82: 'Violentes averses', 85: 'Averses de neige', 86: 'Averses de neige', 95: 'Orage', 96: 'Orage avec grêle', 99: 'Orage avec grêle' };
    return labels[code] || 'Conditions variables';
  }

  function getEffectEnabled(name) {
    const key = `effect${name.charAt(0).toUpperCase()}${name.slice(1)}`;
    if (!settings.effectsAuto) return Boolean(settings[key]);
    const condition = getCondition();
    const night = !isDaytime();
    if (name === 'clouds') return ['clouds', 'rain', 'storm', 'snow', 'fog'].includes(condition);
    if (name === 'rain') return ['rain', 'storm'].includes(condition);
    if (name === 'snow') return condition === 'snow';
    if (name === 'fog') return condition === 'fog';
    if (name === 'lightning') return condition === 'storm';
    if (name === 'stars') return night;
    if (name === 'wind') return condition === 'storm' || condition === 'rain' || Number(state.weather?.wind_speed_10m) > 20;
    if (name === 'rainbow') return Boolean(settings.effectRainbow);
    return Boolean(settings[key]);
  }

  function syncEffectControls() {
    ['Clouds', 'Rain', 'Snow', 'Fog', 'Lightning', 'Stars', 'Wind', 'Rainbow'].forEach((name) => {
      const input = document.querySelector(`[data-setting="effect${name}"]`);
      if (!input) return;
      input.checked = getEffectEnabled(name.toLowerCase());
      input.disabled = Boolean(settings.effectsAuto) && name !== 'Rainbow';
    });
  }

  function drawSky(ctx, width, height, timestamp) {
    const time = timestamp / 1000;
    const night = !isDaytime();
    const condition = getCondition();
    if (night && getEffectEnabled('stars')) drawStars(ctx, width, height, time);
    if (night && getEffectEnabled('stars')) drawMoon(ctx, width, height, time);
    if (!night) drawSun(ctx, width, height, time);
    if (getEffectEnabled('clouds')) drawClouds(ctx, width, height, time, condition);
    if (getEffectEnabled('rain')) drawRain(ctx, width, height, time);
    if (getEffectEnabled('snow')) drawSnow(ctx, width, height, time);
    if (getEffectEnabled('fog')) drawFog(ctx, width, height, time);
    if (getEffectEnabled('wind')) drawWind(ctx, width, height, time);
    if (getEffectEnabled('lightning')) drawLightning(ctx, width, height, time);
    if (getEffectEnabled('rainbow')) drawRainbow(ctx, width, height);
  }

  function seeded(value) {
    const result = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
    return result - Math.floor(result);
  }

  function drawStars(ctx, width, height, time) {
    ctx.save();
    for (let index = 0; index < 95; index += 1) {
      const x = seeded(index + 4) * width;
      const y = seeded(index + 104) * height * 0.78;
      const radius = (0.6 + seeded(index + 204) * 1.8) * Math.max(0.6, width / 1280);
      const alpha = 0.25 + (Math.sin(time * (0.7 + seeded(index)) + index) + 1) * 0.25;
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawSun(ctx, width, height, time) {
    const now = new Date();
    const progress = Math.min(1, Math.max(0, (now.getHours() + now.getMinutes() / 60 - 6) / 13));
    const x = width * (0.12 + progress * 0.76);
    const y = height * (0.38 - Math.sin(progress * Math.PI) * 0.25);
    const radius = Math.min(width, height) * 0.055;
    ctx.save();
    const glow = ctx.createRadialGradient(x, y, radius * 0.2, x, y, radius * 3.2);
    glow.addColorStop(0, 'rgba(254,240,138,0.65)');
    glow.addColorStop(0.35, 'rgba(251,191,36,0.18)');
    glow.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, radius * 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(254,240,138,0.35)';
    ctx.lineWidth = Math.max(1, radius * 0.07);
    for (let index = 0; index < 12; index += 1) {
      const angle = index * Math.PI / 6 + time * 0.025;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(angle) * radius * 1.35, y + Math.sin(angle) * radius * 1.35);
      ctx.lineTo(x + Math.cos(angle) * radius * 1.75, y + Math.sin(angle) * radius * 1.75);
      ctx.stroke();
    }
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawMoon(ctx, width, height, time) {
    const now = new Date();
    const progress = Math.min(1, Math.max(0, (now.getHours() + now.getMinutes() / 60 - 18) / 12));
    const x = width * (0.16 + ((progress + 0.5) % 1) * 0.68);
    const y = height * (0.25 + Math.sin(progress * Math.PI) * 0.08);
    const radius = Math.min(width, height) * 0.047;
    const knownNewMoon = Date.UTC(2000, 0, 6, 18, 14);
    const phase = (((now.getTime() - knownNewMoon) / 86400000 / 29.53058882) % 1 + 1) % 1;
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.fillStyle = 'rgba(15,23,42,0.88)';
    const shadowOffset = Math.cos(phase * Math.PI * 2) * radius * 1.25;
    ctx.beginPath(); ctx.arc(x + shadowOffset, y - radius * 0.08, radius * 1.03, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(226,232,240,0.22)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, radius * 1.35 + Math.sin(time) * 2, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  function drawClouds(ctx, width, height, time, condition) {
    const count = condition === 'clouds' ? 7 : 10;
    const scale = Math.max(0.55, width / 1280);
    ctx.save();
    for (let index = 0; index < count; index += 1) {
      const speed = 8 + seeded(index + 8) * 18;
      const x = ((seeded(index + 30) * (width + 400) + time * speed) % (width + 400)) - 200;
      const y = height * (0.08 + seeded(index + 60) * 0.38);
      const cloudScale = scale * (0.65 + seeded(index + 90) * 0.8);
      ctx.fillStyle = condition === 'storm' ? 'rgba(71,85,105,0.32)' : 'rgba(226,232,240,0.18)';
      ctx.beginPath();
      ctx.ellipse(x, y, 72 * cloudScale, 22 * cloudScale, 0, 0, Math.PI * 2);
      ctx.ellipse(x - 38 * cloudScale, y + 5 * cloudScale, 42 * cloudScale, 18 * cloudScale, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 42 * cloudScale, y + 7 * cloudScale, 48 * cloudScale, 17 * cloudScale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawRain(ctx, width, height, time) {
    ctx.save();
    ctx.strokeStyle = 'rgba(147,197,253,0.42)';
    ctx.lineWidth = Math.max(1, width / 1280);
    const count = Math.floor(width / 10);
    for (let index = 0; index < count; index += 1) {
      const x = (seeded(index + 300) * (width + 100) + time * 90) % (width + 100) - 50;
      const y = (seeded(index + 500) * height + time * (360 + seeded(index) * 240)) % height;
      const length = 12 + seeded(index + 700) * 22;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - length * 0.25, y + length); ctx.stroke();
    }
    ctx.restore();
  }

  function drawSnow(ctx, width, height, time) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    const count = Math.floor(width / 18);
    for (let index = 0; index < count; index += 1) {
      const x = (seeded(index + 800) * width + Math.sin(time + index) * 25 + time * 12) % width;
      const y = (seeded(index + 900) * height + time * (25 + seeded(index) * 35)) % height;
      const radius = 1.5 + seeded(index + 1000) * 3;
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawFog(ctx, width, height, time) {
    ctx.save();
    for (let index = 0; index < 5; index += 1) {
      const y = height * (0.25 + index * 0.14) + Math.sin(time * 0.3 + index) * 12;
      const gradient = ctx.createLinearGradient(0, y, width, y);
      gradient.addColorStop(0, 'rgba(226,232,240,0)');
      gradient.addColorStop(0.5, 'rgba(226,232,240,0.13)');
      gradient.addColorStop(1, 'rgba(226,232,240,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, y, width, height * 0.09);
    }
    ctx.restore();
  }

  function drawWind(ctx, width, height, time) {
    ctx.save();
    ctx.strokeStyle = 'rgba(165,243,252,0.18)';
    ctx.lineWidth = 1.5;
    for (let index = 0; index < 14; index += 1) {
      const y = seeded(index + 1100) * height;
      const x = (seeded(index + 1200) * width + time * (70 + index * 3)) % (width + 180) - 90;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 35, y - 8, x + 85, y); ctx.stroke();
    }
    ctx.restore();
  }

  function drawLightning(ctx, width, height, time) {
    const flash = Math.sin(time * 1.7) > 0.985 || Math.sin(time * 3.1) > 0.992;
    if (!flash) return;
    ctx.save();
    ctx.fillStyle = 'rgba(224,242,254,0.16)'; ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(254,252,232,0.9)'; ctx.lineWidth = Math.max(2, width / 500);
    const x = width * 0.72;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x - 30, height * 0.22); ctx.lineTo(x + 8, height * 0.25); ctx.lineTo(x - 45, height * 0.52); ctx.stroke();
    ctx.restore();
  }

  function drawRainbow(ctx, width, height) {
    const colors = ['#f87171', '#fb923c', '#facc15', '#4ade80', '#60a5fa', '#a78bfa'];
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.lineWidth = Math.max(5, width / 130);
    colors.forEach((color, index) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 1.12, width * (0.43 - index * 0.012), Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    });
    ctx.restore();
  }

  function drawMetadata(ctx, width, height) {
    const lines = getMetadataLines();
    const showCompass = settings.showCompass;
    const signature = getSignatureLine();
    if (!lines.length && !signature && !showCompass) return;
    const scale = Math.max(0.42, Math.min(width / 1280, height / 720) * Number(settings.overlayScale || 1));
    const margin = 28 * scale;
    const maxTextWidth = Math.min(width * 0.72, 610 * scale);
    const items = [];
    lines.forEach((line) => {
      const isTitle = line.kind === 'title';
      const isClock = line.kind === 'clock';
      const fontSize = (isTitle ? 29 : isClock ? 28 : 19) * scale;
      const font = `${isTitle ? 800 : isClock ? 750 : 550} ${fontSize}px Inter, Arial, sans-serif`;
      ctx.font = font;
      wrapText(ctx, line.text, maxTextWidth).forEach((text) => items.push({ text, font, fontSize, kind: line.kind }));
    });
    if (signature) {
      if (signature.image) items.push({ image: signature.image, kind: 'signature-image', fontSize: 58 * scale });
      else items.push({ text: signature.text, font: `italic 600 ${25 * scale}px ${signature.font}`, fontSize: 25 * scale, kind: 'signature' });
    }
    if (!items.length) {
      if (showCompass) drawCompassOverlay(ctx, width, height, scale);
      return;
    }
    const lineHeight = (item) => item.kind === 'signature-image' ? item.fontSize + 12 * scale : item.fontSize * 1.35;
    const textHeight = items.reduce((total, item) => total + lineHeight(item), 0);
    const boxHeight = Math.max(76 * scale, textHeight + 38 * scale);
    const boxWidth = Math.min(width - margin * 2, Math.max(250 * scale, maxTextWidth + 42 * scale));
    const x = settings.overlayPosition.endsWith('left') ? margin : width - margin - boxWidth;
    const y = settings.overlayPosition.startsWith('top') ? margin : height - margin - boxHeight;
    const theme = getOverlayTheme();
    ctx.save();
    if (settings.overlayTheme !== 'minimal') {
      roundedRect(ctx, x, y, boxWidth, boxHeight, 15 * scale);
      ctx.fillStyle = theme.background; ctx.fill();
      ctx.strokeStyle = theme.border; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = settings.accentColor;
      roundedRect(ctx, x, y + 14 * scale, 4 * scale, boxHeight - 28 * scale, 2 * scale); ctx.fill();
    }
    let cursorY = y + 20 * scale;
    const textX = x + 20 * scale;
    items.forEach((item) => {
      if (item.image) {
        const imageHeight = item.fontSize;
        const imageWidth = Math.min(boxWidth - 40 * scale, imageHeight * 3.2);
        ctx.drawImage(item.image, textX, cursorY, imageWidth, imageHeight);
        cursorY += lineHeight(item);
        return;
      }
      ctx.font = item.font;
      ctx.fillStyle = item.kind === 'title' ? theme.title : item.kind === 'muted' ? theme.muted : theme.text;
      ctx.textBaseline = 'top';
      ctx.fillText(item.text, textX, cursorY, boxWidth - 38 * scale);
      cursorY += lineHeight(item);
    });
    ctx.restore();
    if (showCompass) drawCompassOverlay(ctx, width, height, scale);
  }

  function getMetadataLines() {
    const lines = [];
    const now = new Date();
    if (settings.showTitleNote) {
      if (settings.title) lines.push({ text: settings.title, kind: 'title' });
      if (settings.note) lines.push({ text: settings.note, kind: 'muted' });
    }
    if (settings.showClock) lines.push({ text: formatTime(now), kind: 'clock' });
    if (settings.showDate) lines.push({ text: formatDate(now), kind: 'muted' });
    if (settings.showLocation) lines.push({ text: hasLocation() ? formatCoordinates(Number(settings.latitude), Number(settings.longitude)) : 'Position non définie', kind: 'muted' });
    if (settings.showWeather) lines.push({ text: weatherOverlayText(), kind: 'muted' });
    if (settings.showIdentity) {
      const identity = [settings.personName, settings.personPhones, settings.personEmail].filter(Boolean).join(' · ');
      lines.push({ text: identity || 'Identité non renseignée', kind: 'muted' });
    }
    if (settings.showCustom) {
      settings.customFields.forEach((field) => {
        if (field.title || field.value) lines.push({ text: `${field.title || 'Champ'} : ${field.value || '—'}`, kind: 'muted' });
      });
    }
    return lines;
  }

  function getSignatureLine() {
    if (!settings.showSignature) return null;
    if (settings.signatureMode === 'draw' && settings.signatureData) {
      const image = getSignatureImage();
      if (image) return { image };
    }
    if (settings.signatureMode === 'initials') {
      const initials = settings.signatureText || settings.personName.split(/\s+/).filter(Boolean).map((part) => part[0]).join('').slice(0, 4).toUpperCase();
      return initials ? { text: initials, font: 'cursive' } : null;
    }
    if (settings.signatureMode === 'typed' && settings.signatureText) return { text: settings.signatureText, font: settings.signatureFont };
    return null;
  }

  function getSignatureImage() {
    if (!settings.signatureData) return null;
    if (!signatureImage || signatureImage.src !== settings.signatureData) {
      signatureImage = new Image();
      signatureImage.src = settings.signatureData;
    }
    return signatureImage.complete && signatureImage.naturalWidth ? signatureImage : null;
  }

  function getOverlayTheme() {
    const themes = {
      glass: { background: 'rgba(5,10,20,0.68)', border: 'rgba(255,255,255,0.2)', text: '#f8fafc', muted: '#cbd5e1', title: '#ffffff' },
      dark: { background: 'rgba(2,6,23,0.9)', border: 'rgba(148,163,184,0.25)', text: '#f1f5f9', muted: '#94a3b8', title: '#ffffff' },
      light: { background: 'rgba(248,250,252,0.88)', border: 'rgba(15,23,42,0.15)', text: '#0f172a', muted: '#475569', title: '#020617' },
      minimal: { background: 'transparent', border: 'transparent', text: '#ffffff', muted: '#e2e8f0', title: '#ffffff' }
    };
    return themes[settings.overlayTheme] || themes.glass;
  }

  function roundedRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function wrapText(ctx, text, maxWidth) {
    const words = String(text).split(/\s+/).filter(Boolean);
    if (!words.length) return [''];
    const lines = [];
    let line = words[0];
    for (let index = 1; index < words.length; index += 1) {
      const test = `${line} ${words[index]}`;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = words[index];
      } else line = test;
    }
    lines.push(line);
    return lines;
  }

  function drawCompassOverlay(ctx, width, height, scale) {
    const radius = 47 * scale;
    const x = width - marginForCompass(width, scale) - radius;
    const y = settings.overlayPosition.startsWith('top') ? height - marginForCompass(height, scale) - radius : marginForCompass(height, scale) + radius;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(5,10,20,0.62)';
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e2e8f0'; ctx.font = `700 ${12 * scale}px Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', 0, -radius * 0.72); ctx.fillText('S', 0, radius * 0.72); ctx.fillText('O', -radius * 0.72, 0); ctx.fillText('E', radius * 0.72, 0);
    ctx.rotate(state.heading * Math.PI / 180);
    ctx.fillStyle = '#fb7185'; ctx.beginPath(); ctx.moveTo(0, -radius * 0.58); ctx.lineTo(-6 * scale, 5 * scale); ctx.lineTo(6 * scale, 5 * scale); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.moveTo(0, radius * 0.58); ctx.lineTo(-6 * scale, -5 * scale); ctx.lineTo(6 * scale, -5 * scale); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#f8fafc'; ctx.font = `700 ${12 * scale}px Arial`; ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(state.heading)}°`, x, y + radius + 17 * scale);
    ctx.restore();
  }

  function marginForCompass(size, scale) {
    return Math.max(28 * scale, size * 0.035);
  }

  function formatTime(date) {
    if (settings.timeFormat === 'compact') return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: settings.timeFormat === '12' });
  }

  function formatDate(date) {
    const formats = {
      long: { day: 'numeric', month: 'long', year: 'numeric' },
      short: { day: '2-digit', month: '2-digit', year: 'numeric' },
      iso: { year: 'numeric', month: '2-digit', day: '2-digit' },
      weekday: { weekday: 'short', day: 'numeric', month: 'short' }
    };
    return date.toLocaleDateString('fr-FR', formats[settings.dateFormat] || formats.long);
  }

  function updateClock() {
    ui.clockBadge.textContent = formatTime(new Date());
  }

  function hasLocation() {
    return settings.latitude !== null && settings.latitude !== '' && settings.longitude !== null && settings.longitude !== '' && Number.isFinite(Number(settings.latitude)) && Number.isFinite(Number(settings.longitude));
  }

  function formatCoordinates(lat, lng) {
    if (settings.coordFormat === 'decimal') return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    return `${toDMS(lat, 'N', 'S')} · ${toDMS(lng, 'E', 'O')}`;
  }

  function toDMS(value, positive, negative) {
    const direction = value >= 0 ? positive : negative;
    const absolute = Math.abs(value);
    const degrees = Math.floor(absolute);
    const minuteValue = (absolute - degrees) * 60;
    const minutes = Math.floor(minuteValue);
    const seconds = Math.round((minuteValue - minutes) * 60 * 10) / 10;
    return `${degrees}°${String(minutes).padStart(2, '0')}′${String(seconds).replace('.', ',')}″ ${direction}`;
  }

  function weatherOverlayText() {
    if (settings.weatherMode !== 'auto') return `Météo forcée · ${settings.weatherMode}`;
    if (!state.weather) return hasLocation() ? 'Météo en cours de chargement' : 'Définissez une zone pour la météo';
    const temperature = Number.isFinite(Number(state.weather.temperature_2m)) ? `${Math.round(Number(state.weather.temperature_2m))}°` : '—°';
    const wind = Number.isFinite(Number(state.weather.wind_speed_10m)) ? ` · ${Math.round(Number(state.weather.wind_speed_10m))} km/h` : '';
    const sunrise = formatDailyTime(state.weatherDaily?.sunrise?.[0]);
    const sunset = formatDailyTime(state.weatherDaily?.sunset?.[0]);
    const sunTimes = sunrise || sunset ? ` · ${sunrise || '—'} / ${sunset || '—'}` : '';
    return `${temperature} · ${weatherLabel(Number(state.weather.weather_code))}${wind}${sunTimes}`;
  }

  function formatDailyTime(value) {
    if (!value) return '';
    const match = String(value).match(/T(\d{2}:\d{2})/);
    return match ? match[1] : '';
  }

  function updateWeatherUI() {
    const condition = getCondition();
    const icons = { clear: isDaytime() ? '☀' : '☾', clouds: '☁', rain: '☂', storm: 'ϟ', snow: '❄', fog: '≋' };
    ui.weatherIcon.textContent = icons[condition] || '◌';
    if (settings.weatherMode !== 'auto') {
      const labels = { clear: 'Dégagé', clouds: 'Nuageux', rain: 'Pluie', storm: 'Orage', snow: 'Neige', fog: 'Brouillard' };
      ui.weatherTemp.textContent = '—°';
      ui.weatherCondition.textContent = `Simulation · ${labels[settings.weatherMode]}`;
      ui.weatherDetails.textContent = 'Mode manuel : les animations sont forcées.';
      return;
    }
    if (!hasLocation()) {
      ui.weatherTemp.textContent = '—°';
      ui.weatherCondition.textContent = 'Météo non chargée';
      ui.weatherDetails.textContent = 'Définissez une zone pour la météo locale.';
      return;
    }
    if (!state.weather) {
      ui.weatherTemp.textContent = '—°';
      ui.weatherCondition.textContent = 'Chargement de la météo…';
      ui.weatherDetails.textContent = 'Open-Meteo · aucune clé API requise.';
      return;
    }
    const current = state.weather;
    ui.weatherTemp.textContent = Number.isFinite(Number(current.temperature_2m)) ? `${Math.round(Number(current.temperature_2m))}°` : '—°';
    ui.weatherCondition.textContent = weatherLabel(Number(current.weather_code));
    const sunrise = formatDailyTime(state.weatherDaily?.sunrise?.[0]);
    const sunset = formatDailyTime(state.weatherDaily?.sunset?.[0]);
    const sunTimes = sunrise || sunset ? ` · Lever ${sunrise || '—'} · Coucher ${sunset || '—'}` : '';
    ui.weatherDetails.textContent = `Vent ${Math.round(Number(current.wind_speed_10m) || 0)} km/h · Humidité ${Math.round(Number(current.relative_humidity_2m) || 0)} % · Nuages ${Math.round(Number(current.cloud_cover) || 0)} %${sunTimes}`;
  }

  async function fetchWeather() {
    if (settings.weatherMode !== 'auto') {
      applyManualWeather();
      return;
    }
    if (!hasLocation()) {
      state.weather = null;
      updateWeatherUI();
      toast('Définissez d’abord une zone ou utilisez le GPS.', 'error');
      return;
    }
    const request = ++weatherRequest;
    updateWeatherUI();
    const params = new URLSearchParams({
      latitude: String(settings.latitude), longitude: String(settings.longitude),
      current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m',
      daily: 'sunrise,sunset', timezone: 'auto', forecast_days: '1'
    });
    try {
      const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (request !== weatherRequest) return;
      state.weather = data.current;
      state.weatherDaily = data.daily;
      updateWeatherUI();
      toast('Météo locale actualisée.', 'success');
    } catch (error) {
      if (request !== weatherRequest) return;
      state.weather = null;
      updateWeatherUI();
      toast(`Météo indisponible : ${error.message}`, 'error');
    }
  }

  function applyManualWeather() {
    weatherRequest += 1;
    const hour = new Date().getHours();
    const presets = {
      clear: { weather_code: 0, temperature_2m: 24, wind_speed_10m: 8, relative_humidity_2m: 35, cloud_cover: 5 },
      clouds: { weather_code: 3, temperature_2m: 18, wind_speed_10m: 14, relative_humidity_2m: 65, cloud_cover: 90 },
      rain: { weather_code: 63, temperature_2m: 14, wind_speed_10m: 22, relative_humidity_2m: 85, cloud_cover: 95 },
      storm: { weather_code: 95, temperature_2m: 17, wind_speed_10m: 38, relative_humidity_2m: 90, cloud_cover: 100 },
      snow: { weather_code: 73, temperature_2m: -2, wind_speed_10m: 16, relative_humidity_2m: 80, cloud_cover: 90 },
      fog: { weather_code: 45, temperature_2m: 11, wind_speed_10m: 5, relative_humidity_2m: 95, cloud_cover: 70 }
    };
    state.weather = { ...presets[settings.weatherMode], is_day: hour >= 6 && hour < 19 ? 1 : 0 };
    updateWeatherUI();
    syncEffectControls();
  }

  function syncLocationInputs() {
    ui.latitude.value = settings.latitude ?? '';
    ui.longitude.value = settings.longitude ?? '';
    ui.zoneRadius.value = settings.zoneRadius;
    if (ui.mapLat) ui.mapLat.value = settings.latitude ?? '';
    if (ui.mapLng) ui.mapLng.value = settings.longitude ?? '';
    if (ui.mapRadius) ui.mapRadius.value = settings.zoneRadius;
  }

  function updateLocationUI() {
    if (hasLocation()) {
      const lat = Number(settings.latitude);
      const lng = Number(settings.longitude);
      ui.locationBadge.textContent = `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
      ui.locationReadout.textContent = `${formatCoordinates(lat, lng)} · rayon ${settings.zoneRadius} m${state.accuracy ? ` · précision ±${Math.round(state.accuracy)} m` : ''}`;
    } else {
      ui.locationBadge.textContent = 'Zone non définie';
      ui.locationReadout.textContent = 'Aucune position enregistrée';
    }
  }

  function setLocation(lat, lng, accuracy = null) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      toast('Coordonnées invalides.', 'error');
      return;
    }
    settings.latitude = Number(lat.toFixed(6));
    settings.longitude = Number(lng.toFixed(6));
    state.accuracy = accuracy;
    saveSettings();
    syncLocationInputs();
    updateLocationUI();
    fetchWeather();
    if (state.map) setMapZone(settings.latitude, settings.longitude);
  }

  function applyManualLocation() {
    if (ui.latitude.value === '' || ui.longitude.value === '') {
      toast('Saisissez une latitude et une longitude.', 'error');
      return;
    }
    const lat = Number(ui.latitude.value);
    const lng = Number(ui.longitude.value);
    settings.zoneRadius = Math.max(1, Number(ui.zoneRadius.value) || 150);
    setLocation(lat, lng, state.accuracy);
  }

  function useGeolocation() {
    if (!navigator.geolocation) {
      toast('La géolocalisation n’est pas disponible sur cet appareil.', 'error');
      return;
    }
    ui.useGeolocation.disabled = true;
    navigator.geolocation.getCurrentPosition((position) => {
      setLocation(position.coords.latitude, position.coords.longitude, position.coords.accuracy);
      toast('Position GPS enregistrée.', 'success');
      ui.useGeolocation.disabled = false;
    }, (error) => {
      toast(`GPS indisponible : ${error.message}`, 'error');
      ui.useGeolocation.disabled = false;
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  }

  function updateGeoTracking() {
    if (!settings.trackingLocation) {
      if (geoWatch !== null) navigator.geolocation?.clearWatch(geoWatch);
      geoWatch = null;
      return;
    }
    if (!navigator.geolocation) {
      settings.trackingLocation = false;
      saveSettings();
      syncControls();
      toast('La géolocalisation n’est pas disponible.', 'error');
      return;
    }
    if (geoWatch !== null) return;
    geoWatch = navigator.geolocation.watchPosition((position) => {
      setLocation(position.coords.latitude, position.coords.longitude, position.coords.accuracy);
    }, (error) => {
      toast(`Suivi GPS arrêté : ${error.message}`, 'error');
      geoWatch = null;
      settings.trackingLocation = false;
      saveSettings();
      syncControls();
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 });
  }

  function openMap() {
    openModal('mapModal');
    window.setTimeout(() => {
      initializeMap();
      if (state.map) state.map.invalidateSize();
    }, 60);
  }

  function initializeMap() {
    if (!window.L) {
      ui.mapStatus.textContent = 'La librairie de carte n’a pas pu être chargée. Vous pouvez saisir les coordonnées manuellement.';
      return;
    }
    if (!state.map) {
      const center = hasLocation() ? [Number(settings.latitude), Number(settings.longitude)] : [20, 0];
      state.map = L.map(ui.mapContainer).setView(center, hasLocation() ? 13 : 2);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(state.map);
      state.map.on('click', (event) => setMapZone(event.latlng.lat, event.latlng.lng));
    }
    const lat = hasLocation() ? Number(settings.latitude) : state.map.getCenter().lat;
    const lng = hasLocation() ? Number(settings.longitude) : state.map.getCenter().lng;
    ui.mapRadius.value = settings.zoneRadius;
    setMapZone(lat, lng);
    ui.mapStatus.textContent = 'Carte OpenStreetMap · cliquez pour déplacer le centre de la zone.';
  }

  function setMapZone(lat, lng) {
    ui.mapLat.value = Number(lat).toFixed(6);
    ui.mapLng.value = Number(lng).toFixed(6);
    if (!state.map || !window.L) return;
    const center = [Number(lat), Number(lng)];
    const radius = Math.max(1, Number(ui.mapRadius.value) || Number(settings.zoneRadius) || 150);
    if (!state.marker) {
      state.marker = L.marker(center, { draggable: true }).addTo(state.map);
      state.marker.on('drag', (event) => {
        const position = event.target.getLatLng();
        ui.mapLat.value = position.lat.toFixed(6);
        ui.mapLng.value = position.lng.toFixed(6);
        if (state.circle) state.circle.setLatLng(position);
      });
    } else state.marker.setLatLng(center);
    if (!state.circle) {
      state.circle = L.circle(center, { radius, color: '#8b5cf6', weight: 2, fillColor: '#8b5cf6', fillOpacity: 0.16 }).addTo(state.map);
    } else {
      state.circle.setLatLng(center);
      state.circle.setRadius(radius);
    }
  }

  function applyMapZone() {
    const lat = Number(ui.mapLat.value);
    const lng = Number(ui.mapLng.value);
    settings.zoneRadius = Math.max(1, Number(ui.mapRadius.value) || 150);
    setLocation(lat, lng, state.accuracy);
    closeModal('mapModal');
    toast('Zone centrale mise à jour.', 'success');
  }

  async function enableCompass() {
    if (!('DeviceOrientationEvent' in window)) {
      ui.compassStatus.textContent = 'Capteur indisponible · utilisez le cap manuel';
      toast('Ce navigateur ne fournit pas de boussole. Utilisez le curseur de cap manuel.', 'error');
      return;
    }
    try {
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        const permission = await DeviceOrientationEvent.requestPermission();
        if (permission !== 'granted') throw new Error('permission refusée');
      }
      if (!state.compassListening) {
        window.addEventListener('deviceorientation', handleOrientation);
        window.addEventListener('orientationabsolute', handleOrientation);
        state.compassListening = true;
      }
      ui.compassStatus.textContent = 'Capteur activé · bougez l’appareil';
      toast('Capteur de boussole activé.', 'success');
    } catch (error) {
      ui.compassStatus.textContent = 'Permission refusée · cap manuel disponible';
      toast(`Capteur indisponible : ${error.message}`, 'error');
    }
  }

  function handleOrientation(event) {
    let heading = event.webkitCompassHeading;
    if (!Number.isFinite(heading) && Number.isFinite(event.alpha)) heading = 360 - event.alpha;
    if (!Number.isFinite(heading)) return;
    state.heading = (heading + 360) % 360;
    settings.manualHeading = state.heading;
    ui.manualHeading.value = state.heading;
    ui.headingOutput.textContent = `${Math.round(state.heading)}°`;
    ui.compassStatus.textContent = `Capteur · ${Math.round(state.heading)}°`;
  }

  function addCustomField() {
    settings.customFields.push({ id: Date.now(), title: 'Nouveau champ', value: '' });
    saveSettings();
    renderCustomFields();
    const inputs = ui.customFields.querySelectorAll('input');
    inputs[inputs.length - 2]?.focus();
  }

  function renderCustomFields() {
    ui.customFields.replaceChildren();
    if (!settings.customFields.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-fields';
      empty.textContent = 'Ajoutez un titre et une valeur, puis activez « Champs libres ».';
      ui.customFields.append(empty);
      return;
    }
    settings.customFields.forEach((field) => {
      const row = document.createElement('div');
      row.className = 'custom-field';
      const title = document.createElement('input');
      title.value = field.title || '';
      title.placeholder = 'Titre personnel';
      title.setAttribute('aria-label', 'Titre du champ libre');
      const value = document.createElement('input');
      value.value = field.value || '';
      value.placeholder = 'Valeur';
      value.setAttribute('aria-label', 'Valeur du champ libre');
      const remove = document.createElement('button');
      remove.className = 'remove-field';
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Supprimer le champ');
      const update = () => {
        field.title = title.value;
        field.value = value.value;
        saveSettings();
      };
      title.addEventListener('input', update);
      value.addEventListener('input', update);
      remove.addEventListener('click', () => {
        settings.customFields = settings.customFields.filter((item) => item.id !== field.id);
        saveSettings();
        renderCustomFields();
      });
      row.append(title, value, remove);
      ui.customFields.append(row);
    });
  }

  function setupSignaturePad() {
    const canvas = ui.signaturePad;
    const ctx = canvas.getContext('2d');
    let drawing = false;
    const clear = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#111827'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    };
    clear();
    const point = (event) => {
      const rect = canvas.getBoundingClientRect();
      return { x: (event.clientX - rect.left) * canvas.width / rect.width, y: (event.clientY - rect.top) * canvas.height / rect.height };
    };
    canvas.addEventListener('pointerdown', (event) => {
      drawing = true;
      canvas.setPointerCapture(event.pointerId);
      const position = point(event);
      ctx.beginPath(); ctx.moveTo(position.x, position.y);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!drawing) return;
      const position = point(event);
      ctx.lineTo(position.x, position.y); ctx.stroke();
    });
    const stop = () => { drawing = false; };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('pointerleave', stop);
    if (settings.signatureData) loadSignatureIntoPad(settings.signatureData);
  }

  function importSignature() {
    const file = ui.signatureFile.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('Choisissez un fichier image.', 'error');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast('L’image doit faire moins de 8 Mo.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      settings.signatureData = reader.result;
      settings.signatureMode = 'draw';
      signatureImage = null;
      saveSettings();
      syncControls();
      loadSignatureIntoPad(reader.result);
      toast('Signature importée et enregistrée localement.', 'success');
    };
    reader.onerror = () => toast('Impossible de lire cette image.', 'error');
    reader.readAsDataURL(file);
    ui.signatureFile.value = '';
  }

  function loadSignatureIntoPad(data) {
    const image = new Image();
    image.onload = () => {
      clearSignaturePad();
      const canvas = ui.signaturePad;
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    };
    image.src = data;
  }

  function clearSignaturePad() {
    const canvas = ui.signaturePad;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function clearSignature() {
    clearSignaturePad();
    settings.signatureData = '';
    signatureImage = null;
    saveSettings();
    toast('Signature effacée de cet appareil.');
  }

  function saveSignature() {
    settings.signatureData = ui.signaturePad.toDataURL('image/png');
    settings.signatureMode = 'draw';
    signatureImage = null;
    saveSettings();
    syncControls();
    toast('Signature enregistrée localement.', 'success');
  }

  function syncSignatureFields() {
    ui.signatureDrawArea.hidden = settings.signatureMode !== 'draw';
    ui.typedSignatureFields.hidden = !['initials', 'typed'].includes(settings.signatureMode);
  }
})();
