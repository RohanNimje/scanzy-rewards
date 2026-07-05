(function () {
  'use strict';

  const urlParams = new URLSearchParams(window.location.search);
  const CACHE_MIN_MS = 15 * 60 * 1000;
  let currentQrId = '';
  let securityPin = '';

  // ==========================================
  // 🟢 SCANZY DEMO MODE LOGIC START
  // ==========================================
  const DEMO_SHOP_ID = '9999';
  const DEMO_SHOP_PIN = '1234';
  const DEMO_MODE_PARAM = 'demo';

  function isScanzyDemoMode() {
    return urlParams.get('id') === DEMO_SHOP_ID
      && urlParams.get('pin') === DEMO_SHOP_PIN
      && urlParams.get('mode') === DEMO_MODE_PARAM;
  }

  const SCANZY_DEMO_SPONSOR = {
    name: 'LinkedIn Profile',
    imageUrl: 'https://res.cloudinary.com/doyiqcna9/image/upload/v1779251646/linkedinbanner_lnmpgg.png',
    redirectUrl: 'https://www.linkedin.com/in/rohannimje',
  };

  function clearDemoLocalStorage(shopId) {
    if (!shopId) return;
    localStorage.removeItem('scanzy_status_' + shopId);
    localStorage.removeItem('scanzy_prize_' + shopId);
    localStorage.removeItem('scanzy_name_' + shopId);
    localStorage.removeItem('scanzy_phone_' + shopId);
    localStorage.removeItem('scanzy_timer_start_' + shopId);
    localStorage.removeItem('scanzy_saved_at_' + shopId);
    localStorage.removeItem('scanzy_sponsors_' + shopId);
    localStorage.removeItem('scanzy_socials_' + shopId);
    localStorage.removeItem('scanzy_review_url_' + shopId);
    localStorage.removeItem('card_locked_' + shopId);
  }

  /** Merge API social_links with raw Mongo field variants (e.g. spaced keys). */
  function normalizeSocialLinksFromPayload(data) {
    const links = Array.isArray(data.social_links) ? data.social_links.slice() : [];
    const hasWhatsApp = links.some((row) => {
      const n = String(row.name || row.label || '').toLowerCase();
      return n.includes('whatsapp') || n.includes('wa.me');
    });
    const whatsappUrl =
      data.Whatsapp_Group
      || data['Whatsapp Group']
      || data.Whatsapp
      || '';
    if (whatsappUrl && !hasWhatsApp) {
      links.push({ name: 'WhatsApp', url: whatsappUrl });
    }
    return links;
  }

  // function buildCheckUrlQuery(shopId, pin) {
  //   let q = '/api/manager?action=checkUrl&id=' + encodeURIComponent(shopId) + '&pin=' + encodeURIComponent(pin);
  //   if (isScanzyDemoMode()) q += '&mode=' + DEMO_MODE_PARAM;
  //   return q;
  // }

  function buildCheckUrlQuery(shopId, pin) {
    const code = urlParams.get('code'); // Naya code uthao
    let q = '/api/manager?action=checkUrl';

    // Agar Hashid (naya QR) hai, toh 'code' bhejo
    if (code) {
        q += '&code=' + encodeURIComponent(code);
    } 
    // Agar purana QR hai, toh 'id' aur 'pin' bhejo
    else {
        q += '&id=' + encodeURIComponent(shopId) + '&pin=' + encodeURIComponent(pin);
    }

    if (isScanzyDemoMode()) q += '&mode=' + DEMO_MODE_PARAM;
    return q;
}
  
  function buildVerifyPinQuery(shopId, enteredPin) {
    let q = '/api/manager?action=verifyShopPin&id=' + encodeURIComponent(shopId)
      + '&enteredPin=' + encodeURIComponent(enteredPin);
    if (isScanzyDemoMode()) {
      q += '&pin=' + encodeURIComponent(DEMO_SHOP_PIN) + '&mode=' + DEMO_MODE_PARAM;
    }
    return q;
  }
  // ==========================================
  // 🟢 SCANZY DEMO MODE LOGIC END
  // ==========================================

  // ============== STATE ==============
  const state = {
    phase: 1,
    name: '',
    phone: '',
    rating: 0,
    reward: null,
    pin: '',
    timerEnd: 0,
    timerInt: null,
    shopReviewUrl: '',
    socialLinks: [],
  };

  // ============== UTIL ==============
  const $ = (s, r=document) => r.querySelector(s);
  const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
  const haptic = (p) => { if (navigator.vibrate) navigator.vibrate(p); };

  let swipeFlipEnabled = true;

  // ==========================================
  // 🟢 PHASE 1 SCROLL ARROW HINT (STATE CONTROL)
  // ==========================================
  const PHASE1_SCROLL_HIDE_Y = 20;
  const phase1ScrollHintEl = () => document.getElementById('phase1-scroll-hint');
  let phase1ScrollListenerAttached = false;

  function hardHidePhase1ScrollHint() {
    const el = phase1ScrollHintEl();
    if (!el) return;
    el.classList.remove('is-visible', 'is-hidden');
    el.style.display = 'none';
  }

  function updatePhase1ScrollHintForScroll() {
    const el = phase1ScrollHintEl();
    if (!el) return;
    if (state.phase !== 1) {
      hardHidePhase1ScrollHint();
      return;
    }
    const shouldHide = (window.scrollY || 0) > PHASE1_SCROLL_HIDE_Y;
    el.style.display = 'flex';
    el.classList.toggle('is-visible', !shouldHide);
    el.classList.toggle('is-hidden', shouldHide);
  }

  function ensurePhase1ScrollHintListeners() {
    if (phase1ScrollListenerAttached) return;
    window.addEventListener('scroll', updatePhase1ScrollHintForScroll, { passive: true });
    // 🚀 BSS YEH WALA RECTANGLE WAPAS ADD KARNA HAI CLICK KE LIYE
  const el = document.getElementById('phase1-scroll-hint');
  if (el) {
    // 1. Pehle iska pointer event enable karo taaki click pakad sake
    el.style.pointerEvents = 'auto'; 
    el.style.cursor = 'pointer';

    // 2. Click karne par smoothly niche scroll karo
    el.addEventListener('click', function() {
      window.scrollTo({
        top: document.body.scrollHeight, // S8 aur M31 par stats ko perfect view mein laane ke liye
        behavior: 'smooth'
      });
    });
  }
    phase1ScrollListenerAttached = true;
  }
  // ==========================================
  // 🟢 PHASE 1 SCROLL ARROW HINT END
  // ==========================================

  // ---> YAHAN SE ADD KARO (Locking Utilities) <---
  function cardLockKey() { return currentQrId ? ('card_locked_' + currentQrId) : ''; }
  function isCardLocked() {
    const k = cardLockKey();
    return !!(k && localStorage.getItem(k) === 'true');
  }
  function lockCardNow() {
    const k = cardLockKey();
    if (!k) return;
    localStorage.setItem(k, 'true');
  }
  // ---> YAHAN TAK <---

  function hideLoader() {
    const loader = $('#loader-wrapper');
    if (!loader) return;
    loader.classList.add('loader-dismissed');
    setTimeout(() => { loader.style.display = 'none'; }, 800);
  }

  function showFatal(title, message, emoji) {
    const fs = $('#fatal-screen');
    if (!fs) return;
    if (emoji && $('#fatal-emoji')) $('#fatal-emoji').textContent = emoji;
    if ($('#fatal-title')) $('#fatal-title').textContent = title;
    if ($('#fatal-message')) $('#fatal-message').textContent = message;
    fs.classList.remove('hidden');
    const app = $('#app');
    if (app) app.classList.add('hidden');
  }

  // function purgeStaleScanzyCache(shopId) {
  //   const savedAt = localStorage.getItem('scanzy_saved_at_' + shopId);
  //   if (!savedAt) return;
  //   if (Date.now() - parseInt(savedAt, 10) <= CACHE_MIN_MS) return;
  //   localStorage.removeItem('scanzy_status_' + shopId);
  //   localStorage.removeItem('scanzy_prize_' + shopId);
  //   localStorage.removeItem('scanzy_name_' + shopId);
  //   localStorage.removeItem('scanzy_phone_' + shopId);
  //   localStorage.removeItem('scanzy_timer_start_' + shopId);
  //   localStorage.removeItem('scanzy_saved_at_' + shopId);
  //   localStorage.removeItem('scanzy_sponsors_' + shopId);
  //   localStorage.removeItem('scanzy_socials_' + shopId);
  //   localStorage.removeItem('scanzy_review_url_' + shopId);
  // }

  function purgeStaleScanzyCache(shopId) {
    // 🚀 FIX: Humne saara logic hata diya hai. 
    // Ab yeh function kabhi bhi localStorage ko clear nahi karega.
    // App kabhi crash nahi hogi aur data hamesha safe rahega.
    return;
  }

  function saveDataToMongoDB(actionType, qrId, name, phone, prize, rating) {
    fetch('/api/manager', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: actionType,
        qrId,
        name,
        phone,
        prize,
        rating: rating || 0,
        // rating: actionType === 'claim' ? undefined : (rating || 0),
      }),
    }).then(r => r.json()).catch(() => {});
  }

  let sponsorHasViewed = false;
  let sponsorHasClicked = false;
  function trackSponsorEvent(sponsorName, trackType) {
    fetch('/api/manager', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'sponsor_track',
        qrId: currentQrId,
        sponsorName,
        trackType,
      }),
    }).catch(() => {});
  }

 function showSponsorBanner(sponsorsList) {
    const titleEl = $('#sponsor-title-text');
    const subEl = $('#sponsor-sub-text');
    const visitEl = $('#sponsor-visit-btn');
    const iconSlot = $('#sponsor-icon-slot');
    const expImg = $('#sponsor-expanded-img');
    const container = $('#sponsor-banner-container');
    
    if (!titleEl || !visitEl) return;
    if (!sponsorsList || !sponsorsList.length) return;

    let lastIndex = localStorage.getItem('smartSpinAdIndex');
    let adIndex;
    if (lastIndex !== null) {
      adIndex = (parseInt(lastIndex, 10) + 1) % sponsorsList.length;
    } else {
      adIndex = (parseInt(currentQrId, 10) || 1) % sponsorsList.length;
    }
    localStorage.setItem('smartSpinAdIndex', String(adIndex));
    const ad = sponsorsList[adIndex];

    titleEl.textContent = ad.name || 'Partner';
    if (subEl) subEl.textContent = 'Tap Visit to explore this partner.';
    visitEl.setAttribute('href', ad.redirectUrl || '#');

    if (iconSlot && ad.imageUrl) {
      iconSlot.textContent = '';
      const img = document.createElement('img');
      img.src = ad.imageUrl;
      img.alt = '';
      img.className = 'w-full h-full object-cover rounded-xl';
      iconSlot.appendChild(img);
    }
    
    // Set big image naturally
    if (expImg && ad.imageUrl) {
      expImg.src = ad.imageUrl;
    }
    
    if (container) {
      container.onclick = (e) => {
        // Track clikcs if expanded view is visible
        const expView = $('#sponsor-expanded-view');
        if (expView && !expView.classList.contains('hidden')) {
          if(ad.redirectUrl && ad.redirectUrl !== '#') window.open(ad.redirectUrl, '_blank');
          if (!sponsorHasClicked) {
            trackSponsorEvent(ad.name, 'Clicked');
            sponsorHasClicked = true;
          }
        }
      };
    }

    if (!sponsorHasViewed) {
      trackSponsorEvent(ad.name, 'Viewed');
      sponsorHasViewed = true;
    }
    visitEl.onclick = (e) => {
      e.stopPropagation();
      if (!sponsorHasClicked) {
        trackSponsorEvent(ad.name, 'Clicked');
        sponsorHasClicked = true;
      }
    };
  }

  function linksFromApiSocialData(links) {
    const fallback = [
      { type: 'instagram', url: 'https://instagram.com', label: 'Instagram' },
      { type: 'whatsapp', url: 'https://wa.me/0', label: 'WhatsApp' },
      { type: 'google', url: '#', label: 'Review' },
      { type: 'website', url: '#', label: 'Website' },
    ];
    if (!links || !links.length) return fallback;
    return links.map((row) => {
      const name = String(row.name || row.label || 'Link');
      const url = row.url || '#';
      const n = name.toLowerCase();
      let type = 'website';
      if (n.includes('instagram') || n.includes('insta')) type = 'instagram';
      else if (n.includes('whatsapp') || n.includes('wa.me')) type = 'whatsapp';
      else if (n.includes('twitter') || /\bx\b/.test(n)) type = 'twitter';
      else if (n.includes('telegram') || n.includes('t.me')) type = 'telegram';
      else if (n.includes('facebook') || n.includes('fb')) type = 'facebook';
      else if (n.includes('youtube')) type = 'youtube';
      else if (n.includes('google') || n.includes('review') || n.includes('maps')) type = 'google';
      return { type, url, label: row.name || row.label || name };
    });
  }

// ============== PHASE CONTROL (FIXED FOR BUTTON VISIBILITY) ==============
function showPhase(n) {
  state.phase = n;
  const appRoot = $('#app');
  if (appRoot) appRoot.dataset.phase = String(n);
  $$('.phase').forEach(p => p.classList.remove('active'));

  // Phase 1 scroll hint: visible only in Phase 1, never elsewhere.
  if (n === 1) {
    ensurePhase1ScrollHintListeners();
    updatePhase1ScrollHintForScroll();
  } else {
    hardHidePhase1ScrollHint();
  }
  
  // Toggling simple hidden classes, NO fixed CSS heights
  const expView = $('#sponsor-expanded-view');
  const cmpView = $('#sponsor-compact-view');
  if(n >= 4) {
    if(expView) expView.classList.remove('hidden');
    if(cmpView) cmpView.classList.add('hidden');
  } else {
    if(expView) expView.classList.add('hidden');
    if(cmpView) cmpView.classList.remove('hidden');
  }

  const wheelStage = $('#wheel-stage');
  if (n === 1) {
    wheelStage.classList.remove('hidden');
    wheelStage.classList.add('wheel-blurred');
    wheelStage.classList.remove('wheel-sharp');
    $('#phase-1').classList.add('active');
  } else if (n === 2) {
    wheelStage.classList.remove('hidden');
    wheelStage.classList.add('wheel-sharp');
    wheelStage.classList.remove('wheel-blurred');
    $('#phase-2').classList.add('active');
  } else if (n === 3) {
    wheelStage.classList.remove('hidden');
    wheelStage.classList.add('wheel-blurred');
    wheelStage.classList.remove('wheel-sharp');
    $('#phase-3').classList.add('active');
  } else if (n >= 4) {
    wheelStage.classList.add('hidden');
    $('#ticket-section').classList.add('active');
    
    // Enforce Congratulations Text Visibility Always
    const congratsOuter = document.getElementById('congrats-text-outer');
    if (congratsOuter) {
      congratsOuter.classList.remove('hidden');
      congratsOuter.style.display = 'block'; 
    }

    // Exact matching tags according to line 156 (h2) and line 157 (p)
    const cTitle = document.querySelector('#congrats-text-outer h2');
    const cSub = document.querySelector('#congrats-text-outer p');
    
  // Review ke baad normal initial Phase 4 text hamesha dikhao. 
    // Final lock text PIN dalne ke baad 'completeUnlockFlow' se aayega.
    if (cTitle) cTitle.textContent = "Congratulations!";
    // if (cSub) {
    //   cSub.textContent = "YOU UNLOCKED A PREMIUM REWARD";
    //   cSub.style.color = '';
    //   cSub.style.fontWeight = '';
    //   cSub.style.whiteSpace = '';
    // }

    if (cSub) {
                let tempStatus = localStorage.getItem('scanzy_status_' + (currentQrId || ''));
                let tempLocked = localStorage.getItem('card_locked_' + (currentQrId || '')) === 'true';

                if (tempStatus === 'used') {
                    cSub.innerHTML = 'OFFER VERIFIED & REDEEMED ✓';
                    cSub.style.color = '#16A34A';
                    cSub.style.fontWeight = '';
                } 
                else if (tempLocked) {
                    cSub.innerHTML = 'REWARD SUCCESSFULLY CLAIMED & LOCKED ✓';
                    cSub.style.color = '#2563EB';
                    cSub.style.fontWeight = '800';
                } 
                else {
                    cSub.innerHTML = 'You unlocked a premium reward';
                    // cSub.style.color = '#D97706';
                    cSub.style.color = '#F59E0B'; // Amber Gold
                    cSub.style.textShadow = '0px 2px 10px rgba(245, 158, 11, 0.5), 0px 0px 2px rgba(0,0,0,0.5)';
                    cSub.style.fontWeight = '';
                }
                cSub.style.whiteSpace = 'nowrap';
            }
    
  }

  const dock = $('#socials-dock');
  if (n >= 4) {
    if (dock.classList.contains('hidden')) {
      dock.classList.remove('hidden');
      dock.classList.add('slide-up');
    }
  } else {
    dock.classList.add('hidden');
    dock.classList.remove('slide-up');
  }
}


  // ============== AUDIO (live.js Web Audio: tick / win / click + v0 chords) ==============
  let audioContext = null;
  function getAudioContext() {
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    return audioContext;
  }

  function playTickSound(freq = 650, vol = 0.12) {
    try {
      const ctx = getAudioContext();
      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);
      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(freq, ctx.currentTime);
      gainNode.gain.setValueAtTime(vol, ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.044);
      oscillator.start(ctx.currentTime);
      oscillator.stop(ctx.currentTime + 0.048);
    } catch (e) { /* ignore */ }
  }

  function playWinSound() {
    try {
      const ctx = getAudioContext();
      const notes = [523, 659, 784, 988, 1047, 1318];
      notes.forEach((frequency, index) => {
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();
        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);
        const startTime = ctx.currentTime + index * 0.1;
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(frequency, startTime);
        gainNode.gain.setValueAtTime(0.18, startTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + 0.45);
        oscillator.start(startTime);
        oscillator.stop(startTime + 0.48);
      });
    } catch (e) { /* ignore */ }
  }

  function playClickSound() {
    try {
      const ctx = getAudioContext();
      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, ctx.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.08);
      gainNode.gain.setValueAtTime(0.08, ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
      oscillator.start(ctx.currentTime);
      oscillator.stop(ctx.currentTime + 0.12);
    } catch (e) { /* ignore */ }
  }

  function ensureAudio() {
    const a = getAudioContext();
    if (a.state === 'suspended') a.resume();
    return a;
  }

  function tone(freq, dur=0.18, type='sine', gainPeak=0.12, delay=0) {
    const a = ensureAudio();
    const t0 = a.currentTime + delay;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(a.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  function playTick() {
    playTickSound(1400, 0.05);
  }
  function playSuccessChord() {
    // Major chord rising
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.6, 'sine', 0.13, i * 0.06));
  }
  function playVIPChord() {
    // Big spread chord
    [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 1.1, 'triangle', 0.14, i * 0.05));
    // Sparkle high tones
    setTimeout(() => {
      [1318.5, 1567.98, 2093.0].forEach((f, i) => tone(f, 0.45, 'sine', 0.10, i * 0.08));
    }, 280);
  }

  // // 🔊 Real-World Premium Glass Break Sound + Haptic Sync Engine
  // function playGlassBreakSound() {
  //   try {
  //       // 🚀 SMART HAPTIC: Yeh phone ko physically jhatka dega hand mein
  //       if (navigator.vibrate) {
  //           navigator.vibrate([60, 40, 60, 40, 80, 60, 120]); 
  //       }

  //       // 🎵 COMPLEX AUDIO CONTEXT SYNTHESIS
  //       const ctx = ensureAudio();
  //       const freqs = [1400, 1650, 900, 2200, 450]; // Shrill glass pitch frequencies
  //       freqs.forEach((f, i) => {
  //           const o = ctx.createOscillator();
  //           const g = ctx.createGain();
  //           o.connect(g);
  //           g.connect(ctx.destination);
  //           o.type = 'sawtooth'; // Crack sharp texture ke liye
  //           o.frequency.setValueAtTime(f, ctx.currentTime);
  //           g.gain.setValueAtTime(0.18 / (i + 1), ctx.currentTime);
  //           g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12 + (i * 0.02));
  //           o.start(ctx.currentTime);
  //           o.stop(ctx.currentTime + 0.35);
  //       });
  //   } catch (e) { 
  //       console.log("Audio play blocked by browser sandbox policy"); 
  //   }
  // }


  // 🔊 100% Realistic Human Feel Card Shatter Sound Engine (No Oscillators!)
  function playGlassBreakSound() {
    try {
        // 🚀 PREMIUM HAPTIC: Haath mein asali jhatka lagne ke liye refined pattern
        if (navigator.vibrate) {
            navigator.vibrate([40, 30, 50, 40, 100]); 
        }

        const ctx = ensureAudio();
        const now = ctx.currentTime;

        // 🧠 GENIUS SOLUTION: Noise Buffer banayenge jo kanch/plastic ki crack aur friction texture dega
        const bufferSize = ctx.sampleRate * 0.4; // 0.4 seconds ka sound duration
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        
        // Random values fill karenge taaki organically "noise" bane, mechanical tone nahi
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noiseNode = ctx.createBufferSource();
        noiseNode.buffer = buffer;

        // 🎛️ FILTERS: High-pass filter laga kar sound ko sharp aur crisp banayenge
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(1200, now); // Sharp snapping pitch
        filter.frequency.exponentialRampToValueAtTime(300, now + 0.35); // Niche aate waqt friction tone

        const gainNode = ctx.createGain();
        gainNode.gain.setValueAtTime(0.3, now); // Initial loud snapping impact
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.38); // Smooth organic decay

        // Sabko aapas mein connect karo
        noiseNode.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(ctx.destination);

        // 🎵 EK LOW THUD CHORD (Card ke tootne ki gूंज)
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(180, now); // Bhaari impact frequency
        oscGain.gain.setValueAtTime(0.15, now);
        oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(oscGain).connect(ctx.destination);

        // Audio Start karo
        noiseNode.start(now);
        osc.start(now);
        noiseNode.stop(now + 0.4);
        osc.stop(now + 0.4);

    } catch (e) { 
        console.log("Audio play blocked by browser policy"); 
    }
  }

  // ============== CONFETTI ==============
  function confettiBurst() {
    const end = Date.now() + 1400;
    const colors = ['#4f46e5', '#0b1220', '#059669', '#f59e0b', '#e11d48', '#ffffff'];
    (function frame() {
      confetti({ particleCount: 6, angle: 60, spread: 70, startVelocity: 55, origin: { x: 0, y: 0.7 }, colors });
      confetti({ particleCount: 6, angle: 120, spread: 70, startVelocity: 55, origin: { x: 1, y: 0.7 }, colors });
      if (Date.now() < end) requestAnimationFrame(frame);
    })();
    confetti({ particleCount: 130, spread: 100, origin: { y: 0.6 }, colors });
  }
  function confettiVIP() {
    const colors = ['#4f46e5', '#0b1220', '#059669', '#f59e0b', '#e11d48', '#ffffff', '#a78bfa'];
    const duration = 2400;
    const end = Date.now() + duration;
    // Big initial blast
    confetti({ particleCount: 220, spread: 160, startVelocity: 65, origin: { y: 0.55 }, colors });
    (function frame() {
      confetti({ particleCount: 9, angle: 60, spread: 80, startVelocity: 60, origin: { x: 0, y: 0.65 }, colors });
      confetti({ particleCount: 9, angle: 120, spread: 80, startVelocity: 60, origin: { x: 1, y: 0.65 }, colors });
      confetti({ particleCount: 4, spread: 360, startVelocity: 30, origin: { x: 0.5, y: 0.4 }, colors, scalar: 1.2 });
      if (Date.now() < end) requestAnimationFrame(frame);
    })();
  }

  // ============== WHEEL (default 6 segments; API can replace via applyLiveOffersToSegments) ==============
  const OFFER_WHEEL_COLORS = ['#0f172a', '#5b21b6', '#065f46', '#3730a3', '#9f1239', '#b45309'];
  let SEGMENTS = [
    { label: '₹50 OFF',     color: '#0f172a', text: '#ffffff', reward: { title: '₹50 OFF',      sub: 'On purchases above ₹299',     category: 'discount'  } },
    { label: 'FREE GIFT',   color: '#5b21b6', text: '#ffffff', reward: { title: 'Free Gift',    sub: 'Surprise gift at the counter', category: 'gift'      } },
    { label: '10% OFF',     color: '#065f46', text: '#ffffff', reward: { title: '10% OFF',      sub: 'On your entire bill today',    category: 'discount'  } },
    { label: 'ICE CREAM',   color: '#3730a3', text: '#ffffff', reward: { title: 'Free Ice Cream', sub: 'Any single scoop · on us',   category: 'ice-cream' } },
    { label: '₹100 OFF',    color: '#9f1239', text: '#ffffff', reward: { title: '₹100 OFF',     sub: 'On purchases above ₹499',     category: 'discount'  } },
    { label: 'FREE COFFEE', color: '#b45309', text: '#ffffff', reward: { title: 'Free Coffee',  sub: 'Any small beverage, on us',   category: 'coffee'    } },
  ];

  function guessCategoryFromLabel(text) {
    const t = String(text || '').toLowerCase();
    if (t.includes('ice') || t.includes('cream')) return 'ice-cream';
    if (t.includes('coffee')) return 'coffee';
    if (t.includes('gift')) return 'gift';
    return 'discount';
  }

  function applyLiveOffersToSegments(offers) {
    if (!offers || !offers.length) return;
    SEGMENTS = offers.map((o, i) => {
      const label = o.text || o.label || 'Offer';
      return {
        label,
        color: OFFER_WHEEL_COLORS[i % OFFER_WHEEL_COLORS.length],
        text: '#ffffff',
        weight: o.weight,
        reward: {
          title: label,
          sub: o.sub || 'Valid only at this store · One-time use',
          category: guessCategoryFromLabel(label),
        },
      };
    });
  }

  function segmentUsesWeights() {
    return SEGMENTS.some((s) => s.weight != null && Number(s.weight) > 0);
  }

  function pickSpinIndex() {
    if (!segmentUsesWeights()) {
      return Math.floor(Math.random() * SEGMENTS.length);
    }
    const pool = [];
    SEGMENTS.forEach((s, i) => {
      const w = Math.max(1, Math.floor(Number(s.weight)) || 1);
      for (let k = 0; k < w; k++) pool.push(i);
    });
    if (!pool.length) return Math.floor(Math.random() * SEGMENTS.length);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const wheelEl = $('#wheel');
  const wctx = wheelEl.getContext('2d');
  const W = wheelEl.width, H = wheelEl.height;
  const CX = W / 2, CY = H / 2, R = W / 2 - 32;
  let rotation = 0;

  function drawWheel(rot) {
    wctx.clearRect(0, 0, W, H);
    const seg = (Math.PI * 2) / SEGMENTS.length;

    // ── Outer chrome bezel (silver gradient) ─────────────────────
    const bezel = wctx.createLinearGradient(0, CY - R - 24, 0, CY + R + 24);
    bezel.addColorStop(0,   '#f1f5f9');
    bezel.addColorStop(0.45,'#94a3b8');
    bezel.addColorStop(0.5, '#64748b');
    bezel.addColorStop(0.55,'#94a3b8');
    bezel.addColorStop(1,   '#1e293b');
    wctx.beginPath();
    wctx.arc(CX, CY, R + 24, 0, Math.PI * 2);
    wctx.fillStyle = bezel;
    wctx.fill();

    // Inner deep ink ring
    wctx.beginPath();
    wctx.arc(CX, CY, R + 12, 0, Math.PI * 2);
    const ink = wctx.createRadialGradient(CX, CY - R, 8, CX, CY, R + 12);
    ink.addColorStop(0, '#1e293b');
    ink.addColorStop(1, '#0b1220');
    wctx.fillStyle = ink;
    wctx.fill();

    // ── Segments with radial depth + inner highlight stripe ──────
    SEGMENTS.forEach((s, i) => {
      const a0 = i * seg + rot - Math.PI / 2 - seg / 2;
      const a1 = a0 + seg;

      wctx.beginPath();
      wctx.moveTo(CX, CY);
      wctx.arc(CX, CY, R, a0, a1);
      wctx.closePath();
      const grad = wctx.createRadialGradient(CX, CY, R * 0.18, CX, CY, R);
      grad.addColorStop(0,   shade(s.color, 26));
      grad.addColorStop(0.55, shade(s.color, 6));
      grad.addColorStop(1,   shade(s.color, -10));
      wctx.fillStyle = grad;
      wctx.fill();

      // Crisp white divider lines between segments
      wctx.strokeStyle = 'rgba(255,255,255,0.18)';
      wctx.lineWidth = 1.5;
      wctx.stroke();

      // Subtle inner highlight arc near outer edge for "polished" feel
      wctx.beginPath();
      wctx.arc(CX, CY, R - 4, a0 + 0.04, a1 - 0.04);
      wctx.strokeStyle = 'rgba(255,255,255,0.14)';
      wctx.lineWidth = 6;
      wctx.stroke();


      wctx.save();
      
      // 1. Boundary Clipping: Text ko sirf apne segment ke andar restrict karne ke liye path banaya
      wctx.beginPath();
      wctx.moveTo(CX, CY);
      wctx.arc(CX, CY, R, a0, a0 + seg);
      wctx.closePath();
      wctx.clip(); // Ab is path ke bahar text kabhi ja hi nahi sakta!

      // 2. Aapka exact favorite old rendering logic
      wctx.translate(CX, CY);
      wctx.rotate(a0 + seg / 2);
      wctx.textAlign = 'right';
      wctx.textBaseline = 'middle';
      wctx.fillStyle = s.text;
      
      // STRICTLY 30px BOLD (No size scaling, no horizontal squeezing!)
      wctx.font = '800 30px Inter';
      
      wctx.shadowColor = 'rgba(0,0,0,0.45)';
      wctx.shadowBlur = 6;
      wctx.shadowOffsetY = 2;
      
      // Exact same text placement and alignment
      wctx.fillText(s.label, R - 38, 0);
      
      wctx.restore();
      
    });

    // ── Top vignette (subtle) ────────────────────────────────────
    const gloss = wctx.createLinearGradient(0, CY - R, 0, CY + R);
    gloss.addColorStop(0,   'rgba(255,255,255,0.14)');
    gloss.addColorStop(0.5, 'rgba(255,255,255,0)');
    gloss.addColorStop(1,   'rgba(0,0,0,0.20)');
    wctx.beginPath();
    wctx.arc(CX, CY, R, 0, Math.PI * 2);
    wctx.fillStyle = gloss;
    wctx.fill();

    // ── LED dot ring (pegs around the rim) ───────────────────────
    const dotCount = 24;
    for (let i = 0; i < dotCount; i++) {
      const ang = (i / dotCount) * Math.PI * 2;
      const x = CX + Math.cos(ang) * (R + 6);
      const y = CY + Math.sin(ang) * (R + 6);
      wctx.beginPath();
      wctx.arc(x, y, 3.2, 0, Math.PI * 2);
      wctx.fillStyle = i % 2 === 0 ? '#fde68a' : 'rgba(255,255,255,0.85)';
      wctx.shadowColor = 'rgba(253, 230, 138, 0.7)';
      wctx.shadowBlur = 8;
      wctx.fill();
      wctx.shadowBlur = 0;
    }

    // Outer rim hairline
    wctx.beginPath();
    wctx.arc(CX, CY, R + 0.5, 0, Math.PI * 2);
    wctx.strokeStyle = 'rgba(255,255,255,0.10)';
    wctx.lineWidth = 1.5;
    wctx.stroke();

    // ── Center hub — chrome bezel ────────────────────────────────
    wctx.beginPath();
    wctx.arc(CX, CY, 70, 0, Math.PI * 2);
    const hubBezel = wctx.createLinearGradient(0, CY - 70, 0, CY + 70);
    hubBezel.addColorStop(0,   '#f8fafc');
    hubBezel.addColorStop(0.5, '#cbd5e1');
    hubBezel.addColorStop(1,   '#475569');
    wctx.fillStyle = hubBezel;
    wctx.fill();

    // Inner dark dome
    wctx.beginPath();
    wctx.arc(CX, CY, 56, 0, Math.PI * 2);
    const dome = wctx.createRadialGradient(CX - 14, CY - 18, 4, CX, CY, 56);
    dome.addColorStop(0, '#1e293b');
    dome.addColorStop(1, '#0b1220');
    wctx.fillStyle = dome;
    wctx.fill();

    // Hub gold accent ring
    wctx.beginPath();
    wctx.arc(CX, CY, 50, 0, Math.PI * 2);
    wctx.strokeStyle = 'rgba(253,230,138,0.45)';
    wctx.lineWidth = 1.5;
    wctx.stroke();

    // Brand mark
    wctx.fillStyle = '#fde68a';
    wctx.font = '900 22px Inter';
    wctx.textAlign = 'center';
    wctx.textBaseline = 'middle';
    wctx.shadowColor = 'rgba(0,0,0,0.45)';
    wctx.shadowBlur = 6;
    wctx.fillText('SZ', CX, CY + 1);
    wctx.shadowBlur = 0;
  }
  function shade(hex, amt) {
    // Shift hex lightness by amt (positive=lighter, negative=darker)
    const c = hex.replace('#','');
    const r = clamp255(parseInt(c.substring(0,2),16) + amt);
    const g = clamp255(parseInt(c.substring(2,4),16) + amt);
    const b = clamp255(parseInt(c.substring(4,6),16) + amt);
    return '#' + [r,g,b].map(x => x.toString(16).padStart(2,'0')).join('');
  }
  function clamp255(v) { return Math.max(0, Math.min(255, v)); }

  function spin(callback) {
    const seg = (Math.PI * 2) / SEGMENTS.length;
    const idx = pickSpinIndex();
    const winSeg = SEGMENTS[idx];

    // Pointer is at top (12 o'clock = -PI/2). With our drawing, segment i is centered at angle i*seg + rot - PI/2.
    // We want segment idx center to land at -PI/2 (i.e. top), so:
    // i*seg + rot - PI/2 = -PI/2  -> rot = -i*seg (mod 2pi)
    const targetMod = ((-idx * seg) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const turns = 6 + Math.floor(Math.random() * 2); // full turns
    const startRot = rotation;
    const finalRot = startRot - (startRot % (Math.PI * 2)) + Math.PI * 2 * turns + targetMod;
    const totalDelta = finalRot - startRot;

    const duration = 5200;
    const t0 = performance.now();
    function ease(t) { return 1 - Math.pow(1 - t, 4); }
    let lastSegIndex = -1;

    function frame(now) {
      const t = Math.min((now - t0) / duration, 1);
      const e = ease(t);
      rotation = startRot + totalDelta * e;
      drawWheel(rotation);

      // Tick on segment crossings
      const cur = Math.floor(((rotation % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / seg);
      if (cur !== lastSegIndex) {
        lastSegIndex = cur;
        if (t < 0.98) {
          const speed = 1 - t;
          playTickSound(380 + speed * 780, 0.05 + speed * 0.16);
          haptic(8);
        }
      }

      if (t < 1) requestAnimationFrame(frame);
      else {
        state.reward = winSeg.reward;
        setTimeout(() => { playWinSound(); }, 80);
        if (currentQrId) {
          localStorage.setItem('scanzy_status_' + currentQrId, 'pending');
          localStorage.setItem('scanzy_prize_' + currentQrId, state.reward.title);
          localStorage.setItem('scanzy_name_' + currentQrId, state.name || '');
          localStorage.setItem('scanzy_phone_' + currentQrId, state.phone || '');
          localStorage.setItem('scanzy_saved_at_' + currentQrId, String(Date.now()));
          saveDataToMongoDB('spin', currentQrId, state.name, state.phone, state.reward.title, 0);
        }
        callback && callback(winSeg);
      }
    }
    requestAnimationFrame(frame);
  }

// ============== TIMER ==============
function startCountdown(durationMs) {
  state.timerEnd = Date.now() + durationMs;
  const el = $('#timer');
  
  function tick() {
    const left = Math.max(0, state.timerEnd - Date.now());
    const m = Math.floor(left / 60000);
    const s = Math.floor((left % 60000) / 1000);
    el.textContent = String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0');
    
    if (left <= 0) {
      clearInterval(state.timerInt);
      el.textContent = 'EXPIRED';
      el.classList.remove('text-emerald-700','bg-emerald-50','ring-emerald-200');
      el.classList.add('text-rose-600','bg-rose-50','ring-rose-200');

      // 🚀 SECURITY FIX: Timer zero hote hi localStorage ko permanently 'used' mark kar do!
      // Isse refresh karne par timer ZINDAGI mein kabhi dobara shuru nahi hoga.
      if (currentQrId) {
          localStorage.setItem('scanzy_status_' + currentQrId, 'used');
      }

      // 🚀 TRIGGER 1: TIMER EXPIRED SHATTER
      const flipperCard = $('#flipper'); 
      if (flipperCard && !flipperCard.classList.contains('broken-card-effect')) {
          flipperCard.classList.add('broken-card-effect');
          haptic([50, 100, 250, 50, 300]); 
          playGlassBreakSound();
        
          // if (document.querySelector('#congrats-text-outer p')) {
          //   document.querySelector('#congrats-text-outer p').innerHTML = 'OFFER VERIFIED & REDEEMED ✓';
          // }

          if (document.querySelector('#congrats-text-outer p')) {
                    let targetText = document.querySelector('#congrats-text-outer p');
                    
                    targetText.innerHTML = 'OFFER VERIFIED & REDEEMED ✓';
                    targetText.style.color = '#16A34A'; // 🟢 Asali Success Green
                    // targetText.style.fontWeight = '900';
                    targetText.style.textShadow = '0 0 15px rgba(22, 163, 74, 0.6)'; // 🔥 Dopamine Glow Effect!
                }
        
          // Badge card ke parent/section mein lagao taaki laal chamke
          const ticketSection = $('#ticket-section');
          if (ticketSection && !document.querySelector('.red-exclamation-badge')) {
              const badge = document.createElement('div');
              badge.className = 'red-exclamation-badge';
              badge.innerHTML = '!';
              // ticketSection.appendChild(badge);
              flipperCard.parentElement.style.position = 'relative';
              flipperCard.parentElement.appendChild(badge);
          }
      }
    }
  }
  
  tick();
  clearInterval(state.timerInt);
  state.timerInt = setInterval(tick, 1000);
}

  // ============== TICKET PARALLAX ==============
  const tilt = $('#tilt');
  function applyTilt(x, y) {
    if (!tilt) return;
    const rx = (-y * 10).toFixed(2);
    const ry = ( x * 14).toFixed(2);
    const tz = '6px';
    tilt.style.transform = `perspective(1100px) rotateX(${rx}deg) rotateY(${ry}deg) translateZ(${tz})`;
  }
  function resetTilt() {
    if (!tilt) return;
    tilt.style.transform = 'perspective(1100px) rotateX(0deg) rotateY(0deg) translateZ(0)';
  }
  if (tilt) {
    tilt.addEventListener('mousemove', (e) => {
      const r = tilt.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      applyTilt(x, y);
    });
    tilt.addEventListener('mouseleave', resetTilt);
    tilt.addEventListener('touchmove', (e) => {
      const t = e.touches[0]; if (!t) return;
      const r = tilt.getBoundingClientRect();
      const x = (t.clientX - r.left) / r.width - 0.5;
      const y = (t.clientY - r.top) / r.height - 0.5;
      applyTilt(x, y);
    }, { passive: true });
    tilt.addEventListener('touchend', resetTilt);
  }

  // ============== DYNAMIC SOCIALS ==============
  const SOCIAL_LIBRARY = {
    instagram: {
      name: 'Instagram',
      bg: 'linear-gradient(135deg, #f58529, #dd2a7b 50%, #8134af 100%)',
      fg: '#ffffff',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-5 h-5"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>'
    },
    whatsapp: {
      name: 'WhatsApp',
      bg: 'linear-gradient(135deg, #25d366, #128c7e)',
      fg: '#ffffff',
      icon: '<svg viewBox="0 0 24 24" fill="currentColor" class="w-5 h-5"><path d="M20.52 3.48A11.93 11.93 0 0012.04 0C5.5 0 .2 5.3.2 11.84c0 2.09.55 4.13 1.6 5.93L0 24l6.4-1.68a11.83 11.83 0 005.64 1.44h.01c6.54 0 11.84-5.3 11.84-11.84 0-3.16-1.23-6.13-3.37-8.44zM12.05 21.6a9.74 9.74 0 01-4.96-1.36l-.36-.21-3.79 1 .98-3.69-.23-.38a9.78 9.78 0 01-1.5-5.13c0-5.42 4.41-9.83 9.84-9.83a9.78 9.78 0 016.96 2.88 9.78 9.78 0 012.88 6.96c0 5.43-4.41 9.84-9.82 9.84zm5.39-7.36c-.3-.15-1.74-.86-2.01-.96-.27-.1-.46-.15-.66.15-.2.3-.76.96-.93 1.16-.17.2-.34.22-.63.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.74-1.64-2.04-.17-.3-.02-.46.13-.6.13-.13.3-.34.45-.51.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.51-.07-.15-.66-1.6-.91-2.18-.24-.57-.49-.5-.66-.5l-.56-.01c-.2 0-.51.07-.78.37-.27.3-1.03 1-1.03 2.45 0 1.45 1.05 2.85 1.2 3.05.15.2 2.07 3.16 5.02 4.43.7.3 1.25.48 1.68.62.7.22 1.34.19 1.85.12.56-.08 1.74-.71 1.99-1.4.24-.7.24-1.29.17-1.4-.07-.12-.27-.2-.57-.34z"/></svg>'
    },
    twitter: {
      name: 'X / Twitter',
      bg: 'linear-gradient(135deg, #0b1220, #1e293b)',
      fg: '#ffffff',
      icon: '<svg viewBox="0 0 24 24" fill="currentColor" class="w-5 h-5"><path d="M18.244 2H21.5l-7.46 8.523L23 22h-6.835l-5.36-6.99L4.5 22H1.244l7.97-9.108L1 2h6.97l4.84 6.39L18.244 2zm-1.2 18h1.86L7.04 4H5.06l11.984 16z"/></svg>'
    },
    telegram: {
      name: 'Telegram',
      bg: 'linear-gradient(135deg, #0088cc, #229ED9)',
      fg: '#ffffff',
      icon: '<svg viewBox="0 0 24 24" fill="currentColor" class="w-5 h-5" aria-hidden="true"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.831-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.642z"/></svg>'
    },
    facebook: {
      name: 'Facebook',
      bg: 'linear-gradient(135deg, #1877f2, #0c5ed1)',
      fg: '#ffffff',
      icon: '<svg viewBox="0 0 24 24" fill="currentColor" class="w-5 h-5"><path d="M22 12a10 10 0 10-11.56 9.88v-6.99h-2.5V12h2.5V9.79c0-2.47 1.47-3.84 3.72-3.84 1.08 0 2.21.2 2.21.2v2.43H15.2c-1.22 0-1.6.76-1.6 1.54V12h2.72l-.43 2.89h-2.29v6.99A10 10 0 0022 12z"/></svg>'
    },
    youtube: {
      name: 'YouTube',
      bg: 'linear-gradient(135deg, #ff0000, #c00000)',
      fg: '#ffffff',
      icon: '<svg viewBox="0 0 24 24" fill="currentColor" class="w-5 h-5"><path d="M23.5 6.2a3 3 0 00-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 00.5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 002.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 002.1-2.1C24 15.9 24 12 24 12s0-3.9-.5-5.8zM9.6 15.6V8.4L15.8 12l-6.2 3.6z"/></svg>'
    },
    google: {
      name: 'Review',
      bg: 'linear-gradient(135deg, #f59e0b, #ea580c)',
      fg: '#ffffff',
      icon: '<svg viewBox="0 0 24 24" class="w-5 h-5" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>'
    },
    website: {
      name: 'Website',
      bg: 'linear-gradient(135deg, #0b1220, #4f46e5)',
      fg: '#ffffff',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-5 h-5"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/></svg>'
    }
  };

  /**
   * Renders breathtaking, brand-colored social buttons.
   * @param {Array<{type: string, url?: string, label?: string}>} linksArray
   */

window.renderDynamicSocials = function renderDynamicSocials(linksArray) {
    const grid = $('#socials-grid');
    if (!grid) return;
    grid.innerHTML = '';
    
    // SMART GRID LOGIC: Sankhya ke hisab se columns badlo
    grid.className = 'grid gap-2 w-full'; 
    
    if (linksArray.length === 1) {
      grid.classList.add('grid-cols-1');
    } else if (linksArray.length === 2) {
      grid.classList.add('grid-cols-2');
    } else {
      // Jab 3 ya usse zyada honge, toh wo automatically 3 columns mein adjust honge
      // Isse 3 links hone par wo poori width cover karenge
      grid.classList.add('grid-cols-3');
    }

    linksArray.forEach(link => {
      const conf = SOCIAL_LIBRARY[link.type] || SOCIAL_LIBRARY.website;
      const a = document.createElement('a');
      a.href = link.url || '#';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      
      // Button styling
      if (linksArray.length === 1) {
         a.className = 'social-btn group flex flex-row items-center justify-center gap-3 rounded-xl py-3.5 px-4 shadow-elev w-full';
         a.innerHTML = `
          <span class="opacity-95">${conf.icon}</span>
          <span class="text-[14px] font-bold tracking-wide">${link.label || conf.name}</span>
         `;
      } else {
         // Jab 2 ya 3 links honge, boxes thode bade aur balanced dikhenge
         a.className = 'social-btn group flex flex-col items-center justify-center gap-1.5 rounded-xl py-3 px-2 shadow-elev w-full';
         a.innerHTML = `
          <span class="opacity-95">${conf.icon}</span>
          <span class="text-[11px] font-bold tracking-tight">${link.label || conf.name}</span>
         `;
      }
      
      a.style.background = conf.bg;
      a.style.color = conf.fg;
      grid.appendChild(a);
    });
};


  // ============== DYNAMIC TICKET CATEGORY ENGINE ==============
  // Card gradient (bg/bg2) is RANDOM per ticket render — independent of prize category.
  // CATEGORY_THEMES still supplies accent chips only; dataset.category stays tied to prize for semantics.
  // Left art is ALWAYS the gift box (brand lock).
 // Purana 🎁 markup hata kar ye naya <img> markup daalein
// script.js mein line 1023 ke paas isey paste karein
const TICKET_GIFT_BOX_MARKUP =
  '<img src="https://res.cloudinary.com/doyiqcna9/image/upload/v1777962468/White-gift-box-with-red-bow-premium-vector-PNG_2_irnzqc.png" class="ticket-gift-img" alt="Premium Gift Box">';
  /** Premium dark gradient endpoints — each ticket render picks one pair at random */
  // const PREMIUM_TICKET_GRADIENTS = [
  //   { bg: '#6d28d9', bg2: '#1e1b4b' },  /* deep violet → midnight blue */
  //   { bg: '#047857', bg2: '#064e3b' },   /* dark emerald → forest */
  //   { bg: '#be123c', bg2: '#292524' },   /* ruby → charcoal slate */
  //   { bg: '#ca8a04', bg2: '#451a03' },   /* rich gold → dark brown */
  //   { bg: '#4338ca', bg2: '#1e293b' },   /* indigo → deep slate */
  //   { bg: '#6b21a8', bg2: '#312e81' },   /* royal purple → ink indigo */
  // ];

  const PREMIUM_TICKET_GRADIENTS = [

    // 1. Royal Magenta (Deep Pink/Ruby to Charcoal) - Modern aur flashy
    { bg: '#be123c', bg2: '#4c0519' }, 
    
    // 3. Midnight Emerald (Rich Green to Forest) - Paisa aur luxury ka feel
    { bg: '#047857', bg2: '#022c22' }, 
    
    // 4. Exclusive Gold (Amber Gold to Dark Chocolate) - VIP/Premium feel
    { bg: '#b45309', bg2: '#291c0a' }, 
    
    // 5. Ocean Depth (Bright Cyan/Blue to Deep Navy) - Saaf aur cool
    { bg: '#0369a1', bg2: '#082f49' }, 
    
    // 6. Ultra Violet (Pure Purple to Ink Black) - Mystical aur deep
    { bg: '#69a51a', bg2: '#3883a1' }, 

    { bg: '#100603', bg2: '#c0b8b4' },
    
];

  function pickRandomPremiumGradient() {
    const pool = PREMIUM_TICKET_GRADIENTS;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const CATEGORY_THEMES = {
    'ice-cream': { accent: '#fef3c7' },
    'coffee': { accent: '#fde68a' },
    'discount': { accent: '#a7f3d0' },
    'gift': { accent: '#fce7f3' },
  };

  /**
   * Apply ticket visuals: random premium gradient (each call), category accent, gift art.
   * @param {string} category — e.g. "ice-cream", "coffee", "discount", "gift"
   */
  function applyTicketTheme(category) {
    const theme = CATEGORY_THEMES[category] || CATEGORY_THEMES['discount'];
    const grad = pickRandomPremiumGradient();
    const ticket = $('#ticket-front');
    ticket.dataset.category = category;
    ticket.style.setProperty('--ticket-bg', grad.bg);
    ticket.style.setProperty('--ticket-bg-2', grad.bg2);
    ticket.style.setProperty('--ticket-accent', theme.accent);
    ticket.style.setProperty('--ticket-text-color', '#ffffff');
    const ticketBack = $('#ticket-back');
    if (ticketBack) {
      ticketBack.dataset.category = category;
      ticketBack.style.setProperty('--ticket-bg', grad.bg);
      ticketBack.style.setProperty('--ticket-bg-2', grad.bg2);
      ticketBack.style.setProperty('--ticket-accent', theme.accent);
      ticketBack.style.setProperty('--ticket-text-color', '#ffffff');
    }
    const imgSlot = $('#ticket-image-container');
    if (imgSlot) imgSlot.innerHTML = TICKET_GIFT_BOX_MARKUP;
  }
  window.applyTicketTheme = applyTicketTheme;

  function genCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random()*chars.length)];
    return s.slice(0,4) + '-' + s.slice(4);
  }

  function applyManagerPayloadToStorage(data) {
    if (!currentQrId) return;
    localStorage.setItem('scanzy_sponsors_' + currentQrId, JSON.stringify(data.sponsors || []));
    localStorage.setItem('scanzy_socials_' + currentQrId, JSON.stringify(data.social_links || []));
    localStorage.setItem('scanzy_review_url_' + currentQrId, data.review_url || '');
  }

  function rewardFromPrizeTitle(prizeTitle) {
    const found = SEGMENTS.find((s) => s.reward.title === prizeTitle);
    if (found) return found.reward;
    return {
      title: prizeTitle || 'Reward',
      sub: 'Valid only at this store · One-time use',
      category: guessCategoryFromLabel(prizeTitle),
    };
  }

  function fillTicketFromReward(reward, codeStr) {
    applyTicketTheme(reward.category || 'discount');
    $('#reward-title').textContent = reward.title;
    $('#reward-sub').textContent = reward.sub;
    const issuedNameEl = $('#issued-name');
    const issuedCodeEl = $('#issued-code');
    const voucherIdEl = $('#voucher-id');
    if (issuedNameEl) issuedNameEl.textContent = state.name || '—';
    if (issuedCodeEl) issuedCodeEl.textContent = codeStr;
    if (voucherIdEl) voucherIdEl.textContent = 'SZY · ' + String(codeStr).slice(-4);
  }

function tryResumePendingLocal(shopId) {
  currentQrId = shopId;
  const prizeTitle = localStorage.getItem('scanzy_prize_' + shopId) || '';
  state.name = localStorage.getItem('scanzy_name_' + shopId) || '';
  state.phone = localStorage.getItem('scanzy_phone_' + shopId) || '';
  state.shopReviewUrl = localStorage.getItem('scanzy_review_url_' + shopId) || '';
  try {
    state.socialLinks = JSON.parse(localStorage.getItem('scanzy_socials_' + shopId) || '[]');
  } catch (err) { state.socialLinks = []; }
  let sponsors = [];
  try {
    sponsors = JSON.parse(localStorage.getItem('scanzy_sponsors_' + shopId) || '[]');
  } catch (err2) { sponsors = []; }
  showSponsorBanner(sponsors);

  const reward = rewardFromPrizeTitle(prizeTitle);
  state.reward = reward;
  const code = genCode();
  fillTicketFromReward(reward, code);

  const timerStart = localStorage.getItem('scanzy_timer_start_' + shopId);
  const lockEl = $('#lock-overlay');
  
  if (timerStart) {
    const elapsed = Math.floor((Date.now() - parseInt(timerStart, 10)) / 1000);
    const remaining = 300 - elapsed;
    if (remaining > 0) {
      if (lockEl) lockEl.remove();
      $('#timer-row').classList.remove('hidden');
      $('#timer-row').classList.add('flex', 'fade-in');
      const footerRow = $('#footer-row');
      if (footerRow) footerRow.classList.add('hidden');
      $('#unlocked-info').classList.remove('hidden');
      $('#open-pin-cta').classList.add('hidden');
      showPhase(4);
      renderDynamicSocials(linksFromApiSocialData(state.socialLinks));
      startCountdown(remaining * 1000);
      state.phase = 6;
      return;
    } else {

      // 🚀 TRIGGER 2B: DOPAMINE HIT (Local Refresh - Timer expired)
      localStorage.setItem('scanzy_status_' + shopId, 'used');
      state.reward = { title: localStorage.getItem('scanzy_prize_' + shopId) || 'Premium Reward', sub: 'Redeemed', category: 'discount' };
      state.name = localStorage.getItem('scanzy_name_' + shopId) || '';
      
      applyTicketTheme(state.reward.category || 'discount');
      $('#reward-title').textContent = state.reward.title;
      $('#reward-sub').textContent = "OFFER EXPIRED";
      if ($('#issued-name')) $('#issued-name').textContent = state.name;
      
      showPhase(4);
      renderDynamicSocials(linksFromApiSocialData(state.socialLinks));
      if ($('#open-pin-cta')) $('#open-pin-cta').classList.add('hidden');
      // 🚀 FIX: Lock hatao, Original Text aur Red "EXPIRED" Timer wapas laao!
      const lockEl = $('#lock-overlay');
      if (lockEl) lockEl.remove();
      
      const cSub = document.querySelector('#congrats-text-outer p');
      if (cSub) {
          cSub.innerHTML = 'REWARD SUCCESSFULLY CLAIMED & LOCKED ✓';
          // cSub.style.color = '#2563EB';
          // cSub.style.fontWeight = '800';
          cSub.style.color = '#3B82F6'; // Bright Cyber Blue
          cSub.style.textShadow = '0 0 12px rgba(59, 130, 246, 0.7)'; // Heavy neon background glow
          cSub.style.whiteSpace = 'nowrap';
      }

      const timerRow = $('#timer-row');
      if (timerRow) {
          timerRow.classList.remove('hidden');
          timerRow.classList.add('flex');
          const timerEl = $('#timer');
          if (timerEl) {
              timerEl.textContent = 'EXPIRED';
              timerEl.classList.remove('text-emerald-700','bg-emerald-50','ring-emerald-200');
              timerEl.classList.add('text-rose-600','bg-rose-50','ring-rose-200');
          }
      }

      if ($('#unlocked-info')) {
          $('#unlocked-info').classList.remove('hidden');
          $('#unlocked-info').classList.add('fade-in');
      }

      setTimeout(() => {
          const flipperCard = $('#flipper'); 
          if (flipperCard) {
              flipperCard.classList.add('broken-card-effect');
              haptic([50, 100, 250, 50, 300]); 
              playGlassBreakSound();
            
              // if (document.querySelector('#congrats-text-outer p')) {
              //     document.querySelector('#congrats-text-outer p').innerHTML = 'OFFER VERIFIED & REDEEMED ✓';
              // }
            
              if (document.querySelector('#congrats-text-outer p')) {
                    let targetText = document.querySelector('#congrats-text-outer p');
                    
                    targetText.innerHTML = 'OFFER VERIFIED & REDEEMED ✓';
                    targetText.style.color = '#16A34A'; // 🟢 Asali Success Green
                    // targetText.style.fontWeight = '900';
                    targetText.style.textShadow = '0 0 15px rgba(22, 163, 74, 0.6)'; // 🔥 Dopamine Glow Effect!
                }
            
              if (!document.querySelector('.red-exclamation-badge')) {
                  const badge = document.createElement('div');
                  badge.className = 'red-exclamation-badge';
                  badge.innerHTML = '!';
                  // ticketSection.appendChild(badge);
                  flipperCard.parentElement.style.position = 'relative';
                  flipperCard.parentElement.appendChild(badge);
              }
          }
      }, 500);
      return;
    }
  } // <-- YEH BRACKET CHHUT GAYA THA!

  // 🚀 OFFLINE RETAIL FIX: User bina timer start kiye dukan par wapas aaya hai
  localStorage.removeItem('card_locked_' + shopId);
  swipeFlipEnabled = true;
  state.phase = 4;

  showPhase(4);
  renderDynamicSocials(linksFromApiSocialData(state.socialLinks));
  
  const flipper = $('#flipper');
  if (flipper) flipper.classList.remove('flipped');

  const cta = $('#open-pin-cta');
  if (cta) cta.classList.remove('hidden'); 
}

  function handleCheckUrlData(data) {
    if (data.status === 'invalid_url') {
      hideLoader();
      showFatal('Link not valid', 'Security validation failed. Please scan a valid QR.');
      return;
    }
    // 👈 YEH 3 LINES ADD KAR (Backend se aayi hui Asli ID set karne ke liye)
    if (data.qr_id) {
        currentQrId = String(data.qr_id);
      // 🔥 NAYI LINES: Code aur Asli ID ka connection memory mein save karo
        const urlCode = new URLSearchParams(window.location.search).get('code');
        if (urlCode) {
            localStorage.setItem('scanzy_map_' + urlCode, currentQrId);
        }
    }

    // ==========================================
    // 🟢 SCANZY DEMO MODE LOGIC START
    // ==========================================
    if (isScanzyDemoMode()) {
      clearDemoLocalStorage(currentQrId);
      swipeFlipEnabled = true;

      const demoSponsors = [SCANZY_DEMO_SPONSOR];
      const socialLinks = normalizeSocialLinksFromPayload(data);

      data.status = 'valid';
      data.sponsors = demoSponsors;
      data.social_links = socialLinks;

      applyManagerPayloadToStorage(data);
      state.shopReviewUrl = data.review_url || '';
      state.socialLinks = socialLinks;
      state.ratingFinalized = false;
      state.rating = 0;
      if (data.offers && data.offers.length) applyLiveOffersToSegments(data.offers);

      showSponsorBanner(demoSponsors);
      hideLoader();
      drawWheel(0);
      showPhase(1);
      resizeWheel();
      return;
    }
    // ==========================================
    // 🟢 SCANZY DEMO MODE LOGIC END
    // ==========================================

    applyManagerPayloadToStorage(data);
    state.shopReviewUrl = data.review_url || '';
    state.socialLinks = Array.isArray(data.social_links) ? data.social_links : [];
    if (data.offers && data.offers.length) applyLiveOffersToSegments(data.offers);

    // if (data.status === 'used') {
    //   hideLoader();
    //   showFatal('Already claimed', 'This coupon has already been redeemed at the counter.', '✅');
    //   return;
    // }

    // 🚀 TRIGGER 2A: DOPAMINE HIT (Fresh Scan - Server says 'used')
    if (data.status === 'used' || data.status === 'Claimed') {
      localStorage.setItem('scanzy_claimed_' + currentQrId, 'true');
      hideLoader();
      
      state.reward = { title: data.prize || 'Premium Reward', sub: 'Redeemed', category: 'discount' };
      state.name = data.name || '';
      
      applyTicketTheme(state.reward.category || 'discount');
      $('#reward-title').textContent = state.reward.title;
      $('#reward-sub').textContent = "OFFER CLAIMED";
      if ($('#issued-name')) $('#issued-name').textContent = state.name;
      
      showPhase(4);
      renderDynamicSocials(linksFromApiSocialData(state.socialLinks));
      if ($('#open-pin-cta')) $('#open-pin-cta').classList.add('hidden');
      const lockEl = $('#lock-overlay');
      if (lockEl) lockEl.remove();
      
      const cSub = document.querySelector('#congrats-text-outer p');
      if (cSub) {
          cSub.innerHTML = 'REWARD SUCCESSFULLY CLAIMED & LOCKED ✓';
          // cSub.style.color = '#2563EB';
          // cSub.style.fontWeight = '800';
          cSub.style.color = '#3B82F6'; // Bright Cyber Blue
          cSub.style.textShadow = '0 0 12px rgba(59, 130, 246, 0.7)'; // Heavy neon background glow
          cSub.style.whiteSpace = 'nowrap';
      }

      const timerRow = $('#timer-row');
      if (timerRow) {
          timerRow.classList.remove('hidden');
          timerRow.classList.add('flex');
          const timerEl = $('#timer');
          if (timerEl) {
              timerEl.textContent = 'EXPIRED';
              timerEl.classList.remove('text-emerald-700','bg-emerald-50','ring-emerald-200');
              timerEl.classList.add('text-rose-600','bg-rose-50','ring-rose-200');
          }
      }

      if ($('#unlocked-info')) {
          $('#unlocked-info').classList.remove('hidden');
          $('#unlocked-info').classList.add('fade-in');
      }

      // The Addictive Delay: Wait 500ms then SHATTER!
      setTimeout(() => {
          const flipperCard = $('#flipper'); 
          if (flipperCard) {
              flipperCard.classList.add('broken-card-effect');
              haptic([50, 100, 250, 50, 300]); 
              playGlassBreakSound();
            
              // if (document.querySelector('#congrats-text-outer p')) {
              //   document.querySelector('#congrats-text-outer p').innerHTML = 'OFFER VERIFIED & REDEEMED ✓';
              // }

              if (document.querySelector('#congrats-text-outer p')) {
                    let targetText = document.querySelector('#congrats-text-outer p');
                    
                    targetText.innerHTML = 'OFFER VERIFIED & REDEEMED ✓';
                    targetText.style.color = '#16A34A'; // 🟢 Asali Success Green
                    // targetText.style.fontWeight = '900';
                    targetText.style.textShadow = '0 0 15px rgba(22, 163, 74, 0.6)'; // 🔥 Dopamine Glow Effect!
                }
            
              if (!document.querySelector('.red-exclamation-badge')) {
                  const badge = document.createElement('div');
                  badge.className = 'red-exclamation-badge';
                  badge.innerHTML = '!';
                  // ticketSection.appendChild(badge);
                  flipperCard.parentElement.style.position = 'relative';
                  flipperCard.parentElement.appendChild(badge);
              }
          }
      }, 500); 
      return;
  }

  
// ye hai otheer mobile ke liye scalable or real user experience dena ==== failed

//   // 🚀 TRIGGER 2A: DOPAMINE HIT (Other Mobile / Failsafe State Fix)
//   if (data.status === 'used' || data.status === 'Claimed') {
//     hideLoader();

//     // 🚨 CAPS MATCHING FIX: Server se aane wale Capital fields ko handle karo
//     const prizeName = data.prize || data.Prize || localStorage.getItem('scanzy_prize_' + currentQrId) || 'VIP Reward';
//     const userName = data.name || data.Name || localStorage.getItem('scanzy_name_' + currentQrId) || '';

//     localStorage.setItem('scanzy_status_' + currentQrId, 'used');
//     localStorage.setItem('scanzy_claimed_' + currentQrId, 'true');
//     localStorage.setItem('scanzy_prize_' + currentQrId, prizeName);
//     localStorage.setItem('scanzy_name_' + currentQrId, userName);
    
//     state.reward = { title: prizeName, sub: 'Redeemed', category: 'discount' };
//     state.name = userName;
    
//     // Live Ads checking (Capital & Small both safe)
//     const liveSponsors = data.sponsors || data.Sponsors || [];
//     if (liveSponsors.length > 0) {
//         showSponsorBanner(liveSponsors);
//         localStorage.setItem('scanzy_sponsors_' + currentQrId, JSON.stringify(liveSponsors));
//     } else {
//         try {
//             const localSpons = JSON.parse(localStorage.getItem('scanzy_sponsors_' + currentQrId) || '[]');
//             if(localSpons.length) showSponsorBanner(localSpons);
//         } catch(e){}
//     }

//     // Live Socials checking (Capital & Small both safe)
//     const liveSocials = data.social_links || data.Social_Links || [];
//     if (liveSocials.length > 0) {
//         state.socialLinks = liveSocials;
//         localStorage.setItem('scanzy_socials_' + currentQrId, JSON.stringify(liveSocials));
//     } else {
//         try {
//             state.socialLinks = JSON.parse(localStorage.getItem('scanzy_socials_' + currentQrId) || '[]');
//         } catch(e){}
//     }

//     // UI Rendering
//     applyTicketTheme(state.reward.category || 'discount');
//     $('#reward-title').textContent = state.reward.title;
//     $('#reward-sub').textContent = "OFFER CLAIMED";
//     if ($('#issued-name')) $('#issued-name').textContent = state.name;
    
//     showPhase(4);
//     renderDynamicSocials(linksFromApiSocialData(state.socialLinks));
    
//     if ($('#open-pin-cta')) $('#open-pin-cta').classList.add('hidden');
//     const lockEl = $('#lock-overlay');
//     if (lockEl) lockEl.remove();
    
//     const cSub = document.querySelector('#congrats-text-outer p');
//     if (cSub) {
//         cSub.innerHTML = 'REWARD SUCCESSFULLY CLAIMED & LOCKED ✓';
//         cSub.style.color = '#1e293b';
//         cSub.style.fontWeight = '800';
//         cSub.style.whiteSpace = 'nowrap';
//     }

//     const timerRow = $('#timer-row');
//     if (timerRow) {
//         timerRow.classList.remove('hidden');
//         timerRow.classList.add('flex');
//         const timerEl = $('#timer');
//         if (timerEl) {
//             timerEl.textContent = 'EXPIRED';
//             timerEl.classList.remove('text-emerald-700','bg-emerald-50','ring-emerald-200');
//             timerEl.classList.add('text-rose-600','bg-rose-50','ring-rose-200');
//         }
//     }

//     if ($('#unlocked-info')) {
//         $('#unlocked-info').classList.remove('hidden');
//         $('#unlocked-info').classList.add('fade-in');
//     }

//     // Shatter Effect
//     setTimeout(() => {
//         const flipperCard = $('#flipper'); 
//         if (flipperCard) {
//             flipperCard.classList.add('broken-card-effect');
//             haptic([50, 100, 250, 50, 300]); 
//             playGlassBreakSound();
//             if (!document.querySelector('.red-exclamation-badge')) {
//                 const badge = document.createElement('div');
//                 badge.className = 'red-exclamation-badge';
//                 badge.innerHTML = '!';
//                 flipperCard.parentElement.style.position = 'relative';
//                 flipperCard.parentElement.appendChild(badge);
//             }
//         }
//     }, 500); 
//     return;
// }


    if (data.status === 'pending') {
      localStorage.setItem('scanzy_status_' + currentQrId, 'pending');
      const p = data.prize || localStorage.getItem('scanzy_prize_' + currentQrId) || '';
      localStorage.setItem('scanzy_prize_' + currentQrId, p);
      localStorage.setItem('scanzy_name_' + currentQrId, data.name || localStorage.getItem('scanzy_name_' + currentQrId) || '');
      localStorage.setItem('scanzy_saved_at_' + currentQrId, String(Date.now()));
      hideLoader();
      showSponsorBanner(data.sponsors || []);
      tryResumePendingLocal(currentQrId);
      drawWheel(0);
      resizeWheel();
      return;
    }

    showSponsorBanner(data.sponsors || []);
    hideLoader();
    // 🚀 FRESH SCAN FIX: Naya form aate hi purana lock tod do
    localStorage.removeItem('card_locked_' + currentQrId);
    swipeFlipEnabled = true;
    drawWheel(0);
    showPhase(1);
    resizeWheel();
  }

  // Phase 1: Form (Fixed & Formatted)
  $('#entry-form').addEventListener('submit', (e) => {
    e.preventDefault();
    // Hard-hide Phase 1 arrow instantly on CTA (even if user never scrolled).
    hardHidePhase1ScrollHint();
    const name = $('#f-name').value.trim();
    const phone = $('#f-phone').value.trim();
    if (!name || phone.length < 10) {
      haptic([10, 40, 10]);
      $('#f-name').classList.toggle('border-rose-400', !name);
      $('#f-phone').classList.toggle('border-rose-400', phone.length < 10);
      return;
    }
    ensureAudio();
    playClickSound();
    state.name = name;
    state.phone = phone;
    
    // Fade out form
    const p1 = $('#phase-1');
    p1.classList.add('fade-out');
    setTimeout(() => {
      p1.classList.remove('fade-out');
      showPhase(2);
      haptic(20);
      // Auto spin shortly after wheel snaps into focus
      setTimeout(() => {
        spin((winSeg) => {
          haptic([30, 50, 30]);
          // Auto popup rating
          setTimeout(() => showPhase(3), 600);
        });
      }, 700);
    }, 420);
  });

  // Phase 1: phone digits only
  $('#f-phone').addEventListener('input', (e) => {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
  });

  // Phase 3: Stars
  let chosenRating = 0;
  const ratingLabels = ['Tap to rate','Could be better','It was okay','Pretty good!','Great experience','Loved it!'];
  $$('#stars .star').forEach(btn => {
    btn.addEventListener('mouseenter', () => {
      const v = +btn.dataset.v;
      $$('#stars .star').forEach((s, i) => s.classList.toggle('active', i < v));
      $('#rating-label').textContent = ratingLabels[v];
    });
    btn.addEventListener('mouseleave', () => {
      $$('#stars .star').forEach((s, i) => s.classList.toggle('active', i < chosenRating));
      $('#rating-label').textContent = ratingLabels[chosenRating];
    });
    btn.addEventListener('click', () => {
      chosenRating = +btn.dataset.v;
      state.rating = chosenRating;
      $$('#stars .star').forEach((s, i) => s.classList.toggle('active', i < chosenRating));
      $('#rating-label').textContent = ratingLabels[chosenRating];
      $('#submit-rating').disabled = false;
      haptic(15);
    });
  });

  $('#submit-rating').addEventListener('click', () => {
    if (!state.rating) return;
    haptic([20, 30, 60]);
    
    // Apply category-specific theme + art to the ticket
    applyTicketTheme(state.reward.category || 'discount');
    
    // Populate ticket
    $('#reward-title').textContent = state.reward.title;
    $('#reward-sub').textContent = state.reward.sub;
    const issuedNameEl = $('#issued-name');
    if (issuedNameEl) issuedNameEl.textContent = state.name || '—';
    const code = genCode();
    const issuedCodeEl = $('#issued-code');
    const voucherIdEl = $('#voucher-id');
    if (issuedCodeEl) issuedCodeEl.textContent = code;
    if (voucherIdEl) voucherIdEl.textContent = 'SZY · ' + code.slice(-4);

    // 1. Database mein rating turant save karne bhej do (Background mein)
    if (currentQrId) {
      fetch('/api/manager', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_rating',
          qrId: currentQrId,
          rating: state.rating,
        }),
      }).catch(() => {});
    }

    // 2. Ek function banaya jo sirf tab chalega jab tum wapas aaoge
    const finishAndCelebrate = () => {
      // Transition to Phase 4 (Yahan Pop-up band hoga aur Card aayega)
      showPhase(4);
      
      // Bada wala Congratulations Text Phase 4 mein ON karo
      const cTextOuter = document.getElementById('congrats-text-outer');
      if(cTextOuter) {
         cTextOuter.classList.remove('hidden');
         cTextOuter.classList.add('fade-in');
      }
      
      // Confetti aur haptic celebration
      setTimeout(() => {
        confettiBurst();
        playSuccessChord();
        haptic([40, 60, 40, 60, 100]);
      }, 220);

      renderDynamicSocials(linksFromApiSocialData(state.socialLinks));
    };

    // 3. Asli Magic: Check karo naya tab kholna hai ya nahi
    if (state.shopReviewUrl && state.rating >= 1) {
      window.open(state.shopReviewUrl, '_blank', 'noopener,noreferrer');
      
      // 🚀 MAGIC: Jab user wapas ScanZy app wale tab par aayega, tabhi yeh function chalega!
      const onReturn = () => {
        finishAndCelebrate();
        window.removeEventListener('focus', onReturn);
      };
      
      // Browser ko bolo ki wapas aane ka wait kare
      window.addEventListener('focus', onReturn);
    } else {
      // Agar review URL nahi hai, toh turant card dikha do
      finishAndCelebrate();
    }
  });
  

  // Phase 4 -> 5: Open PIN (flip)
  $('#open-pin-cta').addEventListener('click', () => {
    if (isCardLocked()) return;
    ensureAudio();
    haptic(20);
    $('#flipper').classList.add('flipped');
    $('#open-pin-cta').classList.add('hidden');
    state.phase = 5;
    // setTimeout(() => $('#pin-input').focus(), 600);
  });

  // Phase 5: Back to offer
  $('#back-to-offer').addEventListener('click', () => {
    if (isCardLocked()) return;
    haptic(15);
    $('#flipper').classList.remove('flipped');
    $('#open-pin-cta').classList.remove('hidden');
    state.phase = 4;
  });

  // Swipe to flip (horizontal): left → PIN face, right → offer face (same as CTAs; works with taps)
  const flipStageEl = tilt ? tilt.querySelector('.flip-stage') : null;
  const flipperEl = $('#flipper');
  if (flipStageEl && flipperEl) {
    let swipeStartX = 0;
    let swipeStartY = 0;
    let swipeArmed = false;
    const SWIPE_MIN_PX = 56;
    flipStageEl.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      if (!t) return;
      swipeStartX = t.clientX;
      swipeStartY = t.clientY;
      swipeArmed = true;
    }, { passive: true });
    flipStageEl.addEventListener('touchend', (e) => {
      // if (isCardLocked()) return;
      if (!swipeArmed) return;
      swipeArmed = false;
      if (!swipeFlipEnabled || isCardLocked()) return;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - swipeStartX;
      const dy = t.clientY - swipeStartY;
      if (Math.abs(dy) > Math.abs(dx) * 1.15) return;
      if (Math.abs(dx) < SWIPE_MIN_PX) return;
      const flipped = flipperEl.classList.contains('flipped');
      if (!flipped && dx < 0) {
        ensureAudio();
        haptic(20);
        flipperEl.classList.add('flipped');
        const cta = $('#open-pin-cta');
        if (cta) cta.classList.add('hidden');
        state.phase = 5;
        // setTimeout(() => {
        //   const pi = $('#pin-input');
        //   if (pi) pi.focus();
        // }, 450);
      } else if (flipped && dx > 0) {
        haptic(15);
        flipperEl.classList.remove('flipped');
        const cta = $('#open-pin-cta');
        if (cta) cta.classList.remove('hidden');
        state.phase = 4;
      }
    }, { passive: true });
  }

  // Phase 5 -> 6: Verify PIN (Lag-Free Sequence)
  function completeUnlockFlow() {
    const openCta = $('#open-pin-cta');
    if (openCta) openCta.classList.add('hidden');
    $('#flipper').classList.remove('flipped');
    
    // 950ms delay: Pehle card ghusega, phir naye animations aayenge
    setTimeout(() => {
      const lock = $('#lock-overlay');
      if (lock) lock.remove();
      $('#timer-row').classList.remove('hidden');
      $('#timer-row').classList.add('flex', 'fade-in');
      const footerRow = $('#footer-row');
      if (footerRow) footerRow.classList.add('hidden');
      $('#unlocked-info').classList.remove('hidden');
      $('#unlocked-info').classList.add('fade-in');

      // --- INSTANT TEXT TRANSITION ON ANIMATION COMPLETE ---
      const cTitle = document.querySelector('#congrats-text-outer h2');
      const cSub = document.querySelector('#congrats-text-outer p');
      if (cTitle) cTitle.textContent = "Congratulations!";
      if (cSub) {
        cSub.innerHTML = 'REWARD SUCCESSFULLY CLAIMED & LOCKED ✓';
        // cSub.style.color = '#2563EB'; // Premium Luxurious Mint
        // cSub.style.fontWeight = '800';
        cSub.style.color = '#3B82F6'; // Bright Cyber Blue
        cSub.style.textShadow = '0 0 12px rgba(59, 130, 246, 0.7)'; // Heavy neon background glow
        cSub.style.whiteSpace = 'nowrap';
      }
      // -----------------------------------------------------

      // startCountdown(5 * 60 * 1000);
      startCountdown(3000);
      confettiVIP();
      playVIPChord();
      haptic([60, 40, 60, 40, 80, 60, 120]);
      state.phase = 6;
    }, 950); 
  }

  $('#verify-pin').addEventListener('click', () => {
    const verifyBtn = $('#verify-pin');
    const pinInput = $('#pin-input');
    let inlineLoader = $('.inline-verify-loader');

    // LOADING ANIMATION LOGIC
    const setVerifying = (isLoading) => {
      if (verifyBtn) {
          verifyBtn.disabled = isLoading;
          verifyBtn.innerHTML = isLoading 
            ? '<svg class="animate-spin -ml-1 mr-2 h-4 w-4 text-[#1c1917]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> Verifying...' 
            : '<svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12l5 5 9-11" stroke-linecap="round" stroke-linejoin="round"/></svg> Verify & Unlock';
      }
      if (!pinInput) return;
      if (isLoading) {
        if (!inlineLoader) {
          inlineLoader = document.createElement('div');
          inlineLoader.className = 'inline-verify-loader';
          inlineLoader.textContent = 'Checking secure PIN...';
          pinInput.insertAdjacentElement('afterend', inlineLoader);
        }
      } else if (inlineLoader) {
        inlineLoader.remove();
        inlineLoader = null;
      }
    };

    const v = pinInput.value.trim();
    
    // KEYBOARD BAND KARO
    if(pinInput) pinInput.blur();

    if (!v || v.length < 2) {
      $('#pin-error').textContent = 'PIN required to unlock your reward.';
      $('#pin-error').classList.remove('hidden');
      pinInput.classList.add('border-rose-400');
      haptic([10, 40, 10]);
      return;
    }

    setVerifying(true); // LOADING CHALU

    if (!currentQrId) {
      $('#pin-error').classList.add('hidden');
      pinInput.classList.remove('border-rose-400');
      state.pin = v;
      setVerifying(false);
      completeUnlockFlow();
      return;
    }

    // DIRECT FETCH (NO TIMEOUT OBSTACLE)
    fetch(buildVerifyPinQuery(currentQrId, v))
      .then((res) => res.json())
      .then((result) => {
        if (result.success === true) {
          lockCardNow(); // LOCK SECURE STAY
          swipeFlipEnabled = false;
          $('#pin-error').classList.add('hidden');
          pinInput.classList.remove('border-rose-400');
          state.pin = v;
          localStorage.setItem('scanzy_timer_start_' + currentQrId, String(Date.now()));
          // saveDataToMongoDB('claim', currentQrId, state.name, state.phone, state.reward ? state.reward.title : '', state.ratingFinalized ? state.rating : undefined);
          let realRating = state.rating || parseInt(localStorage.getItem('scanzy_rating_' + currentQrId) || '0', 10);
          saveDataToMongoDB('claim', currentQrId, state.name, state.phone, state.reward ? state.reward.title : '', realRating);
          setVerifying(false);
          completeUnlockFlow();
        } else {
          setVerifying(false);
          $('#pin-error').textContent = 'Incorrect PIN. Please check the standee.';
          $('#pin-error').classList.remove('hidden');
          pinInput.classList.add('border-rose-400');
          haptic([100, 50, 100]);
        }
      })
      .catch(() => {
        setVerifying(false);
        $('#pin-error').textContent = 'Network error. Try again.';
        $('#pin-error').classList.remove('hidden');
      });
  });


  // Resize-aware wheel size for retina sharpness
  function resizeWheel() {
    const target = 320;
    wheelEl.style.width = target + 'px';
    wheelEl.style.height = target + 'px';
  }

  // ============== URL gate + manager bootstrap (live.js brain) ==============
  // (function validateUrlAndBootstrap() {
  //   const shopId = urlParams.get('id');
  //   const pin = urlParams.get('pin');

  //   if (urlParams.get('rohan_godmode') === 'active') {
  //     localStorage.clear();
  //     alert('CTO Mode: storage cleared.');
  //     window.history.replaceState({}, document.title, window.location.pathname + '?id=' + shopId + '&pin=' + pin);
  //   }

  //   if (!shopId || !pin || String(shopId).trim() === '') {
  //     hideLoader();
  //     showFatal('Invalid link', 'Please scan a valid QR code at the billing counter.');
  //     return;
  //   }

  //   currentQrId = shopId;
  //   securityPin = pin;
  
(function validateUrlAndBootstrap() {
    let shopId = urlParams.get('id');
    const pin = urlParams.get('pin');
    const code = urlParams.get('code'); // 👈 YEH NAYI LINE ADD KAR
  
  // 🔥 NAYI LINE: Refresh par check karo ki is code ki Asli ID hume pata hai ya nahi
    let savedRealId = code ? localStorage.getItem('scanzy_map_' + code) : null;

    if (urlParams.get('rohan_godmode') === 'active') {
        localStorage.clear();
        alert('CTO Mode: storage cleared.');
        window.history.replaceState({}, document.title, window.location.pathname + '?id=' + shopId + '&pin=' + pin);
    }

    // 👈 YAHAN CONDITION CHANGE KARO (Agar 'code' hai toh error mat do)
    if (!code && (!shopId || !pin || String(shopId).trim() === '')) {
        hideLoader();
        showFatal('Invalid link', 'Please scan a valid QR code at the billing counter.');
        return;
    }

    currentQrId = savedRealId || shopId || code; // 👈 YAHAN BHI UPDATE KARO
    securityPin = pin || '';      // 👈 AUR YAHAN BHI
    shopId = currentQrId;
  

    // ==========================================
    // 🟢 SCANZY DEMO MODE LOGIC START
    // ==========================================
    if (isScanzyDemoMode()) {
      clearDemoLocalStorage(shopId);
      swipeFlipEnabled = true;
      fetch(buildCheckUrlQuery(shopId, pin))
        .then((response) => response.json())
        .then((data) => {
          handleCheckUrlData(data);
        })
        .catch(() => {
          hideLoader();
          showFatal('Network error', 'Please check your connection and try again.');
        });
      return;
    }
    // ==========================================
    // 🟢 SCANZY DEMO MODE LOGIC END
    // ==========================================

    purgeStaleScanzyCache(shopId);
    let localStatus = localStorage.getItem('scanzy_status_' + shopId);

  // ==========================================
    // 🔥 3-STATE PROFESSIONAL TEXT LOGIC (CRASH FIX)
    // ==========================================
    let isLocked = localStorage.getItem('card_locked_' + currentQrId) === 'true';
    let mySafeText = document.querySelector('#congrats-text-outer p');

    if (mySafeText) {
        if (localStatus === 'used') {
            mySafeText.innerHTML = 'OFFER VERIFIED & REDEEMED ✓'; 
            mySafeText.style.color = '#16A34A';
        } 
        else if (isLocked) {
            mySafeText.innerHTML = 'REWARD SUCCESSFULLY CLAIMED & LOCKED ✓';
            mySafeText.style.color = '#2563EB';
        } 
        else {
            mySafeText.innerHTML = 'You unlocked a premium reward';
            mySafeText.style.color = '#D97706';
        }
    }
    

    // 🚀 TRIGGER 3: HARD REFRESH DOPAMINE HIT (Live & Demo Both)
    if (localStatus === 'used') {
      setTimeout(() => {
        hideLoader();
        
        let sponsors = [];
        try { sponsors = JSON.parse(localStorage.getItem('scanzy_sponsors_' + shopId) || '[]'); } catch (e) {}
        showSponsorBanner(sponsors);

        state.reward = { title: localStorage.getItem('scanzy_prize_' + shopId) || 'Premium Reward', sub: 'Redeemed', category: 'discount' };
        state.name = localStorage.getItem('scanzy_name_' + shopId) || '';
        applyTicketTheme(state.reward.category || 'discount');
        $('#reward-title').textContent = state.reward.title;
        $('#reward-sub').textContent = "OFFER CLAIMED";
        if ($('#issued-name')) $('#issued-name').textContent = state.name;
        
        try { state.socialLinks = JSON.parse(localStorage.getItem('scanzy_socials_' + shopId) || '[]'); } catch (e) {}
        
        showPhase(4);
        renderDynamicSocials(linksFromApiSocialData(state.socialLinks));
        // 🚀 FIX 1: Refresh par Lock hatao aur Original Text wapas laao!
        const lock = $('#lock-overlay');
        if (lock) lock.remove();
        
        const cSub = document.querySelector('#congrats-text-outer p');
        if (cSub) {
            cSub.innerHTML = 'REWARD SUCCESSFULLY CLAIMED & LOCKED ✓';
            // cSub.style.color = '#2563EB';
            // cSub.style.fontWeight = '800';
            cSub.style.color = '#3B82F6'; // Bright Cyber Blue
            cSub.style.textShadow = '0 0 12px rgba(59, 130, 246, 0.7)'; // Heavy neon background glow
            cSub.style.whiteSpace = 'nowrap';
        }
        
        // 🚀 FIX: Timer Row aur Red "EXPIRED" label wapas laao!
        const timerRow = $('#timer-row');
        if (timerRow) {
            timerRow.classList.remove('hidden');
            timerRow.classList.add('flex');
            const timerEl = $('#timer');
            if (timerEl) {
                timerEl.textContent = 'EXPIRED';
                timerEl.classList.remove('text-emerald-700','bg-emerald-50','ring-emerald-200');
                timerEl.classList.add('text-rose-600','bg-rose-50','ring-rose-200');
            }
        }

        if ($('#unlocked-info')) {
            $('#unlocked-info').classList.remove('hidden');
            $('#unlocked-info').classList.add('fade-in');
        }
        if ($('#open-pin-cta')) $('#open-pin-cta').classList.add('hidden');

        // The Magic Shatter After 500ms
        setTimeout(() => {
            const flipperCard = $('#flipper'); 
            const ticketSection = $('#ticket-section'); 
            if (flipperCard) {
                flipperCard.classList.add('broken-card-effect');
                haptic([50, 100, 250, 50, 300]); 
                playGlassBreakSound();
              
                if (document.querySelector('#congrats-text-outer p')) {
                    document.querySelector('#congrats-text-outer p').innerHTML = 'OFFER VERIFIED & REDEEMED ✓';
                }
              
                if (ticketSection && !document.querySelector('.red-exclamation-badge')) {
                    const badge = document.createElement('div');
                    badge.className = 'red-exclamation-badge';
                    badge.innerHTML = '!';
                    // ticketSection.appendChild(badge);
                    flipperCard.parentElement.style.position = 'relative';
                    flipperCard.parentElement.appendChild(badge);
                }
            }
        }, 500);

      }, 80);
      return;
    }
  
    if (localStatus === 'pending') {
      setTimeout(() => {
        hideLoader();
        tryResumePendingLocal(shopId);
        drawWheel(0);
        resizeWheel();
      }, 80);
      return;
    }

    fetch(buildCheckUrlQuery(shopId, pin))
      .then((response) => response.json())
      .then((data) => {
        handleCheckUrlData(data);
      })
      .catch(() => {
        hideLoader();
        showFatal('Network error', 'Please check your connection and try again.');
      });
  })();
})();
