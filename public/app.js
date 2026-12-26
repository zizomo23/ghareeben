(() => {
  // Views
  const views = {
    onboarding: document.getElementById('onboarding-view'),
    lobby: document.getElementById('lobby-view'),
    searching: document.getElementById('searching-view'),
    chat: document.getElementById('chat-view')
  };

  // Onboarding Elements
  const obProgressFill = document.getElementById('onboarding-progress-fill');
  const obStepLabel = document.getElementById('onboarding-step-label');
  const obSteps = document.querySelectorAll('.onboarding-step');
  const obAliasInput = document.getElementById('ob-alias-input');
  const obHideNameBtn = document.getElementById('ob-hide-name-btn');
  const obCountrySelect = document.getElementById('ob-country-select');
  const obHideCountryBtn = document.getElementById('ob-hide-country-btn');
  const obGenderPills = document.querySelectorAll('#ob-gender-pills .gender-pill');
  const obAvatarPreview = document.getElementById('ob-avatar-preview');
  const obAvatarInput = document.getElementById('ob-avatar-input');
  const obAvatarBtn = document.getElementById('ob-avatar-btn');
  const obAvatarClear = document.getElementById('ob-avatar-clear');
  const obPrevBtn = document.getElementById('ob-prev-btn');
  const obSkipAllBtn = document.getElementById('ob-skip-all-btn');
  const obNextBtn = document.getElementById('ob-next-btn');

  // Header & Controls
  const brandHome = document.getElementById('brand-home');
  const openProfileBtn = document.getElementById('open-profile-btn');
  const headerProfileSummary = document.getElementById('header-profile-summary');
  const onlineCountEl = document.getElementById('online-count');
  const onlinePill = document.querySelector('.online-pill');
  // The live counter only appears once enough real people are online (so it never looks empty).
  const MIN_ONLINE_TO_SHOW = 10;
  const soundToggleBtn = document.getElementById('sound-toggle');
  const soundIconOn = document.getElementById('sound-icon-on');
  const soundIconOff = document.getElementById('sound-icon-off');
  const themeToggleBtn = document.getElementById('theme-toggle');
  const themeIconSun = document.getElementById('theme-icon-sun');
  const themeIconMoon = document.getElementById('theme-icon-moon');

  // Lobby Profile & Interests Elements
  const aliasInput = document.getElementById('alias-input');
  const hideNameBtn = document.getElementById('hide-name-btn');
  const countrySelect = document.getElementById('country-select');
  const hideCountryBtn = document.getElementById('hide-country-btn');
  const lobbyGenderPills = document.querySelectorAll('#lobby-gender-pills .gender-pill');
  const lobbyAvatarPreview = document.getElementById('lobby-avatar-preview');
  const lobbyAvatarInput = document.getElementById('lobby-avatar-input');
  const lobbyAvatarBtn = document.getElementById('lobby-avatar-btn');
  const lobbyAvatarClear = document.getElementById('lobby-avatar-clear');
  const interestInput = document.getElementById('interest-input');
  const addInterestBtn = document.getElementById('add-interest-btn');
  const selectedInterestsEl = document.getElementById('selected-interests');
  const suggestBtns = document.querySelectorAll('.chip-suggest');
  const startChatBtn = document.getElementById('start-chat-btn');

  // Profile Modal Elements
  const profileModal = document.getElementById('profile-modal');
  const closeProfileModalBtn = document.getElementById('close-profile-modal');
  const modalAliasInput = document.getElementById('modal-alias-input');
  const modalHideNameBtn = document.getElementById('modal-hide-name-btn');
  const modalCountrySelect = document.getElementById('modal-country-select');
  const modalHideCountryBtn = document.getElementById('modal-hide-country-btn');
  const modalGenderPills = document.querySelectorAll('#modal-gender-pills .gender-pill');
  const modalAvatarPreview = document.getElementById('modal-avatar-preview');
  const modalAvatarInput = document.getElementById('modal-avatar-input');
  const modalAvatarBtn = document.getElementById('modal-avatar-btn');
  const modalAvatarClear = document.getElementById('modal-avatar-clear');
  const saveProfileModalBtn = document.getElementById('save-profile-modal-btn');

  // Image Lightbox
  const imageLightbox = document.getElementById('image-lightbox');
  const lightboxImg = document.getElementById('lightbox-img');

  // Searching Elements
  const searchingTagsEl = document.getElementById('searching-tags');
  const cancelSearchBtn = document.getElementById('cancel-search-btn');

  // Chat Elements
  const partnerAvatarEl = document.getElementById('partner-avatar');
  const partnerAliasEl = document.getElementById('partner-alias');
  const partnerMetaBadges = document.getElementById('partner-meta-badges');
  const chatStatusBadge = document.getElementById('chat-status-badge');
  const commonInterestsBar = document.getElementById('common-interests-bar');
  const icebreakerBtn = document.getElementById('icebreaker-btn');
  const saveChatBtn = document.getElementById('save-chat-btn');
  const reportBtn = document.getElementById('report-btn');
  const nextBtn = document.getElementById('next-btn');
  const nextBtnText = document.getElementById('next-btn-text');
  const messagesArea = document.getElementById('messages-area');
  const typingIndicator = document.getElementById('typing-indicator');
  const typingName = document.getElementById('typing-name');
  const typingLabel = document.getElementById('typing-label');
  const replyBar = document.getElementById('reply-bar');
  const replyName = document.getElementById('reply-name');
  const replyText = document.getElementById('reply-text');
  const lightboxClose = document.getElementById('lightbox-close');
  const composerWrap = document.getElementById('composer-wrap');
  const chatForm = document.getElementById('chat-form');
  const attachImageBtn = document.getElementById('attach-image-btn');
  const chatImageInput = document.getElementById('chat-image-input');
  const messageInput = document.getElementById('message-input');
  const endedBar = document.getElementById('ended-bar');
  const findAnotherBtn = document.getElementById('find-another-btn');
  const backLobbyBtn = document.getElementById('back-lobby-btn');

  // Tiny event bus shared with games.js and extras.js
  const hooks = {};
  const Sodfa = (window.Sodfa = {
    on(type, fn) {
      (hooks[type] = hooks[type] || []).push(fn);
    },
    emit(type, data) {
      (hooks[type] || []).forEach((fn) => {
        try {
          fn(data);
        } catch (err) {
          console.error(err);
        }
      });
    }
  });

  // State
  let ws = null;
  let currentView = 'lobby';
  let interests = [];
  let profile = loadSavedProfile();
  let partnerAlias = 'مجهول';
  let isChatActive = false;
  let soundEnabled = localStorage.getItem('sodfa-sound') !== 'off';
  let nextConfirmTimer = null;
  let isConfirmingNext = false;
  let typingTimer = null;
  let isTypingSent = false;
  let chatTranscript = [];
  let audioCtx = null;

  // Profile Helpers
  function loadSavedProfile() {
    try {
      const saved = JSON.parse(localStorage.getItem('sodfa-profile') || '{}');
      return {
        alias: typeof saved.alias === 'string' ? saved.alias : '',
        hideName: Boolean(saved.hideName),
        country: typeof saved.country === 'string' ? saved.country : '',
        hideCountry: saved.hideCountry !== undefined ? Boolean(saved.hideCountry) : !saved.country,
        gender: saved.gender === 'male' || saved.gender === 'female' ? saved.gender : '',
        avatar: typeof saved.avatar === 'string' && saved.avatar.startsWith('data:image/') ? saved.avatar : ''
      };
    } catch {
      return { alias: '', hideName: false, country: '', hideCountry: true, gender: '', avatar: '' };
    }
  }

  // Typing in a field used to rewrite localStorage on every keystroke: batch the writes
  let saveTimer = null;
  function writeProfile() {
    clearTimeout(saveTimer);
    saveTimer = null;
    try {
      localStorage.setItem('sodfa-profile', JSON.stringify(profile));
    } catch {
      /* storage may be unavailable */
    }
  }
  function saveProfileToStorage() {
    if (saveTimer) return;
    saveTimer = setTimeout(writeProfile, 250);
  }
  window.addEventListener('pagehide', writeProfile);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') writeProfile();
  });

  function renderAvatarPreview(container, clearBtn, avatarUrl) {
    container.innerHTML = '';
    if (avatarUrl) {
      const img = document.createElement('img');
      img.src = avatarUrl;
      img.alt = 'صورة شخصية';
      container.appendChild(img);
      clearBtn.classList.remove('hidden');
    } else {
      container.textContent = '👤';
      clearBtn.classList.add('hidden');
    }
  }

  function compressImageFile(file, maxDim = 900, quality = 0.82) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('Invalid image'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  let renderedAvatar = null;

  function syncProfileUI() {
    // Name: the saved alias is kept even while "no name" is on, so toggling back restores it.
    const nameShown = profile.hideName ? '' : profile.alias;
    [aliasInput, modalAliasInput, obAliasInput].forEach((input) => {
      if (input.value !== nameShown) input.value = nameShown;
      input.disabled = false;
      input.placeholder = profile.hideName ? 'هتظهر باسم «مجهول» — اكتب هنا لو عايز اسم' : 'اكتب اسمك هنا...';
      input.classList.toggle('is-muted', profile.hideName);
    });
    [hideNameBtn, modalHideNameBtn, obHideNameBtn].forEach((btn) => {
      btn.classList.toggle('active', profile.hideName);
      btn.textContent = profile.hideName ? '✓ بدون اسم' : '🙈 بدون اسم';
    });

    // Country: the list is always usable. Picking a country switches "no country" off by itself.
    const countryShown = profile.hideCountry ? '' : profile.country;
    [countrySelect, modalCountrySelect, obCountrySelect].forEach((select) => {
      if (select.value !== countryShown) select.value = countryShown;
      select.disabled = false;
      select.classList.toggle('is-muted', profile.hideCountry);
    });
    [hideCountryBtn, modalHideCountryBtn, obHideCountryBtn].forEach((btn) => {
      btn.classList.toggle('active', profile.hideCountry);
      btn.textContent = profile.hideCountry ? '✓ بدون بلد' : '🌍 بدون بلد';
    });

    [lobbyGenderPills, modalGenderPills, obGenderPills].forEach((pills) => {
      pills.forEach((pill) => {
        pill.classList.toggle('active', pill.dataset.gender === profile.gender);
      });
    });
    // only redraw the avatar previews when the picture actually changed
    if (renderedAvatar !== profile.avatar) {
      renderedAvatar = profile.avatar;
      renderAvatarPreview(lobbyAvatarPreview, lobbyAvatarClear, profile.avatar);
      renderAvatarPreview(modalAvatarPreview, modalAvatarClear, profile.avatar);
      renderAvatarPreview(obAvatarPreview, obAvatarClear, profile.avatar);
    }

    // Header summary
    const displayName = profile.hideName || !profile.alias.trim() ? 'مجهول' : profile.alias.trim();
    const parts = [displayName];
    if (!profile.hideCountry && profile.country) parts.push(profile.country);
    if (profile.gender === 'male') parts.push('ذكر');
    if (profile.gender === 'female') parts.push('أنثى');
    headerProfileSummary.textContent = parts.join(' • ');
  }

  syncProfileUI();

  // Phones: shorter placeholder + app height that follows the on-screen keyboard
  if (window.matchMedia('(pointer: coarse)').matches) {
    messageInput.placeholder = 'اكتب رسالتك...';
  }
  if (window.visualViewport) {
    const applyViewportHeight = () => {
      document.documentElement.style.setProperty('--app-h', `${Math.round(window.visualViewport.height)}px`);
      window.scrollTo(0, 0);
    };
    window.visualViewport.addEventListener('resize', applyViewportHeight);
    applyViewportHeight();
  }

  // Onboarding Wizard Logic
  let obCurrentStep = 0;
  const OB_TOTAL_STEPS = obSteps.length;

  function renderOnboardingStep(idx) {
    const prevStep = obCurrentStep;
    obCurrentStep = Math.max(0, Math.min(OB_TOTAL_STEPS - 1, idx));
    const goingBack = obCurrentStep < prevStep;
    obSteps.forEach((el, i) => {
      el.classList.remove('dir-next', 'dir-prev');
      el.classList.toggle('active', i === obCurrentStep);
      if (i === obCurrentStep) el.classList.add(goingBack ? 'dir-prev' : 'dir-next');
    });
    const pct = ((obCurrentStep + 1) / OB_TOTAL_STEPS) * 100;
    obProgressFill.style.width = `${pct}%`;
    obStepLabel.textContent = `${obCurrentStep + 1} من ${OB_TOTAL_STEPS}`;
    obPrevBtn.classList.toggle('hidden', obCurrentStep === 0);
    obNextBtn.textContent = obCurrentStep === OB_TOTAL_STEPS - 1 ? 'ابدأ الآن ✨' : 'التالي ←';

    // focus the main control of each step so the person can just type + Enter
    setTimeout(() => {
      if (obCurrentStep === 0 && !obAliasInput.disabled) obAliasInput.focus();
      else if (obCurrentStep === 1 && !obCountrySelect.disabled) obCountrySelect.focus();
    }, 60);
  }

  function finishOnboarding(withGreeting = true) {
    localStorage.setItem('sodfa-onboarded-v2', 'true');
    syncProfileUI();
    if (!withGreeting) {
      showView('lobby');
      return;
    }
    const name = profile.hideName || !profile.alias.trim() ? 'يا مجهول' : profile.alias.trim();
    const card = document.querySelector('#onboarding-view .onboarding-card');
    card.classList.add('finishing');
    const greet = document.createElement('div');
    greet.className = 'ob-greeting';
    const emoji = document.createElement('div');
    emoji.className = 'ob-greeting-emoji';
    emoji.textContent = '🐚';
    const title = document.createElement('h2');
    title.textContent = `أهلاً ${name}!`;
    const sub = document.createElement('p');
    sub.textContent = 'كل حاجة جاهزة.. يلا نلاقيلك حد تتكلم معاه';
    greet.append(emoji, title, sub);
    card.appendChild(greet);
    setTimeout(() => {
      greet.remove();
      card.classList.remove('finishing');
      showView('lobby');
    }, 1300);
  }

  obAliasInput.addEventListener('input', () => {
    profile.alias = obAliasInput.value.slice(0, 24);
    if (obAliasInput.value.trim()) profile.hideName = false;
    saveProfileToStorage();
    syncProfileUI();
  });

  obHideNameBtn.addEventListener('click', () => {
    profile.hideName = !profile.hideName;
    saveProfileToStorage();
    syncProfileUI();
  });

  obCountrySelect.addEventListener('change', () => {
    profile.country = obCountrySelect.value;
    profile.hideCountry = !obCountrySelect.value;
    saveProfileToStorage();
    syncProfileUI();
  });

  obHideCountryBtn.addEventListener('click', () => {
    profile.hideCountry = !profile.hideCountry;
    saveProfileToStorage();
    syncProfileUI();
  });

  obGenderPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      profile.gender = pill.dataset.gender || '';
      saveProfileToStorage();
      syncProfileUI();
    });
  });

  obAvatarBtn.addEventListener('click', () => obAvatarInput.click());
  obAvatarInput.addEventListener('change', async () => {
    const file = obAvatarInput.files && obAvatarInput.files[0];
    if (!file) return;
    try {
      profile.avatar = await compressImageFile(file, 140, 0.8);
      saveProfileToStorage();
      syncProfileUI();
    } catch {
      // Ignore
    }
    obAvatarInput.value = '';
  });
  obAvatarClear.addEventListener('click', () => {
    profile.avatar = '';
    saveProfileToStorage();
    syncProfileUI();
  });

  obPrevBtn.addEventListener('click', () => {
    renderOnboardingStep(obCurrentStep - 1);
  });

  obNextBtn.addEventListener('click', () => {
    if (obCurrentStep < OB_TOTAL_STEPS - 1) {
      renderOnboardingStep(obCurrentStep + 1);
    } else {
      finishOnboarding(true);
    }
  });

  // Enter = next on every step (like a professional wizard)
  document.addEventListener('keydown', (e) => {
    if (currentView !== 'onboarding' || e.key !== 'Enter' || e.target === obNextBtn) return;
    if (e.target && e.target.tagName === 'BUTTON') return;
    e.preventDefault();
    obNextBtn.click();
  });

  obSkipAllBtn.addEventListener('click', () => finishOnboarding(false));

  const redoOnboardingBtn = document.getElementById('redo-onboarding-btn');
  redoOnboardingBtn.addEventListener('click', () => {
    if (currentView === 'chat' && isChatActive) {
      showBanner({ id: 'leave-hint', tone: 'info', ttl: 3500, text: 'أنهِ المحادثة الأول بزرار «غريب جديد» وبعدين ارجع للإعداد.' });
      return;
    }
    profileModal.classList.add('hidden');
    renderOnboardingStep(0);
    showView('onboarding');
  });

  if (localStorage.getItem('sodfa-onboarded-v2') === 'true') {
    showView('lobby');
  } else {
    renderOnboardingStep(0);
    showView('onboarding');
  }

  // Lobby profile listeners
  aliasInput.addEventListener('input', () => {
    profile.alias = aliasInput.value.slice(0, 24);
    if (aliasInput.value.trim()) profile.hideName = false;
    saveProfileToStorage();
    syncProfileUI();
  });

  hideNameBtn.addEventListener('click', () => {
    profile.hideName = !profile.hideName;
    saveProfileToStorage();
    syncProfileUI();
  });

  countrySelect.addEventListener('change', () => {
    profile.country = countrySelect.value;
    profile.hideCountry = !countrySelect.value;
    saveProfileToStorage();
    syncProfileUI();
  });

  hideCountryBtn.addEventListener('click', () => {
    profile.hideCountry = !profile.hideCountry;
    saveProfileToStorage();
    syncProfileUI();
  });

  lobbyGenderPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      profile.gender = pill.dataset.gender || '';
      saveProfileToStorage();
      syncProfileUI();
    });
  });

  lobbyAvatarBtn.addEventListener('click', () => lobbyAvatarInput.click());
  lobbyAvatarInput.addEventListener('change', async () => {
    const file = lobbyAvatarInput.files && lobbyAvatarInput.files[0];
    if (!file) return;
    try {
      profile.avatar = await compressImageFile(file, 140, 0.8);
      saveProfileToStorage();
      syncProfileUI();

    } catch {
      // Ignore invalid image
    }
    lobbyAvatarInput.value = '';
  });
  lobbyAvatarClear.addEventListener('click', () => {
    profile.avatar = '';
    saveProfileToStorage();
    syncProfileUI();
  });

  // Modal listeners (Edit anytime!)
  openProfileBtn.addEventListener('click', () => {
    syncProfileUI();

    profileModal.classList.remove('hidden');
  });

  closeProfileModalBtn.addEventListener('click', () => {
    profileModal.classList.add('hidden');
  });

  profileModal.addEventListener('click', (e) => {
    if (e.target === profileModal) {
      profileModal.classList.add('hidden');
    }
  });

  let modalStashedAlias = '';
  let modalStashedCountry = '';

  function setModalHideName(on) {
    modalHideNameBtn.classList.toggle('active', on);
    modalHideNameBtn.textContent = on ? '✓ بدون اسم' : '🙈 بدون اسم';
    modalAliasInput.classList.toggle('is-muted', on);
    if (on) {
      if (modalAliasInput.value.trim()) modalStashedAlias = modalAliasInput.value;
      modalAliasInput.value = '';
    } else if (!modalAliasInput.value && modalStashedAlias) {
      modalAliasInput.value = modalStashedAlias;
    }
  }

  function setModalHideCountry(on) {
    modalHideCountryBtn.classList.toggle('active', on);
    modalHideCountryBtn.textContent = on ? '✓ بدون بلد' : '🌍 بدون بلد';
    modalCountrySelect.classList.toggle('is-muted', on);
    if (on) {
      if (modalCountrySelect.value) modalStashedCountry = modalCountrySelect.value;
      modalCountrySelect.value = '';
    } else if (!modalCountrySelect.value && modalStashedCountry) {
      modalCountrySelect.value = modalStashedCountry;
    }
  }

  openProfileBtn.addEventListener('click', () => {
    modalStashedAlias = profile.alias;
    modalStashedCountry = profile.country;
  });

  modalHideNameBtn.addEventListener('click', () => {
    setModalHideName(!modalHideNameBtn.classList.contains('active'));
  });

  modalAliasInput.addEventListener('input', () => {
    if (modalAliasInput.value.trim() && modalHideNameBtn.classList.contains('active')) {
      setModalHideName(false);
    }
  });

  modalHideCountryBtn.addEventListener('click', () => {
    setModalHideCountry(!modalHideCountryBtn.classList.contains('active'));
  });

  modalCountrySelect.addEventListener('change', () => {
    setModalHideCountry(!modalCountrySelect.value);
  });

  modalGenderPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      modalGenderPills.forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
    });
  });

  let modalPendingAvatar = null;
  modalAvatarBtn.addEventListener('click', () => modalAvatarInput.click());
  modalAvatarInput.addEventListener('change', async () => {
    const file = modalAvatarInput.files && modalAvatarInput.files[0];
    if (!file) return;
    try {
      modalPendingAvatar = await compressImageFile(file, 140, 0.8);
      renderAvatarPreview(modalAvatarPreview, modalAvatarClear, modalPendingAvatar);
    } catch {
      // Ignore
    }
    modalAvatarInput.value = '';
  });
  modalAvatarClear.addEventListener('click', () => {
    modalPendingAvatar = '';
    renderAvatarPreview(modalAvatarPreview, modalAvatarClear, '');
  });

  saveProfileModalBtn.addEventListener('click', () => {
    const activeGenderPill = document.querySelector('#modal-gender-pills .gender-pill.active');
    profile.hideName = modalHideNameBtn.classList.contains('active');
    if (!profile.hideName) profile.alias = modalAliasInput.value.trim().slice(0, 24);
    profile.hideCountry = modalHideCountryBtn.classList.contains('active') || !modalCountrySelect.value;
    if (!profile.hideCountry) profile.country = modalCountrySelect.value;
    profile.gender = activeGenderPill ? activeGenderPill.dataset.gender || '' : '';
    if (modalPendingAvatar !== null) {
      profile.avatar = modalPendingAvatar;
      modalPendingAvatar = null;
    }

    saveProfileToStorage();
    syncProfileUI();

    profileModal.classList.add('hidden');

    sendWs({
      type: 'update_profile',
      alias: profile.alias,
      hideName: profile.hideName,
      country: profile.country,
      hideCountry: profile.hideCountry,
      gender: profile.gender,
      avatar: profile.avatar
    });

    if (isChatActive) {
      appendSystemMessage('تم تحديث بياناتك وإظهارها للطرف الآخر.');
    }
  });

  // Theme Initialization
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('sodfa-theme', theme);
    if (theme === 'light') {
      themeIconSun.classList.add('hidden');
      themeIconMoon.classList.remove('hidden');
    } else {
      themeIconSun.classList.remove('hidden');
      themeIconMoon.classList.add('hidden');
    }
  }
  applyTheme(localStorage.getItem('sodfa-theme') || 'dark');

  themeToggleBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  // Sound Initialization
  function updateSoundUI() {
    if (soundEnabled) {
      soundIconOn.classList.remove('hidden');
      soundIconOff.classList.add('hidden');
    } else {
      soundIconOn.classList.add('hidden');
      soundIconOff.classList.remove('hidden');
    }
  }
  updateSoundUI();

  soundToggleBtn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    localStorage.setItem('sodfa-sound', soundEnabled ? 'on' : 'off');
    updateSoundUI();
  });

  function ensureAudioUnlocked() {
    if (!soundEnabled) return;
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
    } catch {
      // Ignore audio errors
    }
  }

  document.addEventListener('pointerdown', ensureAudioUnlocked, { passive: true });
  document.addEventListener('keydown', ensureAudioUnlocked, { passive: true });

  function playTone(freq = 580, duration = 0.12, volume = 0.16) {
    if (!soundEnabled) return;
    try {
      ensureAudioUnlocked();
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(volume, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      // Ignore audio errors
    }
  }

  function playMessageNotification() {
    if (!soundEnabled) return;
    playTone(587.33, 0.12, 0.18); // D5
    setTimeout(() => playTone(880, 0.18, 0.18), 95); // A5
  }

  const defaultTitle = document.title;
  let titleFlashTimer = null;
  function flashTabTitle() {
    if (!document.hidden) return;
    clearInterval(titleFlashTimer);
    let toggle = false;
    titleFlashTimer = setInterval(() => {
      document.title = toggle ? defaultTitle : '💬 رسالة جديدة من غريب! | غريبين';
      toggle = !toggle;
    }, 900);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      clearInterval(titleFlashTimer);
      document.title = defaultTitle;
    }
  });

  // View Navigation
  function showView(name) {
    currentView = name;
    document.body.classList.toggle('is-onboarding', name === 'onboarding');
    Object.entries(views).forEach(([key, el]) => {
      el.classList.toggle('active', key === name);
    });
  }

  // Interests Management
  function renderInterests() {
    selectedInterestsEl.innerHTML = '';
    interests.forEach((tag) => {
      const chip = document.createElement('span');
      chip.className = 'chip-selected';
      chip.textContent = tag;

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.setAttribute('aria-label', `إزالة ${tag}`);
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        interests = interests.filter((t) => t !== tag);
        renderInterests();
      });

      chip.appendChild(removeBtn);
      selectedInterestsEl.appendChild(chip);
    });
  }

  function addInterest(raw) {
    const tag = raw.trim().slice(0, 24);
    if (!tag) return;
    if (interests.length >= 6) return;
    if (interests.some((t) => t.toLowerCase() === tag.toLowerCase())) return;
    interests.push(tag);
    renderInterests();
  }

  addInterestBtn.addEventListener('click', () => {
    addInterest(interestInput.value);
    interestInput.value = '';
    interestInput.focus();
  });

  interestInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addInterest(interestInput.value);
      interestInput.value = '';
    }
  });

  suggestBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      addInterest(btn.dataset.tag || '');
    });
  });

  // WebSocket Connection
  function getClientId() {
    try {
      let id = localStorage.getItem('sodfa-client-id');
      if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
        const bytes = new Uint8Array(16);
        crypto.getRandomValues(bytes);
        id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
        localStorage.setItem('sodfa-client-id', id);
      }
      return id;
    } catch {
      return '';
    }
  }

  let reconnectDelay = 1000;
  let pendingMatchmaking = false;

  // Small status banner shown while the server is waking up / reconnecting
  const connBanner = document.createElement('div');
  connBanner.className = 'conn-banner hidden';
  connBanner.setAttribute('role', 'status');
  document.body.appendChild(connBanner);
  let connBannerTimer = null;

  function showConnBanner(text, delay = 0) {
    clearTimeout(connBannerTimer);
    connBannerTimer = setTimeout(() => {
      connBanner.textContent = text;
      connBanner.classList.remove('hidden');
    }, delay);
  }

  function hideConnBanner() {
    clearTimeout(connBannerTimer);
    connBanner.classList.add('hidden');
  }

  function connectWebSocket() {
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${protocol}//${location.host}`);
    showConnBanner('جاري الاتصال بالخادم… أول مرة ممكن ياخد حوالي دقيقة ⏳', 2500);

    ws.addEventListener('open', () => {
      reconnectDelay = 1000;
      hideConnBanner();
      sendWs({ type: 'hello', clientId: getClientId() });
      if (pendingMatchmaking) {
        pendingMatchmaking = false;
        startRealMatchmaking();
      }
    });

    ws.addEventListener('message', (event) => {
      let data;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }
      handleServerEvent(data);
    });

    ws.addEventListener('close', () => {
      Sodfa.emit('socket_closed');
      if (isChatActive) {
        endChatUI('انقطع الاتصال بالخادم.');
      } else if (currentView === 'searching' && !pendingMatchmaking) {
        showView('lobby');
      }
      showConnBanner('انقطع الاتصال.. بنحاول نرجّعه ⏳', 800);
      setTimeout(connectWebSocket, reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, 15000);
    });
  }

  function sendWs(payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function updatePartnerHeader(alias, country, gender, avatar) {
    partnerAlias = alias || 'مجهول';
    partnerAliasEl.textContent = partnerAlias;
    partnerAvatarEl.innerHTML = '';
    if (avatar) {
      const img = document.createElement('img');
      img.src = avatar;
      img.alt = partnerAlias;
      partnerAvatarEl.appendChild(img);
    } else {
      partnerAvatarEl.textContent = partnerAlias.trim().charAt(0) || 'غ';
    }

    partnerMetaBadges.innerHTML = '';
    if (country) {
      const badge = document.createElement('span');
      badge.className = 'meta-badge';
      badge.textContent = country;
      partnerMetaBadges.appendChild(badge);
    }
    if (gender === 'male' || gender === 'female') {
      const badge = document.createElement('span');
      badge.className = 'meta-badge';
      badge.textContent = gender === 'male' ? 'ذكر' : 'أنثى';
      partnerMetaBadges.appendChild(badge);
    }
  }

  function handleServerEvent(data) {
    handleCoreEvent(data);
    Sodfa.emit(data.type, data);
  }

  function handleCoreEvent(data) {
    switch (data.type) {
      case 'welcome':
      case 'stats':
        if (typeof data.online === 'number') {
          onlineCountEl.textContent = data.online;
          onlinePill.classList.toggle('hidden', data.online < MIN_ONLINE_TO_SHOW);
        }
        break;

      case 'searching':
        renderSearchingTags();
        showView('searching');
        break;

      case 'search_cancelled':
        showView('lobby');
        break;

      case 'matched':
        startChatSession(
          data.partnerAlias,
          data.partnerCountry,
          data.partnerGender,
          data.partnerAvatar || '',
          data.commonInterests || [],
          data.friend ? '' : data.icebreaker
        );
        break;

      case 'partner_profile_updated':
        updatePartnerHeader(
          data.partnerAlias,
          data.partnerCountry,
          data.partnerGender,
          data.partnerAvatar || ''
        );
        appendSystemMessage(`قام الطرف الآخر بتحديث بياناته إلى "${partnerAlias}".`);
        break;

      case 'message':
        hideTyping();
        appendMessage('stranger', data.text || '', data.timestamp, data.image || '', data.audio ? { url: data.audio, duration: data.duration || 0 } : null, { id: data.id, reply: data.reply });
        playMessageNotification();
        flashTabTitle();
        break;

      case 'react':
        setPartnerReaction(data.id, data.emoji || '');
        break;

      case 'typing':
        if (data.isTyping) {
          const recording = data.kind === 'recording';
          typingName.textContent = partnerAlias;
          typingLabel.textContent = recording ? 'بيسجل رسالة صوتية 🎤' : 'يكتب الآن';
          typingIndicator.classList.toggle('recording', recording);
          typingIndicator.classList.remove('hidden');
          clearTimeout(typingSafetyTimer);
          if (recording) typingSafetyTimer = setTimeout(hideTyping, 100000);
          scrollToBottom();
        } else {
          // a late "stopped typing" must not hide an active "recording" indicator
          if (data.kind !== 'recording' && typingIndicator.classList.contains('recording')) break;
          hideTyping();
        }
        break;

      case 'icebreaker':
        appendIcebreaker(data.text);
        playTone(520, 0.1);
        break;

      case 'system_notice':
        appendSystemMessage(data.text);
        break;

      case 'partner_left': {
        const msg =
          data.reason === 'skipped'
            ? `أنهى ${partnerAlias} المحادثة وانتقل لغريب آخر.`
            : `غادر ${partnerAlias} المحادثة.`;
        endChatUI(msg);
        break;
      }

      case 'chat_ended':
        endChatUI('لقد أنهيت المحادثة.');
        break;

      case 'reported':
        endChatUI('تم الإبلاغ وحظر هذا المستخدم من مطابقتك مجدداً.');
        break;

      default:
        break;
    }
  }

  function renderSearchingTags() {
    searchingTagsEl.innerHTML = '';
    interests.forEach((tag) => {
      const span = document.createElement('span');
      span.className = 'chip-selected';
      span.textContent = tag;
      searchingTagsEl.appendChild(span);
    });
  }

  // Chat UI Helpers
  function startChatSession(strangerName, strangerCountry, strangerGender, strangerAvatar, commonInterests, initialIcebreaker) {
    isChatActive = true;
    chatTranscript = [];
    resetNextConfirm();
    updatePartnerHeader(strangerName, strangerCountry, strangerGender, strangerAvatar);

    chatStatusBadge.textContent = 'متصل';
    chatStatusBadge.className = 'status-badge live';

    commonInterestsBar.innerHTML = '';
    if (commonInterests.length > 0) {
      const label = document.createElement('span');
      label.textContent = 'اهتمامات مشتركة:';
      commonInterestsBar.appendChild(label);
      commonInterests.forEach((tag) => {
        const badge = document.createElement('span');
        badge.className = 'common-tag';
        badge.textContent = tag;
        commonInterestsBar.appendChild(badge);
      });
    }

    messagesArea.innerHTML = '';
    msgIndex.clear();
    clearReply();
    closeMsgMenu();
    hideTyping();
    pushGuard();

    composerWrap.classList.remove('hidden');
    endedBar.classList.add('hidden');
    showView('chat');

    appendSystemMessage(`تم توصيلك مع "${partnerAlias}"! محادثتكما لا تُحفظ وتُمسح فور المغادرة.`);

    if (initialIcebreaker) {
      appendIcebreaker(initialIcebreaker);
    }

    playTone(740, 0.12);
    messageInput.focus();
  }

  function endChatUI(reasonText) {
    isChatActive = false;
    clearReply();
    closeMsgMenu();
    hideTyping();
    resetNextConfirm();
    chatStatusBadge.textContent = 'انتهت';
    chatStatusBadge.className = 'status-badge ended';
    appendSystemMessage(reasonText);
    composerWrap.classList.add('hidden');
    endedBar.classList.remove('hidden');
  }

  function formatTime(ts) {
    const date = ts ? new Date(ts) : new Date();
    return date.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  }

  function appendSystemMessage(text) {
    const div = document.createElement('div');
    div.className = 'system-msg';
    div.textContent = text;
    messagesArea.appendChild(div);
    chatTranscript.push(`[نظام]: ${text}`);
    scrollToBottom();
  }

  function appendIcebreaker(text) {
    appendGameCard('🎲 سؤال لكسر الجليد', text);
  }

  function appendGameCard(titleText, bodyText) {
    const card = document.createElement('div');
    card.className = 'icebreaker-card';
    const title = document.createElement('strong');
    title.textContent = titleText;
    const body = document.createElement('span');
    body.textContent = bodyText;
    card.appendChild(title);
    card.appendChild(body);
    messagesArea.appendChild(card);
    chatTranscript.push(`[${titleText}]: ${bodyText}`);
    scrollToBottom();
  }

  // ---- replies, reactions and the per-message menu ----
  const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
  const msgIndex = new Map(); // message id -> { row, mine, theirs }
  let replyTarget = null; // { id, kind, text, own }

  function newMsgId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function previewLabel(kind, text) {
    if (kind === 'image') return `📷 صورة${text ? ` ${text}` : ''}`;
    if (kind === 'voice') return '🎤 رسالة صوتية';
    return text;
  }

  function setReply(info) {
    replyTarget = info;
    replyName.textContent = info.own ? 'أنت' : partnerAlias;
    replyText.textContent = previewLabel(info.kind, info.text);
    replyBar.classList.remove('hidden');
    if (window.matchMedia('(pointer: fine)').matches) messageInput.focus();
    scrollToBottom();
  }

  function clearReply() {
    replyTarget = null;
    replyBar.classList.add('hidden');
  }

  // returns the id (and optional quoted message) for the message being sent, then clears the reply bar
  function outgoingMeta() {
    const meta = { id: newMsgId(), reply: null };
    if (replyTarget) meta.reply = { id: replyTarget.id, kind: replyTarget.kind, text: replyTarget.text, own: replyTarget.own };
    clearReply();
    return meta;
  }

  function jumpTo(id) {
    const entry = msgIndex.get(id);
    if (!entry) return;
    entry.row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    entry.row.classList.add('flash');
    setTimeout(() => entry.row.classList.remove('flash'), 1300);
  }

  function buildQuote(reply, sender) {
    const authorIsMe = sender === 'me' ? reply.own : !reply.own;
    const box = document.createElement('div');
    box.className = `msg-quote ${authorIsMe ? 'q-me' : 'q-them'}`;
    const who = document.createElement('strong');
    who.textContent = authorIsMe ? 'أنت' : partnerAlias;
    const what = document.createElement('span');
    what.textContent = previewLabel(reply.kind, reply.text) || '…';
    box.append(who, what);
    box.addEventListener('click', (e) => {
      e.stopPropagation();
      jumpTo(reply.id);
    });
    return box;
  }

  function renderReacts(entry) {
    const box = entry.row.querySelector('.msg-reacts');
    box.innerHTML = '';
    const chips = [];
    if (entry.mine && entry.mine === entry.theirs) chips.push({ emoji: entry.mine, count: 2, mine: true });
    else {
      if (entry.mine) chips.push({ emoji: entry.mine, count: 1, mine: true });
      if (entry.theirs) chips.push({ emoji: entry.theirs, count: 1, mine: false });
    }
    chips.forEach((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `react-chip${c.mine ? ' mine' : ''}`;
      b.textContent = c.count > 1 ? `${c.emoji} ${c.count}` : c.emoji;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleReaction(entry.row.dataset.mid, c.emoji);
      });
      box.appendChild(b);
    });
    box.classList.toggle('hidden', chips.length === 0);
  }

  function toggleReaction(id, emoji) {
    const entry = msgIndex.get(id);
    if (!entry || !isChatActive) return;
    entry.mine = entry.mine === emoji ? '' : emoji;
    renderReacts(entry);
    sendWs({ type: 'react', id, emoji: entry.mine });
  }

  function setPartnerReaction(id, emoji) {
    const entry = msgIndex.get(id);
    if (!entry) return;
    entry.theirs = emoji;
    renderReacts(entry);
    if (emoji) playTone(780, 0.06, 0.1);
  }

  let menuEl = null;

  function closeMsgMenu() {
    if (menuEl) {
      menuEl.remove();
      menuEl = null;
    }
  }

  function openMsgMenu(row) {
    closeMsgMenu();
    const id = row.dataset.mid;
    const entry = msgIndex.get(id);
    if (!entry || !isChatActive) return;
    menuEl = document.createElement('div');
    menuEl.className = 'msg-menu';
    const reacts = document.createElement('div');
    reacts.className = 'menu-react';
    REACTIONS.forEach((emoji) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = emoji;
      if (entry.mine === emoji) b.classList.add('on');
      b.addEventListener('click', () => {
        toggleReaction(id, emoji);
        closeMsgMenu();
      });
      reacts.appendChild(b);
    });
    const actions = document.createElement('div');
    actions.className = 'menu-actions';
    const reply = document.createElement('button');
    reply.type = 'button';
    reply.textContent = '↩ رد';
    reply.addEventListener('click', () => {
      closeMsgMenu();
      triggerReply(row);
    });
    actions.appendChild(reply);
    if (row.dataset.kind === 'text' && row._text) {
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.textContent = '📋 نسخ';
      copy.addEventListener('click', async () => {
        closeMsgMenu();
        try {
          await navigator.clipboard.writeText(row._text);
        } catch {
          /* clipboard may be blocked */
        }
      });
      actions.appendChild(copy);
    }
    menuEl.append(reacts, actions);
    document.body.appendChild(menuEl);
    const r = row.querySelector('.msg-bubble').getBoundingClientRect();
    const mw = menuEl.offsetWidth;
    const mh = menuEl.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - mw - 8, r.left + r.width / 2 - mw / 2));
    let top = r.top - mh - 8;
    if (top < 8) top = Math.min(window.innerHeight - mh - 8, r.bottom + 8);
    menuEl.style.left = `${left}px`;
    menuEl.style.top = `${top}px`;
  }

  function triggerReply(row) {
    if (!row.dataset.mid || !isChatActive) return;
    setReply({ id: row.dataset.mid, kind: row.dataset.kind, text: (row._text || '').slice(0, 100), own: row.dataset.own === '1' });
  }

  document.addEventListener('pointerdown', (e) => {
    if (menuEl && !menuEl.contains(e.target)) closeMsgMenu();
  });
  window.addEventListener('resize', closeMsgMenu);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMsgMenu();
  });

  // desktop: right click opens the same menu
  messagesArea.addEventListener('contextmenu', (e) => {
    const row = e.target.closest('.msg-row[data-mid]');
    if (!row) return;
    e.preventDefault();
    openMsgMenu(row);
  });

  // touch: long-press = menu, swipe sideways = reply
  let touch = null;
  messagesArea.addEventListener(
    'touchstart',
    (e) => {
      const row = e.target.closest('.msg-row[data-mid]');
      if (!row || e.touches.length !== 1) return;
      const t = e.touches[0];
      touch = { row, x: t.clientX, y: t.clientY, dx: 0, moved: false, horizontal: false, long: false, timer: null };
      touch.timer = setTimeout(() => {
        if (touch && !touch.moved) {
          touch.long = true;
          if (navigator.vibrate) navigator.vibrate(12);
          openMsgMenu(row);
        }
      }, 450);
    },
    { passive: true }
  );
  messagesArea.addEventListener(
    'touchmove',
    (e) => {
      if (!touch) return;
      const t = e.touches[0];
      const dx = t.clientX - touch.x;
      const dy = t.clientY - touch.y;
      if (!touch.moved && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
        touch.moved = true;
        clearTimeout(touch.timer);
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        touch.horizontal = true;
        touch.dx = dx;
        touch.row.style.transform = `translateX(${Math.max(-72, Math.min(72, dx))}px)`;
        touch.row.classList.toggle('swipe-ready', Math.abs(dx) >= 56);
      }
    },
    { passive: true }
  );
  const endTouch = (e) => {
    if (!touch) return;
    clearTimeout(touch.timer);
    const { row, dx, horizontal, long } = touch;
    row.style.transform = '';
    row.classList.remove('swipe-ready');
    touch = null;
    if (long && e.cancelable) e.preventDefault();
    if (e.type === 'touchend' && horizontal && Math.abs(dx) >= 56) triggerReply(row);
  };
  messagesArea.addEventListener('touchend', endTouch);
  messagesArea.addEventListener('touchcancel', endTouch);
  messagesArea.addEventListener('scroll', closeMsgMenu, { passive: true });

  document.getElementById('reply-cancel').addEventListener('click', clearReply);


  // ---- image viewer with its own close button + Back-button support ----
  let lbOpen = false;
  let ignorePops = 0;

  function openLightbox(url) {
    lightboxImg.src = url;
    imageLightbox.classList.remove('hidden');
    lbOpen = true;
    try {
      history.pushState({ sodfa: 'lightbox' }, '', location.href);
    } catch {
      /* ignore */
    }
  }

  function closeLightbox(fromPop = false) {
    if (!lbOpen) return;
    lbOpen = false;
    imageLightbox.classList.add('hidden');
    lightboxImg.src = '';
    if (!fromPop) {
      ignorePops++;
      try {
        history.back();
      } catch {
        ignorePops--;
      }
    }
  }

  function pushGuard() {
    try {
      history.pushState({ sodfa: 'chat-guard' }, '', location.href);
    } catch {
      /* ignore */
    }
  }

  window.addEventListener('popstate', () => {
    if (ignorePops > 0) {
      ignorePops--;
      return;
    }
    if (lbOpen) {
      closeLightbox(true);
      return;
    }
    if (currentView === 'chat' && isChatActive) {
      pushGuard();
      showBanner({ id: 'leave-hint', tone: 'info', ttl: 3500, text: 'عشان تغادر المحادثة استخدم زرار «غريب جديد» 👇' });
    }
  });

  window.addEventListener('beforeunload', (e) => {
    if (currentView === 'chat' && isChatActive) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  function appendMessage(sender, text, ts, imageUrl = '', audio = null, meta = {}) {
    const row = document.createElement('div');
    row.className = `msg-row ${sender}`;
    const kind = audio && audio.url ? 'voice' : imageUrl ? 'image' : 'text';
    row.dataset.kind = kind;
    row.dataset.own = sender === 'me' ? '1' : '0';
    row._text = text || '';
    if (meta.id) row.dataset.mid = meta.id;

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';

    if (meta.reply) bubble.appendChild(buildQuote(meta.reply, sender));

    if (imageUrl) {
      const img = document.createElement('img');
      img.src = imageUrl;
      img.alt = 'صورة مرسلة';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.className = 'chat-img';
      img.addEventListener('click', () => openLightbox(imageUrl));
      bubble.appendChild(img);
    }

    if (audio && audio.url) {
      bubble.classList.add('has-voice');
      bubble.appendChild(typeof Sodfa.renderAudio === 'function' ? Sodfa.renderAudio(audio.url, audio.duration) : document.createTextNode('🎤 رسالة صوتية'));
    }

    if (text) {
      const span = document.createElement('span');
      if (imageUrl) span.className = 'chat-img-caption';
      span.textContent = text;
      bubble.appendChild(span);
    }

    const line = document.createElement('div');
    line.className = 'msg-line';
    line.appendChild(bubble);
    if (meta.id) {
      const act = document.createElement('button');
      act.type = 'button';
      act.className = 'msg-act';
      act.setAttribute('aria-label', 'رد أو تفاعل');
      act.textContent = '☺';
      act.addEventListener('click', (e) => {
        e.stopPropagation();
        openMsgMenu(row);
      });
      line.appendChild(act);
    }

    const reacts = document.createElement('div');
    reacts.className = 'msg-reacts hidden';

    const time = document.createElement('span');
    time.className = 'msg-time';
    time.textContent = formatTime(ts);

    // footer under every message: time + a clear, always-visible "reply" button
    const foot = document.createElement('div');
    foot.className = 'msg-foot';
    foot.appendChild(time);
    if (meta.id) {
      const replyBtn = document.createElement('button');
      replyBtn.type = 'button';
      replyBtn.className = 'msg-reply-btn';
      replyBtn.textContent = '↩ رد';
      replyBtn.setAttribute('aria-label', 'الرد على هذه الرسالة');
      replyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        triggerReply(row);
      });
      foot.appendChild(replyBtn);
    }

    row.appendChild(line);
    row.appendChild(reacts);
    row.appendChild(foot);
    messagesArea.appendChild(row);
    if (meta.id) msgIndex.set(meta.id, { row, mine: '', theirs: '' });

    const who = sender === 'me' ? 'أنت' : partnerAlias;
    chatTranscript.push(`[${formatTime(ts)}] ${who}: ${imageUrl ? '[صورة] ' : ''}${audio ? '[رسالة صوتية] ' : ''}${text}`);
    trimMessages();
    scrollToBottom();
  }

  let typingSafetyTimer = null;
  function hideTyping() {
    clearTimeout(typingSafetyTimer);
    typingIndicator.classList.add('hidden');
    typingIndicator.classList.remove('recording');
  }

  let scrollQueued = false;
  function scrollToBottom() {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      scrollQueued = false;
      messagesArea.scrollTop = messagesArea.scrollHeight;
    });
  }

  // Keep the DOM small in long chats so the page stays smooth
  function trimMessages() {
    while (messagesArea.childElementCount > 300) {
      const first = messagesArea.firstElementChild;
      if (first.dataset && first.dataset.mid) msgIndex.delete(first.dataset.mid);
      first.remove();
    }
  }

  function startRealMatchmaking() {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      // Server still waking up: show the searching screen and start as soon as we're connected.
      pendingMatchmaking = true;
      renderSearchingTags();
      showView('searching');
      showConnBanner('بنصحّي السيرفر.. ثواني ونبدأ البحث ⏳', 0);
      return;
    }
    sendWs({
      type: 'find_match',
      alias: profile.alias,
      hideName: profile.hideName,
      country: profile.country,
      hideCountry: profile.hideCountry,
      gender: profile.gender,
      avatar: profile.avatar,
      interests
    });
    renderSearchingTags();
    showView('searching');
  }

  startChatBtn.addEventListener('click', startRealMatchmaking);

  cancelSearchBtn.addEventListener('click', () => {
    pendingMatchmaking = false;
    sendWs({ type: 'cancel_search' });
    showView('lobby');
  });

  brandHome.addEventListener('click', () => {
    if (currentView === 'chat' && isChatActive) {
      // leaving a live chat is only possible with the "Next" button
      showBanner({ id: 'leave-hint', tone: 'info', ttl: 3500, text: 'عشان تغادر المحادثة استخدم زرار «غريب جديد» 👇' });
      return;
    }
    if (currentView === 'searching') sendWs({ type: 'cancel_search' });
    showView('lobby');
  });

  // Sending Messages & Images
  function sendAudioMessage(dataUrl, duration) {
    if (!isChatActive || !dataUrl) return;
    const meta = outgoingMeta();
    appendMessage('me', '', Date.now(), '', { url: dataUrl, duration }, meta);
    sendWs({ type: 'message', text: '', audio: dataUrl, duration, id: meta.id, reply: meta.reply });
  }

  // ---- banners (invites / requests) ----
  const bannerStack = document.getElementById('banner-stack');

  function closeBanner(id) {
    bannerStack.querySelectorAll(`[data-id="${id}"]`).forEach((el) => el.remove());
  }

  function showBanner({ id, text, actions = [], ttl = 0, tone = 'info' }) {
    if (id) closeBanner(id);
    const el = document.createElement('div');
    el.className = `banner ${tone}`;
    if (id) el.dataset.id = id;
    let timer = null;
    const close = () => {
      clearTimeout(timer);
      el.remove();
    };
    const msg = document.createElement('span');
    msg.className = 'banner-text';
    msg.textContent = text;
    el.appendChild(msg);
    actions.forEach((act) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `banner-btn ${act.kind || ''}`;
      b.textContent = act.label;
      b.addEventListener('click', () => {
        close();
        if (act.onClick) act.onClick();
      });
      el.appendChild(b);
    });
    bannerStack.appendChild(el);
    while (bannerStack.childElementCount > 3) bannerStack.firstElementChild.remove();
    if (ttl) timer = setTimeout(close, ttl);
    return { el, close };
  }

  // Small public API used by games.js / extras.js
  Object.assign(Sodfa, {
    send: sendWs,
    isChat: () => isChatActive,
    partner: () => partnerAlias,
    profile: () => profile,
    system: appendSystemMessage,
    tone: playTone,
    banner: showBanner,
    closeBanner,
    scroll: scrollToBottom,
    sendAudio: sendAudioMessage,
    setRecording: (on) => sendWs({ type: 'typing', isTyping: on, kind: 'recording' }),
    input: messageInput
  });

  function sendImageDataUrl(imageUrl) {
    if (!isChatActive || !imageUrl) return;
    const meta = outgoingMeta();
    appendMessage('me', '', Date.now(), imageUrl, null, meta);
    sendWs({ type: 'message', text: '', image: imageUrl, id: meta.id, reply: meta.reply });
  }

  attachImageBtn.addEventListener('click', () => {
    if (!isChatActive) return;
    chatImageInput.click();
  });

  chatImageInput.addEventListener('change', async () => {
    const file = chatImageInput.files && chatImageInput.files[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 900, 0.82);
      sendImageDataUrl(dataUrl);
    } catch {
      appendSystemMessage('تعذر إرسال الصورة، تأكد من اختيار ملف صورة صالح.');
    }
    chatImageInput.value = '';
  });

  messageInput.addEventListener('paste', async (e) => {
    if (!isChatActive) return;
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (!file) return;
        try {
          const dataUrl = await compressImageFile(file, 900, 0.82);
          sendImageDataUrl(dataUrl);
        } catch {
          // Ignore
        }
        break;
      }
    }
  });

  imageLightbox.addEventListener('click', () => closeLightbox());
  lightboxClose.addEventListener('click', (e) => {
    e.stopPropagation();
    closeLightbox();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && lbOpen) closeLightbox();
  });

  function sendMessage() {
    if (!isChatActive) return;
    const text = messageInput.value.trim();
    if (!text) return;

    const meta = outgoingMeta();
    appendMessage('me', text, Date.now(), '', null, meta);
    messageInput.value = '';
    messageInput.style.height = 'auto';

    clearTimeout(typingTimer);
    if (isTypingSent) {
      isTypingSent = false;
      sendWs({ type: 'typing', isTyping: false });
    }
    sendWs({ type: 'message', text, id: meta.id, reply: meta.reply });
  }

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage();
  });

  messageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  messageInput.addEventListener('input', () => {
    messageInput.style.height = 'auto';
    messageInput.style.height = `${Math.min(messageInput.scrollHeight, 120)}px`;

    if (!isChatActive) return;
    if (!isTypingSent) {
      isTypingSent = true;
      sendWs({ type: 'typing', isTyping: true });
    }
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => {
      isTypingSent = false;
      sendWs({ type: 'typing', isTyping: false });
    }, 1500);
  });

  // Icebreaker
  icebreakerBtn.addEventListener('click', () => {
    if (!isChatActive) return;
    sendWs({ type: 'icebreaker_request' });
  });

  // Save Chat Locally
  saveChatBtn.addEventListener('click', () => {
    if (chatTranscript.length === 0) return;
    const content = `محادثة غريبين\n-------------------\n${chatTranscript.join('\n')}\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ghareeben-chat-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  // Report
  reportBtn.addEventListener('click', () => {
    if (!isChatActive) return;
    sendWs({ type: 'report' });
  });

  // Next / Esc Logic
  function resetNextConfirm() {
    isConfirmingNext = false;
    clearTimeout(nextConfirmTimer);
    nextBtn.classList.remove('confirming');
    nextBtnText.textContent = 'غريب جديد';
  }

  function handleNextAction() {
    if (!isChatActive) {
      startRealMatchmaking();
      return;
    }

    if (!isConfirmingNext) {
      isConfirmingNext = true;
      nextBtn.classList.add('confirming');
      nextBtnText.textContent = 'متأكد؟';
      nextConfirmTimer = setTimeout(resetNextConfirm, 3000);
      return;
    }

    resetNextConfirm();
    isChatActive = false;
    sendWs({ type: 'next' });
    showView('searching');
  }

  nextBtn.addEventListener('click', handleNextAction);

  findAnotherBtn.addEventListener('click', () => {
    startRealMatchmaking();
  });

  backLobbyBtn.addEventListener('click', () => {
    showView('lobby');
  });

  // Initialize WebSocket
  connectWebSocket();
})();
