// ================================================================
//  SECTION 1: SETTINGS
// ================================================================

//  Google Sheets backend URL — apna URL yahan paste karo
const GOOGLE_SHEET_URL = 'https://script.google.com/macros/s/AKfycbzyce-XYld2NeuOZOxUYI5ET_uRLP3aoB54E4Mh0rqr4PGzWONrEuBVeJd27grimGTNvA/exec';

let WHEEL_SEGMENTS = [
  { label: "LOADING OFFER 1...", color: "#4f46e5", weight: 40 },
  { label: "LOADING OFFER 2...", color: "#0891b2", weight: 30 },
  { label: "LOADING OFFER 3...", color: "#7c3aed", weight: 15 },
  { label: "LOADING OFFER 4...", color: "#ef4444", weight: 10 },
  { label: "LOADING OFFER 5...", color: "#10b981", weight: 4 },
  { label: "LOADING JACKPOT...", color: "#f59e0b", weight: 1 }
];

// let WHEEL_SEGMENTS = [
//   // 1. THE RETURN HOOK (2% Chance - Customer ko wapas bulane ka trap)
//   { label: "₹500 NEXT VISIT VOUCHER", color: "#f59e0b", weight: 2 },

//   // 2. THE STOCK CLEARANCE (8% Chance - VIP feel ke sath)
//   { label: "VIP: BUY 1 GET 1 FREE",   color: "#ef4444", weight: 8 },

//   // 3. THE PHYSICAL JOY (15% Chance - Dead stock clear karne ka best tarika)
//   { label: "FREE MYSTERY GIFT 🎁",  color: "#7c3aed", weight: 15 },

//   // 4. THE HARD CASH (25% Chance - Direct paisa dikhao, percentage nahi)
//   { label: "FLAT ₹100 CASHBACK*",     color: "#0891b2", weight: 25 },

//   // 5. THE UPSELL WIN (50% Chance - The 999 Magic Rule!)
//   { label: "FLAT ₹100 OFF (On ₹999)*",color: "#4f46e5", weight: 50 }
// ];

// ✏️ Spin animation kitne milliseconds mein complete ho (4500 = 4.5 seconds)
const SPIN_DURATION_MS = 7500;

// ✏️ Timer kitne seconds ka ho (300 = 5 minutes)
const TIMER_SECONDS = 300;

// ✏️ Wheel minimum kitne chakkar lage (5 = at least 5 full rotations)
const MIN_FULL_SPINS = 7;


// ================================================================
//  SECTION 2: STATE VARIABLES (Data store karne ke liye)
//  Ye variables poori app mein use hote hain
// ================================================================

let currentQrId = "";            // URL se aaya QR/shop ID
let userName = "";               // User ka naam (form se)
let wonPrize = "";               // Spin mein jeeta prize
let currentRating = 0;          // User ne kitne stars diye (0-5)
let timerInterval = null;       // Timer interval reference
let shopReviewUrl = "";         // Shop ka Google review URL
let dynamicLinksFromSheet = []; // Social links (sheet se aate hain)


// ================================================================
//  SECTION 3: DOM REFERENCES (HTML elements pakad rahe hain)
//  getElementById = HTML mein us id wala element dhundo
// ================================================================

// Screens
const appContainer      = document.getElementById("app");
const screenInvalid     = document.getElementById("screen-invalid");
const screenForm        = document.getElementById("screen-form");
const screenWheel       = document.getElementById("screen-wheel");
const screenResult      = document.getElementById("screen-result");
const screenTimer       = document.getElementById("screen-timer");

// Form elements
const inputName         = document.getElementById("input-name");
const inputWhatsapp     = document.getElementById("input-whatsapp");
const btnSpinNow        = document.getElementById("btn-spin-now");

// Wheel elements
const wheelGreeting     = document.getElementById("wheel-greeting");
const btnTapSpin        = document.getElementById("btn-tap-spin");
const wheelCanvas       = document.getElementById("wheel-canvas");

// Result elements
const resultPrizeText   = document.getElementById("result-prize-text");
const resultNameLine    = document.getElementById("result-name-line");
const btnClaim          = document.getElementById("btn-claim");

// Timer elements
const timerDisplay      = document.getElementById("timer-display");
const timerPrizeText    = document.getElementById("timer-prize-reminder");
const timerExpiredDiv   = document.getElementById("timer-expired");
const timerCardFrame    = document.getElementById("timer-frame");

// Badge
const shopBadgeText     = document.getElementById("shop-id-display");

// T&C modal
const tcOpenLink        = document.getElementById("tc-reopen-link");
const tcOverlay         = document.getElementById("tc-modal-overlay");
const tcCloseBtn        = document.getElementById("tc-modal-close");


// ================================================================
//  SECTION 4: T&C MODAL (Terms popup open/close)
// ================================================================

// "View Terms" link dabane pe modal open hoga
if (tcOpenLink) {
  tcOpenLink.addEventListener("click", function(e) {
    e.preventDefault();              // Link ke default action ko rok do
    tcOverlay.classList.remove("hidden"); // Modal dikhao
  });
}

// "✕ Close" button dabane pe modal band hoga
if (tcCloseBtn) {
  tcCloseBtn.addEventListener("click", function() {
    tcOverlay.classList.add("hidden"); // Modal chhupao
  });
}

// Modal ke bahar (dark area) click karne pe band hoga
if (tcOverlay) {
  tcOverlay.addEventListener("click", function(e) {
    if (e.target === tcOverlay) {    // Sirf bahar click ho (sheet pe nahi)
      tcOverlay.classList.add("hidden");
    }
  });
}


// ================================================================
//  SECTION 5: AUDIO (Sound effects)
//  Web Audio API use kar raha hai — koi external file nahi chahiye
// ================================================================

let audioContext = null;

// Audio context lazy create karta hai (browser ke rules ke wajah se)
function getAudioContext() {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioContext;
}

// Tick sound (wheel spin ke waqt)
// freq = pitch, vol = volume
function playTickSound(freq = 650, vol = 0.12) {
  try {
    const ctx = getAudioContext();
    const oscillator = ctx.createOscillator();
    const gainNode   = ctx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);

    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(freq, ctx.currentTime);
    gainNode.gain.setValueAtTime(vol, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.044);

    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + 0.048);
  } catch(e) {
    // Sound nahi chala to koi problem nahi
  }
}

// Win sound (prize jeetnye ke baad)
function playWinSound() {
  try {
    const ctx = getAudioContext();
    // Musical notes ka sequence
    const notes = [523, 659, 784, 988, 1047, 1318];

    notes.forEach(function(frequency, index) {
      const oscillator = ctx.createOscillator();
      const gainNode   = ctx.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);

      const startTime = ctx.currentTime + index * 0.1; // Har note thoda baad mein
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, startTime);
      gainNode.gain.setValueAtTime(0.18, startTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + 0.45);

      oscillator.start(startTime);
      oscillator.stop(startTime + 0.48);
    });
  } catch(e) {}
}

// Click sound (button press pe)
function playClickSound() {
  try {
    const ctx = getAudioContext();
    const oscillator = ctx.createOscillator();
    const gainNode   = ctx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(880, ctx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.08);
    gainNode.gain.setValueAtTime(0.08, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);

    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + 0.12);
  } catch(e) {}
}

// ================================================================
//  SECTION 6: URL VALIDATION (Security check)
//  URL mein ?id=123&pin=xyz hona chahiye
//  Pin formula: (id * 847) + 3921 = expected pin
//  Galat URL pe "Link Not Valid" dikhata hai
// ================================================================

(function validateUrlOnLoad() {

    const urlParams   = new URLSearchParams(window.location.search);
    const shopId      = urlParams.get("id");    
    const securityPin = urlParams.get("pin");   

    // 👇👇 1. CTO SECRET ADMIN KEY 👇👇
    if (urlParams.get("reset") === "true") {
        localStorage.removeItem("scanzy_status_" + shopId);
        localStorage.removeItem("scanzy_prize_" + shopId);
        localStorage.removeItem("scanzy_name_" + shopId);
        localStorage.removeItem("scanzy_pin_" + shopId);
        localStorage.removeItem("scanzy_timer_start_" + shopId);
        localStorage.removeItem("scanzy_saved_at_" + shopId);
        localStorage.removeItem("scanzy_sponsors_" + shopId);
        localStorage.removeItem("scanzy_socials_" + shopId);
        localStorage.removeItem("scanzy_review_url_" + shopId);
        console.log("🧹 Admin Reset: Phone memory ek second mein saaf!");
    }

    if (!shopId || !securityPin || shopId.trim() === "") {
        const loader = document.getElementById('loader-wrapper');
        if (loader) loader.style.display = 'none'; 
        document.body.innerHTML = buildInvalidPageHTML("Please scan a valid QR code at the billing counter.");
        return; 
    }

    const expectedPin = (Number(shopId) * 847) + 3921;
    if (Number(securityPin) !== expectedPin) {
        const loader = document.getElementById('loader-wrapper');
        if (loader) loader.style.display = 'none'; 
        console.warn("Security check failed - wrong pin.");
        document.body.innerHTML = buildInvalidPageHTML("Security validation failed.");
        return;
    }

    currentQrId = shopId;

    // 👇👇 4. SMART MEMORY (15-MIN AUTO-DELETE) 👇👇
    let localStatus = localStorage.getItem("scanzy_status_" + shopId);
    const savedAt = localStorage.getItem("scanzy_saved_at_" + shopId);

    if (savedAt) {
        const minutesPassed = (Date.now() - parseInt(savedAt)) / 60000; 
        if (minutesPassed > 15) { 
            localStorage.removeItem("scanzy_status_" + shopId);
            localStorage.removeItem("scanzy_prize_" + shopId);
            localStorage.removeItem("scanzy_name_" + shopId);
            localStorage.removeItem("scanzy_pin_" + shopId);
            localStorage.removeItem("scanzy_timer_start_" + shopId);
            localStorage.removeItem("scanzy_saved_at_" + shopId);
            localStorage.removeItem("scanzy_sponsors_" + shopId);
            localStorage.removeItem("scanzy_socials_" + shopId);
            localStatus = null; 
        }
    }

    // 👇👇 5. 0-SECOND LOAD: ALREADY CLAIMED (CRASH PROOF) 👇👇
    if (localStatus === "used") {
        setTimeout(function() {
            try {
                const loader = document.getElementById('loader-wrapper');
                if (loader) loader.style.display = 'none';
                if(typeof buildAlreadyClaimedHTML === 'function') {
                    document.body.innerHTML = buildAlreadyClaimedHTML();
                }
            } catch(e) { console.error("Already Claimed Crash Prevented"); }
        }, 100);
        return; 
    }

    // 👇👇 6. LIGHTNING FAST: PENDING OR TIMER RESUME (10 LAKH USERS SAFE) 👇👇
    if (localStatus === "pending") {
        setTimeout(function() {
            try {
                const loader = document.getElementById('loader-wrapper');
                if (loader) loader.style.display = 'none';

                // 🛑 GLOBAL VARIABLES KO THEEK KIYA (NO "LET") 🛑
                userName = localStorage.getItem("scanzy_name_" + shopId) || "User";
                wonPrize = localStorage.getItem("scanzy_prize_" + shopId) || "Mystery Gift";
                currentShopPin = localStorage.getItem("scanzy_pin_" + shopId);
                shopReviewUrl = localStorage.getItem("scanzy_review_url_" + shopId) || "";

                // 🎯 CRASH-PROOF BANNER & SOCIAL BLOCK 🎯
                try {
                    const savedSponsors = JSON.parse(localStorage.getItem("scanzy_sponsors_" + shopId) || "[]");
                    if (typeof showSponsorBanner === 'function' && savedSponsors.length > 0) {
                        showSponsorBanner(savedSponsors);
                    }
                    const savedSocials = JSON.parse(localStorage.getItem("scanzy_socials_" + shopId) || "[]");
                    dynamicLinksFromSheet = savedSocials; 
                } catch(e) { console.log("Memory Banner bypassed"); }

                // 🛡️ APP CONTAINER CRASH FIX (Yahan net slow hua toh bhi crash nahi hoga)
                const appCont = document.getElementById('app-container');
                if(appCont) {
                    appCont.classList.remove("hidden");
                } else if (typeof appContainer !== 'undefined') {
                    appContainer.classList.remove("hidden");
                }
                
                const timerStartTime = localStorage.getItem("scanzy_timer_start_" + shopId);
                
                if (timerStartTime) {
                    const timePassedSeconds = Math.floor((Date.now() - parseInt(timerStartTime)) / 1000);
                    const remainingSeconds = 300 - timePassedSeconds; 
                    
                    if (remainingSeconds > 0) {
                        if(typeof screenInvalid !== 'undefined') screenInvalid.classList.add("hidden");
                        if(typeof screenForm !== 'undefined') screenForm.classList.add("hidden");
                        if(typeof screenResult !== 'undefined') screenResult.classList.add("hidden");
                        if(typeof screenTimer !== 'undefined') screenTimer.classList.remove("hidden");
                        
                        // // ✅ PRIZE KA NAAM WAPAS LAAO (BULLETPROOF)
                        // let tpt = document.getElementById('timer-prize-text') || document.getElementById('timerPrizeText');
                        // if (tpt) {
                        //     tpt.textContent = "🎁 " + wonPrize;
                        // } else {
                        //     let timerBox = document.getElementById('screen-timer');
                        //     if (timerBox) {
                        //         let h3Tag = timerBox.querySelector('h3') || timerBox.querySelector('.prize-text');
                        //         if (h3Tag) h3Tag.textContent = "🎁 " + wonPrize;
                        //     }
                        // }
                        // if (typeof timerPrizeText !== 'undefined') timerPrizeText.textContent = "🎁 " + wonPrize;

                        // ✅ STAGE 1: TERA SUCCESSFUL INSTANT CODE (Sahi HTML ID ke sath)
                        let tpt = document.getElementById('timer-prize-reminder'); 

                        // Instant Update
                        if (tpt) tpt.textContent = "🎁 " + wonPrize;

                        // ✅ STAGE 2: THE SILENT BACKUP (Sirf 2G/Slow network ke liye)
                        if (!tpt) {
                            let retryAttempts = 0;
                            let backupTracker = setInterval(function() {
                                retryAttempts++;
                                let bTpt = document.getElementById('timer-prize-reminder');
                                
                                if (bTpt) {
                                    bTpt.textContent = "🎁 " + wonPrize;
                                    clearInterval(backupTracker); // Dabba milte hi backup band!
                                }
                                
                                // Failsafe: 2.5 second baad chup chap band ho jayega
                                if (retryAttempts > 50) clearInterval(backupTracker);
                            }, 50);
                        }

                        // ✅ SOCIAL LINKS WAPAS LAAO
                        if (typeof renderSocialButtons === 'function') renderSocialButtons();

                        if (typeof startCountdownTimer === 'function') startCountdownTimer(remainingSeconds);

                    } else {
                        localStorage.setItem("scanzy_status_" + shopId, "used");
                        if(typeof buildAlreadyClaimedHTML === 'function') document.body.innerHTML = buildAlreadyClaimedHTML();
                    }
                } else {
                    if(typeof screenInvalid !== 'undefined') screenInvalid.classList.add("hidden");
                    if(typeof screenForm !== 'undefined') screenForm.classList.add("hidden");
                    if(typeof screenTimer !== 'undefined') screenTimer.classList.add("hidden");
                    if(typeof screenResult !== 'undefined') screenResult.classList.remove("hidden");
                    
                    const rpt = document.getElementById('result-prize-text');
                    if (rpt) rpt.textContent = wonPrize;
                    const rnl = document.getElementById('result-name-line');
                    if (rnl) rnl.textContent  = "Welcome back, " + getFirstName(userName) + "!";
                    
                    // ✅ NORMAL PAGE PAR SOCIAL LINKS WAPAS LAAO
                    if (typeof renderSocialButtons === 'function') renderSocialButtons();
                    if(typeof setupStarRatingUI === 'function') setupStarRatingUI();
                    if(typeof createFloatingParticles === 'function') createFloatingParticles();
                }
            } catch(error) {
                console.error("Instant Load Safety Bypass (Network very slow):", error);
            }
        }, 100); 
        return; 
    }
    // 👆👆 ========================================================== 👆👆

    // ================================================================
    // GOOGLE SHEET FETCH (NEW USER SLOW LOAD)
    // ================================================================
    fetch(GOOGLE_SHEET_URL + "?id=" + shopId)
      .then(function(response) { return response.json(); })
      .then(function(data) {

          currentShopPin = data.shop_pin;
          localStorage.setItem("scanzy_pin_" + shopId, data.shop_pin);
          localStorage.setItem("scanzy_sponsors_" + shopId, JSON.stringify(data.sponsors || []));
          localStorage.setItem("scanzy_socials_" + shopId, JSON.stringify(data.social_links || []));
          localStorage.setItem("scanzy_review_url_" + shopId, data.review_url || "");
          
          if (data.status === "used") {
              if(typeof buildAlreadyClaimedHTML === 'function') document.body.innerHTML = buildAlreadyClaimedHTML();

          } else if (data.status === "pending") {
              if (data.offers && data.offers.length > 0 && typeof updateWheelWithLiveOffers === 'function') updateWheelWithLiveOffers(data.offers);
              
              userName = data.name || "User";
              wonPrize = data.prize || "Mystery Gift";
              shopReviewUrl = data.review_url || "";
              dynamicLinksFromSheet = data.social_links || [];

              localStorage.setItem("scanzy_status_" + shopId, "pending");
              localStorage.setItem("scanzy_prize_" + shopId, wonPrize);
              localStorage.setItem("scanzy_name_" + shopId, userName);
              localStorage.setItem("scanzy_saved_at_" + shopId, Date.now());

              if(typeof showSponsorBanner === 'function') showSponsorBanner(data.sponsors);
              if (typeof renderSocialButtons === 'function') renderSocialButtons();

              const appCont = document.getElementById('app-container');
              if(appCont) appCont.classList.remove("hidden");
              else if(typeof appContainer !== 'undefined') appContainer.classList.remove("hidden");

              if(typeof screenInvalid !== 'undefined') screenInvalid.classList.add("hidden");
              if(typeof screenForm !== 'undefined') screenForm.classList.add("hidden");
              if(typeof screenResult !== 'undefined') screenResult.classList.remove("hidden");
              
              const rpt = document.getElementById('result-prize-text');
              if(rpt) rpt.textContent = wonPrize;
              const rnl = document.getElementById('result-name-line');
              if(rnl) rnl.textContent = "Welcome back, " + getFirstName(userName) + "!";

              if(typeof setupStarRatingUI === 'function') setupStarRatingUI();
              if(typeof createFloatingParticles === 'function') createFloatingParticles();

          } else {
              if (data.offers && data.offers.length > 0 && typeof updateWheelWithLiveOffers === 'function') updateWheelWithLiveOffers(data.offers);
              shopReviewUrl = data.review_url || "";
              dynamicLinksFromSheet = data.social_links || [];

              if(typeof showSponsorBanner === 'function') showSponsorBanner(data.sponsors);
              if (typeof renderSocialButtons === 'function') renderSocialButtons();

              const appCont = document.getElementById('app-container');
              if(appCont) appCont.classList.remove("hidden");
              else if(typeof appContainer !== 'undefined') appContainer.classList.remove("hidden");

              if(typeof createFloatingParticles === 'function') createFloatingParticles();
          }

          const loader = document.getElementById('loader-wrapper');
          if (loader) {
              loader.classList.add("fade-out");
              setTimeout(() => { loader.style.display = 'none'; }, 800); 
          }
      })
      .catch(function(error) {
          console.error("Fetch Error:", error);
          const loader = document.getElementById('loader-wrapper');
          if (loader) loader.style.display = 'none';
          if(typeof buildInvalidPageHTML === 'function') document.body.innerHTML = buildInvalidPageHTML("Network Error. Please try again.");
      });
})();


// Helper: "Rahul Sharma" se "Rahul" nikalna
function getFirstName(fullName) {
  return fullName.split(" ")[0];
}

// Invalid link page ka HTML
function buildInvalidPageHTML(message) {
  return `
    <div style="
      display:flex; flex-direction:column; align-items:center; justify-content:center;
      height:100vh; background:#f0f2f8; font-family:'Plus Jakarta Sans',sans-serif;
      text-align:center; padding:24px;
    ">
      <div style="font-size:60px; margin-bottom:18px;">🔒</div>
      <h2 style="font-size:1.7rem; font-weight:800; color:#ef4444; margin-bottom:10px;">Link Not Valid</h2>
      <p style="color:#6b7280; max-width:300px; line-height:1.7; margin-bottom:20px;">
        Please scan the official SmartSpin sticker at the store counter to access your reward.
      </p>
      <div style="padding:12px 20px; background:#fff; border:1.5px dashed #d1d5db; border-radius:14px; font-size:14px; color:#4f46e5; font-weight:700;">
        📍 Find the sticker near the billing counter
      </div>
    </div>
  `;
}

// Already claimed page ka HTML
function buildAlreadyClaimedHTML() {
  return `
    <div style="
      display:flex; flex-direction:column; align-items:center; justify-content:center;
      height:100vh; background:#f0f2f8; font-family:'Plus Jakarta Sans',sans-serif;
      text-align:center; padding:24px;
    ">
      <div style="font-size:60px; margin-bottom:14px;">✅</div>
      <h2 style="font-weight:800; font-size:1.6rem; color:#111827; margin-bottom:8px;">Already Claimed!</h2>
      <p style="color:#6b7280; max-width:80%;">This coupon has already been redeemed at the counter.</p>
    </div>
  `;
}


// ================================================================
//  SECTION 7: PARTICLES (Floating tiny colored dots)
//  JS se dots create karta hai aur CSS unhe upar float karta hai
// ================================================================

function createFloatingParticles() {
  const container = document.getElementById("particles");
  if (!container) return;

  const colors = ["#4f46e5", "#6366f1", "#10b981", "#f59e0b", "#ef4444", "#0891b2"];

  colors.forEach(function(color) {
    for (let i = 0; i < 4; i++) {
      const dot = document.createElement("div");
      dot.className = "particle";

      const size = Math.random() * 5 + 2; // 2px se 7px random size

      dot.style.cssText = `
        width: ${size}px;
        height: ${size}px;
        left: ${Math.random() * 100}%;
        bottom: -16px;
        background: ${color};
        border-radius: 50%;
        animation-duration: ${12 + Math.random() * 12}s;
        animation-delay: -${Math.random() * 14}s;
        position: absolute;
      `;

      container.appendChild(dot);
    }
  });
}


// ================================================================
//  SECTION 8: FORM SUBMIT (Spin button dabane pe)
// ================================================================

btnSpinNow.addEventListener("click", function() {

  const name    = inputName.value.trim();
  const phone   = inputWhatsapp.value.trim();
  const phonePattern = /^[6-9]\d{9}$/; // Indian mobile number pattern

  // Validation
  if (name.length < 2) {
    alert("Please enter a valid name.");
    return;
  }

  if (!phonePattern.test(phone)) {
    alert("Please enter a valid 10-digit mobile number.");
    return;
  }

  // Sound + vibration
  playClickSound();
  if (navigator.vibrate) navigator.vibrate([20]);

  // Naam save karo, wheel screen pe jao
  userName = name;
  switchToScreen(screenForm, screenWheel);
  wheelGreeting.textContent = "Hey " + getFirstName(userName) + ", tap to spin! 🤞";
  drawWheelAtAngle(0); // Wheel draw karo
});


// ================================================================
// 🚀 NAYA JADOO: Backend ke offers ko wheel par paint karne wala function
// ================================================================

function updateWheelWithLiveOffers(liveOffers) {
    // 6 Slices ke liye Premium Colors
    const fixedColors = ["#FF3366", "#33CCFF", "#FF9900", "#9933CC", "#33CC66", "#111118"];

    // Purane WHEEL_SEGMENTS ko API wale data se replace karo
    WHEEL_SEGMENTS = liveOffers.map((offer, index) => {
        return {
            label: offer.text,     // API ka 'text' yahan 'label' ban jayega
            weight: offer.weight,
            color: fixedColors[index] // Naya premium color
        };
    });

    // Wheel ke angles ko wapas calculate karo (Ab yeh 6 hisson mein katega)
    SEGMENT_COUNT = WHEEL_SEGMENTS.length;
    SEGMENT_ARC   = (2 * Math.PI) / SEGMENT_COUNT;

    // Wheel ko screen par fresh draw karo (Angle 0 se shuru)
    if (typeof drawWheelAtAngle === "function") {
        drawWheelAtAngle(0);
    }
}


// function updateWheelWithLiveOffers(liveOffers) {
//     // 6 Slices ke liye Premium Colors (Aakhiri wala Jackpot Black & Gold hai)
//     const premiumColors = [
//         { bg: "#FF3366" }, // Offer 1 (40% chance)
//         { bg: "#33CCFF" }, // Offer 2 (30% chance)
//         { bg: "#FF9900" }, // Offer 3 (15% chance)
//         { bg: "#9933CC" }, // Offer 4 (10% chance)
//         { bg: "#33CC66" }, // Offer 5 (4% chance)
//         { bg: "#111118" }  // Offer 6 (1% Jackpot)
//     ];

//     // Purane WHEEL_SEGMENTS ko API wale data se replace karo
//     WHEEL_SEGMENTS = liveOffers.map((offer, index) => {
//         return {
//             label: offer.text,   // API ka 'text' yahan 'label' ban jayega
//             weight: offer.weight,
//             color: premiumColors[index].bg // API ke liye naya premium color
//         };
//     });

//     // Wheel ke angles ko wapas calculate karo (Ab yeh 6 hisson mein katega)
//     SEGMENT_COUNT = WHEEL_SEGMENTS.length;
//     SEGMENT_ARC   = (2 * Math.PI) / SEGMENT_COUNT;

//     // Wheel ko screen par fresh draw karo (Angle 0 se shuru)
//     drawWheelAtAngle(0); 
// }



// ================================================================
//  SECTION 9: WHEEL DRAWING (Canvas pe wheel banana)
//  Canvas = HTML ka drawing area
// ================================================================

const canvasCtx = wheelCanvas.getContext("2d"); // Drawing context
// const SEGMENT_COUNT = WHEEL_SEGMENTS.length;    // Kitne segments hain
// const SEGMENT_ARC   = (2 * Math.PI) / SEGMENT_COUNT; // Har segment ka angle (radians)
let SEGMENT_COUNT = WHEEL_SEGMENTS.length;
let SEGMENT_ARC   = (2 * Math.PI) / SEGMENT_COUNT;
const CENTER_X      = wheelCanvas.width / 2;   // Center X coordinate
const CENTER_Y      = wheelCanvas.height / 2;  // Center Y coordinate
const WHEEL_RADIUS  = CENTER_X - 5;            // Wheel radius (5px margin)

// Hex color (#4f46e5) ko RGB mein convert karna
function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : null;
}

// Color ko lighter banana (amount = 0 to 1)
function lightenColor(hex, amount) {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  return `rgb(
    ${Math.min(255, rgb.r + 255 * amount | 0)},
    ${Math.min(255, rgb.g + 255 * amount | 0)},
    ${Math.min(255, rgb.b + 255 * amount | 0)}
  )`;
}

// Wheel draw karo given rotation angle pe
function drawWheelAtAngle(rotation) {
  canvasCtx.clearRect(0, 0, wheelCanvas.width, wheelCanvas.height);

  // Outer gray ring
  canvasCtx.beginPath();
  canvasCtx.arc(CENTER_X, CENTER_Y, WHEEL_RADIUS + 4, 0, 2 * Math.PI);
  canvasCtx.fillStyle = "#e2e8f0";
  canvasCtx.fill();

  // Har segment draw karo
  WHEEL_SEGMENTS.forEach(function(segment, index) {
    const startAngle = rotation + index * SEGMENT_ARC;
    const endAngle   = startAngle + SEGMENT_ARC;
    const midAngle   = startAngle + SEGMENT_ARC / 2;

    // Gradient (center se edge ki taraf lighter)
    const gradient = canvasCtx.createRadialGradient(CENTER_X, CENTER_Y, WHEEL_RADIUS * 0.06, CENTER_X, CENTER_Y, WHEEL_RADIUS);
    gradient.addColorStop(0,   lightenColor(segment.color, 0.62));
    gradient.addColorStop(0.5, lightenColor(segment.color, 0.2));
    gradient.addColorStop(1,   segment.color);

    // Segment fill
    canvasCtx.beginPath();
    canvasCtx.moveTo(CENTER_X, CENTER_Y);
    canvasCtx.arc(CENTER_X, CENTER_Y, WHEEL_RADIUS, startAngle, endAngle);
    canvasCtx.closePath();
    canvasCtx.fillStyle = gradient;
    canvasCtx.fill();

    // Segment border (white line)
    canvasCtx.save();
    canvasCtx.beginPath();
    canvasCtx.moveTo(CENTER_X, CENTER_Y);
    canvasCtx.lineTo(CENTER_X + WHEEL_RADIUS * Math.cos(startAngle), CENTER_Y + WHEEL_RADIUS * Math.sin(startAngle));
    canvasCtx.strokeStyle = "rgba(255,255,255,0.9)";
    canvasCtx.lineWidth = 2.5;
    canvasCtx.stroke();
    canvasCtx.restore();

    // Segment text (prize label)
    canvasCtx.save();
    canvasCtx.translate(CENTER_X, CENTER_Y);
    canvasCtx.rotate(midAngle);
    canvasCtx.textAlign = "right";
    canvasCtx.font = "bold 12px 'Plus Jakarta Sans', sans-serif";
    canvasCtx.fillStyle = "rgba(255,255,255,0.92)";
    canvasCtx.shadowColor = "rgba(0,0,0,0.3)";
    canvasCtx.shadowBlur = 3;
    canvasCtx.fillText(segment.label, WHEEL_RADIUS - 10, 5);
    canvasCtx.restore();
  });

  // Outer border
  canvasCtx.beginPath();
  canvasCtx.arc(CENTER_X, CENTER_Y, WHEEL_RADIUS, 0, 2 * Math.PI);
  canvasCtx.strokeStyle = "rgba(255,255,255,0.9)";
  canvasCtx.lineWidth = 3;
  canvasCtx.stroke();

  // Center hub (white circle with gradient)
  const hubGradient = canvasCtx.createRadialGradient(CENTER_X - 5, CENTER_Y - 5, 2, CENTER_X, CENTER_Y, 22);
  hubGradient.addColorStop(0, "#ffffff");
  hubGradient.addColorStop(1, "#e0e7ff");

  canvasCtx.beginPath();
  canvasCtx.arc(CENTER_X, CENTER_Y, 22, 0, 2 * Math.PI);
  canvasCtx.fillStyle = hubGradient;
  canvasCtx.fill();
  canvasCtx.strokeStyle = "#4f46e5";
  canvasCtx.lineWidth = 2.5;
  canvasCtx.stroke();

  // Center emoji
  canvasCtx.font = "14px serif";
  canvasCtx.textAlign = "center";
  canvasCtx.shadowBlur = 0;
  canvasCtx.fillStyle = "#4f46e5";
  canvasCtx.fillText("🎰", CENTER_X, CENTER_Y + 5);
}


// ================================================================
//  SECTION 10: SPIN LOGIC (Wheel spin karna)
// ================================================================

let isCurrentlySpinning = false;
let hasSpun = false; // NAYA LOCK: Ek baar spin hua toh dobara nahi hoga
let lastTickedSegment   = -1;

// "TAP TO SPIN" button ya canvas click pe spin shuru
btnTapSpin.addEventListener("click", startSpinning);
wheelCanvas.addEventListener("click", startSpinning);

function startSpinning() {
  // NAYA LOGIC: Agar ghum raha hai, YA pehle ghum chuka hai, toh click ignore karo!
  if (isCurrentlySpinning || hasSpun) return; 

  isCurrentlySpinning = true;
  hasSpun = true; // Permanent lock lag gaya
  btnTapSpin.disabled = true;
  wheelCanvas.classList.add("spinning");

  if (navigator.vibrate) navigator.vibrate([40]);

  // Weight ke hisab se prize pool banao
  // e.g. weight:3 wale segment 3 baar pool mein hoga
  const prizePool = [];
  WHEEL_SEGMENTS.forEach(function(segment, index) {
    for (let w = 0; w < segment.weight; w++) {
      prizePool.push(index);
    }
  });

  // Random se jeeta hua segment choose karo
  const winningIndex = prizePool[Math.floor(Math.random() * prizePool.length)];

  // // Total rotation calculate karo taaki winning segment top pe aaye
  // const totalRotation = (MIN_FULL_SPINS + Math.random() * 3) * 2 * Math.PI
  //                     + (-Math.PI / 2 - (winningIndex * SEGMENT_ARC + SEGMENT_ARC / 2));
  

  // 1. Exact pure chakkar calculate karo (No decimals)
        const extraSpins = Math.floor(Math.random() * 4); // 0, 1, 2, ya 3 pure extra spins
        const baseRotation = (MIN_FULL_SPINS + extraSpins) * 2 * Math.PI;

        // 2. Thoda sa natural random feel (taaki border par touch na ho)
        const safeOffset = (Math.random() * 0.5 - 0.25) * SEGMENT_ARC; 

        // 3. Final total rotation (Base spins + exact target slice + natural offset)
        const totalRotation = baseRotation - (Math.PI / 2) - (winningIndex * SEGMENT_ARC + (SEGMENT_ARC / 2)) + safeOffset;
  

  const animationStartTime = performance.now();

  // Animation frame by frame
  function animateFrame(currentTime) {
    const progress = Math.min((currentTime - animationStartTime) / SPIN_DURATION_MS, 1);

    // Ease-out: shuru mein fast, end mein slow
    const easedProgress = 1 - Math.pow(1 - progress, 3);

    drawWheelAtAngle(totalRotation * easedProgress);

    // Tick sound — har naye segment pe
    const currentAngle   = ((totalRotation * easedProgress % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const currentSegment = Math.floor(currentAngle / SEGMENT_ARC) % SEGMENT_COUNT;

    if (currentSegment !== lastTickedSegment) {
      lastTickedSegment = currentSegment;
      const speed = 1 - progress;
      playTickSound(380 + speed * 780, 0.05 + speed * 0.16);
      if (navigator.vibrate && speed > 0.3) navigator.vibrate([4]);
    }

    if (progress < 1) {
      requestAnimationFrame(animateFrame); // Agla frame
    } else {
      onSpinComplete(winningIndex); // Spin khatam
    }
  }

  requestAnimationFrame(animateFrame);
}

// Spin complete hone pe
function onSpinComplete(winningSegmentIndex) {
  isCurrentlySpinning = false;
  lastTickedSegment   = -1;
  wheelCanvas.classList.remove("spinning");

  wonPrize = WHEEL_SEGMENTS[winningSegmentIndex].label;

  // Win sound + vibration
  setTimeout(function() {
    playWinSound();
    if (navigator.vibrate) navigator.vibrate([50, 70, 50, 70, 110]);
  }, 150);

  // Data sheet mein save karo
  saveDataToGoogleSheet("spin", currentQrId, userName, inputWhatsapp.value.trim(), wonPrize, 0);

  // 👇👇 CTO HACK 1: PHONE MEMORY (LOCAL STORAGE) MEIN SAVE KARO 👇👇
  localStorage.setItem("scanzy_status_" + currentQrId, "pending");
  localStorage.setItem("scanzy_prize_" + currentQrId, wonPrize);
  localStorage.setItem("scanzy_name_" + currentQrId, userName);
  localStorage.setItem("scanzy_saved_at_" + currentQrId, Date.now());
  // 👆👆 ========================================================= 👆👆

  // Thodi der baad result screen pe jao
  setTimeout(function() {
    resultPrizeText.textContent = wonPrize;
    resultNameLine.textContent  = "🎊 Congratulations, " + getFirstName(userName) + "!";
    setupStarRatingUI();
    switchToScreen(screenWheel, screenResult);
    launchConfettiAnimation();
  }, 420);
}

// ================================================================
//  SECTION 11: CONFETTI ANIMATION (Prize jeetne pe colorful confetti)
// ================================================================

function launchConfettiAnimation() {
  const COLORS = ["#4f46e5", "#6366f1", "#10b981", "#f59e0b", "#ef4444", "#0891b2", "#fff"];

  // Canvas create karo full screen pe
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:fixed; top:0; left:0; width:100%; height:100%; pointer-events:none; z-index:99999;";
  document.body.appendChild(canvas);

  const ctx   = canvas.getContext("2d");
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;

  // 110 confetti pieces banao
  const pieces = Array.from({ length: 110 }, function() {
    return {
      x:     Math.random() * canvas.width,
      y:     -20 - Math.random() * 200,
      size:  Math.random() * 7 + 3,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      shape: ["circle", "rect", "line"][Math.random() * 3 | 0],
      speedX: (Math.random() - .5) * 5,
      speedY: Math.random() * 3 + 1.5,
      rotation:  Math.random() * 360,
      rotationSpeed: (Math.random() - .5) * 8,
      opacity: 1,
    };
  });

  let frameCount = 0;

  function drawConfettiFrame() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    pieces.forEach(function(piece) {
      piece.x += piece.speedX;
      piece.y += piece.speedY;
      piece.rotation += piece.rotationSpeed;

      // 75 frames ke baad fade out shuru
      if (frameCount > 75) piece.opacity -= 0.023;

      ctx.save();
      ctx.globalAlpha = Math.max(0, piece.opacity);
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.rotation * Math.PI / 180);
      ctx.fillStyle   = piece.color;
      ctx.strokeStyle = piece.color;

      if (piece.shape === "circle") {
        ctx.beginPath();
        ctx.arc(0, 0, piece.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (piece.shape === "rect") {
        ctx.fillRect(-piece.size, -piece.size * .5, piece.size * 2, piece.size);
      } else {
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -piece.size);
        ctx.lineTo(0, piece.size);
        ctx.stroke();
      }

      ctx.restore();
    });

    frameCount++;

    if (frameCount < 128) {
      requestAnimationFrame(drawConfettiFrame);
    } else {
      canvas.remove(); // Animation khatam — canvas hata do
    }
  }

  requestAnimationFrame(drawConfettiFrame);
}


// ================================================================
//  SECTION 12: STAR RATING (Result screen pe 5 star rating)
//  Claim button tab enable hota hai jab user rating deta hai
// ================================================================

function setupStarRatingUI() {
  // Agar already bana hua hai to dobara mat banao
  if (document.getElementById("star-rating-container")) return;

  const container = document.createElement("div");
  container.id = "star-rating-container";
  container.style.cssText = "text-align:center; margin:20px 0;";

  // Label
  const label = document.createElement("p");
  label.textContent = "Rate your experience to unlock Claim:";
  label.style.cssText = "color:#6b7280; font-size:13px; margin-bottom:10px; font-weight:600; font-family:'Plus Jakarta Sans',sans-serif;";

  // Stars container
  const starsContainer = document.createElement("div");
  starsContainer.style.cssText = "font-size:36px; cursor:pointer;";

  // 5 stars banao
  for (let i = 1; i <= 5; i++) {
    const star = document.createElement("span");
    star.innerHTML = "☆";
    star.dataset.val = i;
    star.style.cssText = "color:#f59e0b; margin:0 4px; transition:transform .15s; display:inline-block;";

    // Star click pe rating set karo
    star.addEventListener("click", function() {
      currentRating = i;

      // Filled/unfilled stars update karo
      Array.from(starsContainer.children).forEach(function(s) {
        s.innerHTML = s.dataset.val <= i ? "★" : "☆";
      });

      playClickSound();
      if (navigator.vibrate) navigator.vibrate([20]);

      // Claim button enable karo
      btnClaim.disabled = false;
      btnClaim.style.opacity = "1";
      btnClaim.innerHTML = "<span>🏷️ Claim at Counter</span>";
       // Ye code Blur hatayega aur Lock icon gayab karega
      document.getElementById('result-prize-text').style.filter = 'none';
      document.getElementById('lock-overlay-display').style.display = 'none';
      // 👇👇 NAYA CRASH-PROOF FETCH CODE (Isko Copy-Paste maar) 👇👇
      console.log("Saving Rating " + currentRating + " for ID " + currentQrId);
      
      fetch(GOOGLE_SHEET_URL, {
          method: 'POST',
          headers: { "Content-Type": "text/plain;charset=utf-8" }, // Tere Section 15 ka Super-Header!
          body: JSON.stringify({
              action: "save_rating", 
              qrId: currentQrId,     // 🎯 YEH HAI TERA SAHI VARIABLE!
              rating: currentRating
          })
      }).catch(function(e) { console.log("Rating error:", e); });
      // 👆👆 ==================================================== 👆👆
    });

    // Hover effects
    star.addEventListener("mouseenter", function() { this.style.transform = "scale(1.25)"; });
    star.addEventListener("mouseleave", function() { this.style.transform = "scale(1)"; });

    starsContainer.appendChild(star);
  }

  container.appendChild(label);
  container.appendChild(starsContainer);

  // Rating UI ko claim button se pehle insert karo
  btnClaim.parentNode.insertBefore(container, btnClaim);

  // Claim button initially disabled raho
  btnClaim.disabled = true;
  btnClaim.style.opacity = "0.4";
  btnClaim.innerHTML = "<span>⭐ Give a Rating to Claim</span>";
}


// ================================================================
//  SECTION 13: CLAIM BUTTON (Timer screen pe le jata hai)
// ================================================================

btnClaim.addEventListener("click", function() {

  // Rating check karo
  if (currentRating === 0) {
    alert("Please give a rating first!");
    return;
  }

  // 3+ rating pe Google review page open karo
  if (currentRating >= 1 && shopReviewUrl) {
    const reviewLink = document.createElement("a");
    reviewLink.href = shopReviewUrl;
    reviewLink.target = "_blank";
    document.body.appendChild(reviewLink);
    reviewLink.click();
    document.body.removeChild(reviewLink);
  }

  // 🛑 API CALL HATA DIYA: Taki ghar baithe Claim na ho jaye!

  // Timer screen (Voucher Screen) pe jao
  timerPrizeText.textContent = "🎁 " + wonPrize;
  switchToScreen(screenResult, screenTimer);
  
  // Naya Warning wala Voucher UI lagao
  setupVoucherScreen(); 
  
  // Social media buttons turant dikhao (Ghar pe hi)
  renderSocialButtons();

  playClickSound();
});


// ================================================================
//  SECTION 14: SOCIAL BUTTONS (Timer screen pe community links)
//  Google Sheet se aate hain — dynamicLinksFromSheet array
// ================================================================

// Platform ke hisab se color aur icon decide karta hai
const PLATFORM_CONFIG = [
  { keywords: ["whatsapp"],              bg: "linear-gradient(135deg,#25D366,#128C7E)", shadow: "rgba(37,211,102,.4)",  icon: "whatsapp"  },
  { keywords: ["instagram", "insta"],    bg: "linear-gradient(135deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)", shadow: "rgba(220,39,67,.4)",   icon: "instagram" },
  { keywords: ["telegram", "tele"],      bg: "linear-gradient(135deg,#2AABEE,#229ED9)", shadow: "rgba(42,171,238,.4)",  icon: "telegram"  },
  { keywords: ["facebook", "fb"],        bg: "linear-gradient(135deg,#1877F2,#0d5fbd)", shadow: "rgba(24,119,242,.4)",  icon: "facebook"  },
  { keywords: ["youtube"],              bg: "linear-gradient(135deg,#FF0000,#cc0000)", shadow: "rgba(255,0,0,.4)",     icon: "youtube"   },
  { keywords: ["twitter", "x "],        bg: "linear-gradient(135deg,#1DA1F2,#0d8fd9)", shadow: "rgba(29,161,242,.4)",  icon: "twitter"   },
  { keywords: ["discord"],              bg: "linear-gradient(135deg,#5865F2,#4752c4)", shadow: "rgba(88,101,242,.4)",  icon: "discord"   },
  { keywords: ["linkedin"],             bg: "linear-gradient(135deg,#0A66C2,#004182)", shadow: "rgba(10,102,194,.4)",  icon: "linkedin"  },
  { keywords: ["snapchat", "snap"],     bg: "linear-gradient(135deg,#FFFC00,#f0e900)", shadow: "rgba(255,215,0,.4)",   icon: "snapchat"  },
];

function getPlatformConfig(name) {
  const nameLower = name.toLowerCase();
  for (const platform of PLATFORM_CONFIG) {
    if (platform.keywords.some(function(keyword) { return nameLower.includes(keyword); })) {
      return platform;
    }
  }
  // Default (koi match nahi)
  return { bg: "linear-gradient(135deg,#4f46e5,#3730a3)", shadow: "rgba(79,70,229,.4)", icon: "link" };
}

// SVG icons for each platform
const PLATFORM_ICONS = {
  whatsapp:  `<svg viewBox="0 0 24 24" fill="#fff"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347zM12 0C5.373 0 0 5.373 0 12c0 2.025.507 3.933 1.395 5.605L0 24l6.584-1.369A11.945 11.945 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.818 9.818 0 01-5.028-1.382l-.36-.214-3.733.977.998-3.646-.235-.374A9.818 9.818 0 012.182 12C2.182 6.575 6.575 2.182 12 2.182S21.818 6.575 21.818 12 17.425 21.818 12 21.818z"/></svg>`,
  instagram: `<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>`,
  telegram:  `<svg viewBox="0 0 24 24" fill="#fff"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>`,
  facebook:  `<svg viewBox="0 0 24 24" fill="#fff"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>`,
  youtube:   `<svg viewBox="0 0 24 24" fill="#fff"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>`,
  twitter:   `<svg viewBox="0 0 24 24" fill="#fff"><path d="M23.953 4.57a10 10 0 01-2.825.775 4.958 4.958 0 002.163-2.723c-.951.555-2.005.959-3.127 1.184a4.92 4.92 0 00-8.384 4.482C7.69 8.095 4.067 6.13 1.64 3.162a4.822 4.822 0 00-.666 2.475c0 1.71.87 3.213 2.188 4.096a4.904 4.904 0 01-2.228-.616v.06a4.923 4.923 0 003.946 4.827 4.996 4.996 0 01-2.212.085 4.936 4.936 0 004.604 3.417 9.867 9.867 0 01-6.102 2.105c-.39 0-.779-.023-1.17-.067a13.995 13.995 0 007.557 2.209c9.053 0 13.998-7.496 13.998-13.985 0-.21 0-.42-.015-.63A9.935 9.935 0 0024 4.59z"/></svg>`,
  discord:   `<svg viewBox="0 0 24 24" fill="#fff"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z"/></svg>`,
  linkedin:  `<svg viewBox="0 0 24 24" fill="#fff"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>`,
  snapchat:  `<svg viewBox="0 0 24 24" fill="#fff"><path d="M12.206.793c.99 0 4.347.276 5.93 3.821.529 1.193.403 3.219.299 4.847l-.003.06c-.012.18-.022.345-.03.51.266.127.8.261 1.61.261.762-.001 1.49-.128 1.975-.221l.033-.006c.032-.007.066-.012.1-.016.06-.006.12-.01.18-.01.75 0 1.5.338 1.5.984 0 .456-.306.863-1.105 1.172-.065.024-.146.049-.244.077-.143.04-.315.085-.52.133-.598.147-1.494.377-2.025.974-.089.099-.167.206-.235.317-.034.056-.067.115-.1.176l-.018.032c-.125.22-.344.602-1.069.602-.315 0-.746-.082-1.354-.198-.47-.088-1.065-.2-1.82-.2-.7 0-1.227.087-1.735.172l-.114.019c-.55.09-1.23.2-1.892.2-.587 0-.9-.302-1.007-.507l-.053-.1c-.065-.12-.142-.26-.23-.395-.07-.11-.148-.214-.235-.311-.526-.588-1.419-.817-2.013-.963-.203-.049-.378-.094-.523-.134-.098-.028-.18-.053-.247-.077l-.065-.026C.82 11.62.5 11.215.5 10.757c0-.646.75-.984 1.5-.984.059 0 .12.004.18.01l.1.016.032.006c.487.093 1.213.22 1.976.22.81 0 1.34-.133 1.606-.26l-.03-.51-.003-.06c-.105-1.628-.23-3.654.3-4.847C7.854 1.069 11.21.793 12.206.793z"/></svg>`,
  link:      `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
};

// Social buttons render karo timer screen pe
function renderSocialButtons() {
  if (!dynamicLinksFromSheet.length) return; // Koi links nahi hain to kuch mat karo

  // Container dhundo ya banao
  let container = document.getElementById("dynamic-social-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "dynamic-social-container";
    container.style.cssText = "margin-top:24px; display:flex; flex-direction:column; gap:10px; width:100%; padding:0 16px;";
    screenTimer.appendChild(container);
  }

  container.innerHTML = `<p class="soc-lbl">🌟 Join Our Community</p>`;

  // Har link ke liye button banao
  dynamicLinksFromSheet.forEach(function(linkData) {
    const platform = getPlatformConfig(linkData.name);
    const button   = document.createElement("a");

    button.href      = linkData.url;
    button.target    = "_blank";
    button.className = "soc-btn";
    button.style.background  = platform.bg;
    button.style.boxShadow   = "0 4px 18px " + platform.shadow;

    button.innerHTML = `
      <div class="soc-icon-box">${PLATFORM_ICONS[platform.icon] || PLATFORM_ICONS.link}</div>
      <span class="soc-btn-lbl">${linkData.name}</span>
      <span class="soc-btn-arr">→</span>
    `;

    // Hover effects
    button.addEventListener("mouseenter", function() { button.style.transform = "translateY(-2px)"; });
    button.addEventListener("mouseleave", function() { button.style.transform = "translateY(0)"; });

    container.appendChild(button);
  });
}


// ================================================================
//  SECTION 15: SAVE DATA (Google Sheets mein data bhejta hai)
// ================================================================

function saveDataToGoogleSheet(actionType, qrId, name, phone, prize, rating) {
  fetch(GOOGLE_SHEET_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      action: actionType,
      qrId:   qrId,
      name:   name,
      phone:  phone,
      prize:  prize,
      rating: rating
    })
  })
  .then(function(response) { return response.json(); })
  .then(function(data)     { console.log("Saved:", data); })
  .catch(function(error)   { console.error("Save error:", error); });
}

// ================================================================
//  SECTION 16: DIGITAL VOUCHER & LIVE TIMER LOGIC (CENTER FIX)
// ================================================================

function setupVoucherScreen() {
  if (!timerDisplay) return;

  const normalText = "font-family: Arial, sans-serif !important; white-space: normal !important; letter-spacing: 0px !important; line-height: 1.5 !important; word-wrap: break-word !important; text-transform: none !important;";

  // 🚀 TERA FIX: Container ko Flex banaya taaki sab kuch CENTER mein rahe
  if (timerCardFrame) {
    timerCardFrame.style.height = "auto";
    timerCardFrame.style.minHeight = "fit-content";
    timerCardFrame.style.padding = "20px 15px";
    timerCardFrame.style.display = "flex";
    timerCardFrame.style.flexDirection = "column";
    timerCardFrame.style.alignItems = "center";
    timerCardFrame.style.justifyContent = "center";
  }
  
  timerDisplay.style.width = "100%";
  timerDisplay.style.display = "flex";
  timerDisplay.style.flexDirection = "column";
  timerDisplay.style.alignItems = "center";

  timerDisplay.innerHTML = `
    <div style="background:#fff1f2; border:2px solid #fecaca; border-radius:12px; padding:16px; margin-bottom:20px; text-align:center; width:100%; box-sizing:border-box;">
      <h3 style="color:#b91c1c; margin:0 0 8px 0; font-size:16px; font-weight:bold; ${normalText}">
        ⚠️ STOP! DO NOT CLICK AT HOME
      </h3>
      <p style="color:#ef4444; font-size:14px; margin:0; font-weight:bold; ${normalText}">
        This is your saved reward. Click the button below ONLY when you are standing with the Cashier.
      </p>
    </div>
    
    <button id="btn-real-claim" style="background:#10b981; color:white; padding:16px; border:none; border-radius:10px; font-weight:bold; font-size:16px; cursor:pointer; width:100%; box-sizing:border-box; ${normalText} text-transform:uppercase !important;">
      🛒 REDEEM AT COUNTER
    </button>
    
    <div style="color: #6b7280; font-size: 13px; margin-top: 15px; margin-bottom: 10px; text-align:center; font-weight:bold; ${normalText}">
      Valid for your next visit. Show this screen to claim.
    </div>
  `;

// ==========================================
    // 🚀 NAYA PREMIUM VIP PIN LOGIC & SOUNDS
    // ==========================================

    function playSuccess() {
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const t = ctx.currentTime;
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine'; o.frequency.setValueAtTime(f, t + i*0.1);
          g.gain.setValueAtTime(0, t + i*0.1);
          g.gain.linearRampToValueAtTime(0.18, t + i*0.1 + 0.03);
          g.gain.exponentialRampToValueAtTime(0.001, t + i*0.1 + 0.28);
          o.connect(g); g.connect(ctx.destination);
          o.start(t + i*0.1); o.stop(t + i*0.1 + 0.32);
        });
      } catch(e) {}
    }

    function playError() {
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const t = ctx.currentTime;
        [220, 185, 160].forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t + i*0.09);
          g.gain.setValueAtTime(0.13, t + i*0.09);
          g.gain.exponentialRampToValueAtTime(0.001, t + i*0.09 + 0.2);
          o.connect(g); g.connect(ctx.destination);
          o.start(t + i*0.09); o.stop(t + i*0.09 + 0.22);
        });
      } catch(e) {}
    }

    function vibrate(p) { try { navigator.vibrate && navigator.vibrate(p); } catch(e) {} }

    function setFeedback(type, msg) {
      const fb = document.getElementById('feedback');
      if (fb) {
          fb.className = 'feedback ' + (type === 'err' ? 'fb-err' : 'fb-ok');
          fb.innerHTML = '<div class="fb-dot"></div><span>' + msg + '</span>';
      }
    }

    function resetIcon() {
      const ring = document.getElementById('icon-ring');
      const icon = document.getElementById('lock-icon');
      if (ring && icon) {
          ring.className = 'icon-ring';
          icon.setAttribute('stroke', '#c6a064');
          icon.innerHTML = '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>';
      }
    }

    // 🎯 MAIN BUTTON CLICK (Modal Kholne Ke Liye)
    document.getElementById("btn-real-claim").addEventListener("click", function() {
        const modal = document.getElementById("new-pin-modal");
        
        // Purana kachra saaf karo
        const inp = document.getElementById('pin-input');
        if (inp) { inp.value = ''; inp.classList.remove('shake','win'); }
        const fb = document.getElementById('feedback');
        if (fb) fb.innerHTML = '';
        resetIcon();
        
        // Modal dikhao
        if (modal) modal.classList.remove("hidden");
    });

    // ❌ CANCEL BUTTON
    document.getElementById("btn-cancel-pin").addEventListener("click", function() {
        const modal = document.getElementById("new-pin-modal");
        if (modal) modal.classList.add("hidden");
    });

    // ✅ VERIFY BUTTON LOGIC
    document.getElementById("btn-verify-pin").addEventListener("click", function() {
        verifyPinLogic();
    });

    // ENTER KEY SE BHI VERIFY HOGA
    document.getElementById('pin-input').addEventListener('keydown', e => {
        if (e.key === 'Enter') verifyPinLogic();
    });

    function verifyPinLogic() {
      const inp = document.getElementById('pin-input');
      const entered = inp.value.trim().toUpperCase().replace(/\s+/g,' ');
      
      // Tera Sheet se aaya hua real PIN
      const real = String(window.currentShopPin || "").trim().toUpperCase().replace(/\s+/g,' ');
      const ring = document.getElementById('icon-ring');
      const icon = document.getElementById('lock-icon');

      inp.classList.remove('shake','win');
      void inp.offsetWidth; // Animation reset hack

      if (!entered) {
        inp.classList.add('shake');
        setFeedback('err', 'Please enter the PIN first.');
        playError(); vibrate([80,40,80]);
        return;
      }

      // 💥 MATCH HO GAYA!
      if (entered === real) {
        inp.classList.add('win');
        ring.className = 'icon-ring success';
        icon.setAttribute('stroke','#5dba7e');
        icon.innerHTML = '<polyline points="20 6 9 17 4 12" stroke-linecap="round" stroke-linejoin="round"/>';
        setFeedback('ok','PIN verified — reward unlocked!');
        playSuccess(); vibrate([50,30,100]);

        // 1.5 Second ka wait karo taaki customer ko success sound aur animation dikhe, fir popup close!
        setTimeout(() => {
            const modal = document.getElementById("new-pin-modal");
            if (modal) modal.classList.add("hidden");
            // Tera timer aur Google Sheet backend start!
            saveDataToGoogleSheet("claim", currentQrId, userName, document.getElementById("input-whatsapp").value.trim(), wonPrize, currentRating);
            localStorage.setItem("scanzy_timer_start_" + currentQrId, Date.now());
            startCountdownTimer(300);
        }, 1500);

      } else {
        // ❌ GALAT PIN
        inp.classList.add('shake');
        ring.className = 'icon-ring fail';
        icon.setAttribute('stroke','#dc5050');
        setFeedback('err','Incorrect PIN. Please check the standee.');
        playError(); vibrate([100,50,100,50,150]);
        setTimeout(() => resetIcon(), 800);
      }
    }
  
}


function startCountdownTimer(totalSeconds) {
  let remainingSeconds = totalSeconds;
  updateTimerDisplay(remainingSeconds);

  timerInterval = setInterval(function() {
    remainingSeconds--;
    updateTimerDisplay(remainingSeconds);

    if (remainingSeconds <= 0) {
      clearInterval(timerInterval);
      onTimerExpired();
    }
  }, 1000);
}

function updateTimerDisplay(totalSeconds) {
  if (!timerDisplay) return;
  
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  const normalText = "font-family: Arial, sans-serif !important; white-space: normal !important; letter-spacing: 0px !important; line-height: 1.5 !important; word-wrap: break-word !important; text-transform: none !important;";
  
  timerDisplay.innerHTML = `
    <div style="width:100%; box-sizing:border-box; text-align:center; display:flex; flex-direction:column; align-items:center;">
        <div style="color:#10b981; font-size:14px; font-weight:bold; margin-bottom:12px; display:flex; align-items:center; justify-content:center; ${normalText}">
           <span style="display:inline-block; width:10px; height:10px; background:#10b981; border-radius:50%; animation: pulse 1s infinite; margin-right:5px;"></span>
           LIVE VERIFICATION
        </div>
        <div style="font-size:52px; font-weight:bold; color:#111827; margin-bottom:12px; line-height:1; letter-spacing: -1px !important; font-family: Arial, sans-serif !important;">
          ${minutes}:${seconds}
        </div>
        <div style="font-size:14px; color:#6b7280; font-weight:bold; padding:0 10px; margin-bottom: 12px; text-align:center; ${normalText}">
          Show this ticking timer to the cashier.<br>
          They don't need to wait for it to end.
        </div>
    </div>
    <style>@keyframes pulse { 0% { opacity: 1; } 50% { opacity: 0.4; } 100% { opacity: 1; } }</style>
  `;

  if (timerCardFrame) {
    timerCardFrame.style.height = "auto";
    timerCardFrame.style.minHeight = "fit-content";
    timerCardFrame.style.borderColor = "#10b981";
    timerCardFrame.style.boxShadow   = "0 0 16px rgba(16, 185, 129, 0.15)";
    timerCardFrame.style.borderRadius = "16px";
    timerCardFrame.style.padding = "25px 15px 15px 15px";
    
    // 🚀 TERA FIX: Timer chalne ke baad bhi pill ko center rakhne ka command
    timerCardFrame.style.display = "flex";
    timerCardFrame.style.flexDirection = "column";
    timerCardFrame.style.alignItems = "center";
    timerCardFrame.style.justifyContent = "center";
  }
}

function onTimerExpired() {
  if(timerCardFrame) timerCardFrame.classList.add("hidden");    
  if(timerExpiredDiv) timerExpiredDiv.classList.remove("hidden"); 
}


// ================================================================
//  SECTION 17: SPONSOR BANNER (Ad banner show karna)
// ================================================================

let hasAdBeenViewed   = false;
let hasAdBeenClicked  = false;

// Sponsor action track karo (viewed/clicked)
function trackSponsorEvent(eventType, sponsorName) {
  fetch(GOOGLE_SHEET_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      action:       "sponsor_track",
      qrId:         currentQrId,
      sponsorName:  sponsorName,
      trackType:    eventType
    })
  }).catch(function(error) {
    console.log("Tracking error:", error);
  });
}

// Sponsor banner dikhao (sheet se aaya data)
function showSponsorBanner(sponsorsList) {
  const bannerContainer = document.getElementById("sponsor-banner-container");
  if (!bannerContainer) return;
  
  if (!sponsorsList || sponsorsList.length === 0) {
    // Empty sponsors list — clear placeholder
    bannerContainer.innerHTML = "";
    return;
  }

  // Round-robin se ad choose karo
  let lastIndex = localStorage.getItem("smartSpinAdIndex");
  let adIndex;

  if (lastIndex !== null) {
    adIndex = (parseInt(lastIndex) + 1) % sponsorsList.length;
  } else {
    adIndex = (parseInt(currentQrId) || 1) % sponsorsList.length;
  }

  localStorage.setItem("smartSpinAdIndex", adIndex);

  const selectedAd = sponsorsList[adIndex];

  if (bannerContainer) {

    // View track karo (ek baar)
    if (!hasAdBeenViewed) {
      trackSponsorEvent("Viewed", selectedAd.name);
      hasAdBeenViewed = true;
    }

    // Banner HTML inject karo
    bannerContainer.innerHTML = `
      <span class="banner-label" style="position:absolute; top:5px; right:5px; background:rgba(0,0,0,0.5); color:white; padding:2px 6px; font-size:10px; border-radius:4px; z-index:10;">SPONSORED</span>
      <a id="sponsor-link-btn" href="${selectedAd.redirectUrl}" target="_blank" style="display:block; text-decoration:none; width:100%; position:relative;">
        <img src="${selectedAd.imageUrl}" alt="Sponsor" style="width:100%; height:auto; display:block; object-fit:cover;">
      </a>
    `;

    // Click track karo
    document.getElementById("sponsor-link-btn").addEventListener("click", function() {
      if (!hasAdBeenClicked) {
        trackSponsorEvent("Clicked", selectedAd.name);
        hasAdBeenClicked = true;
      }
    });
  }
}


// ================================================================
//  SECTION 18: SCREEN SWITCHING (Ek screen se doosre pe jaana)
//  from = current screen, to = next screen
// ================================================================

function switchToScreen(fromScreen, toScreen) {
  fromScreen.classList.add("hidden"); // Current screen chhupao

  setTimeout(function() {
    toScreen.classList.remove("hidden"); // Naya screen dikhao
    window.scrollTo({ top: 0, behavior: "smooth" }); // Top pe scroll
  }, 50); // 50ms delay taaki smooth transition ho
}



// ================================================================
//  SECTION 1: SETTINGS
// ================================================================
// ================================================================
//  SECTION 2: STATE VARIABLES (Data store karne ke liye)
//  Ye variables poori app mein use hote hain
// ================================================================
// ================================================================
//  SECTION 3: DOM REFERENCES (HTML elements pakad rahe hain)
//  getElementById = HTML mein us id wala element dhundo
// ================================================================
// ================================================================
//  SECTION 4: T&C MODAL (Terms popup open/close)
// ================================================================
// ================================================================
//  SECTION 5: AUDIO (Sound effects)
//  Web Audio API use kar raha hai — koi external file nahi chahiye
// ================================================================
// ================================================================
//  SECTION 6: URL VALIDATION (Security check)
//  URL mein ?id=123&pin=xyz hona chahiye
//  Pin formula: (id * 847) + 3921 = expected pin
//  Galat URL pe "Link Not Valid" dikhata hai
// ================================================================
// ================================================================
//  SECTION 7: PARTICLES (Floating tiny colored dots)
//  JS se dots create karta hai aur CSS unhe upar float karta hai
// ================================================================
// ================================================================
//  SECTION 8: FORM SUBMIT (Spin button dabane pe)
// ================================================================
// ================================================================
//  SECTION 9: WHEEL DRAWING (Canvas pe wheel banana)
//  Canvas = HTML ka drawing area
// ================================================================
// ================================================================
//  SECTION 10: SPIN LOGIC (Wheel spin karna)
// ================================================================
// ================================================================
//  SECTION 11: CONFETTI ANIMATION (Prize jeetne pe colorful confetti)
// ================================================================
// ================================================================
//  SECTION 12: STAR RATING (Result screen pe 5 star rating)
//  Claim button tab enable hota hai jab user rating deta hai
// ================================================================
// ================================================================
//  SECTION 13: CLAIM BUTTON (Timer screen pe le jata hai)
// ================================================================
// ================================================================
//  SECTION 14: SOCIAL BUTTONS (Timer screen pe community links)
//  Google Sheet se aate hain — dynamicLinksFromSheet array
// ================================================================
// ================================================================
//  SECTION 15: SAVE DATA (Google Sheets mein data bhejta hai)
// ================================================================
// ================================================================
//  SECTION 16: DIGITAL VOUCHER & LIVE TIMER LOGIC (CENTER FIX)
// ================================================================
// ================================================================
//  SECTION 17: SPONSOR BANNER (Ad banner show karna)
// ================================================================
// ================================================================
//  SECTION 18: SCREEN SWITCHING (Ek screen se doosre pe jaana)
//  from = current screen, to = next screen
// ================================================================

