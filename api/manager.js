const { MongoClient, Int32 } = require('mongodb');
const Hashids = require('hashids/cjs');
const hashids = new Hashids("ScanZy_Billion_Dollar_Startup_2026", 8); // Tera Secret Password


const uri = process.env.MONGODB_URI;

/** Triple-lock: id=9999 & pin=1234 & mode=demo — anything else is production. */
function isScanzyDemoTripleLock(id, pin, mode) {
  return String(id) === '9999' && String(pin) === '1234' && mode === 'demo';
}
const DB_NAME = "ScanZy_Live"; // Tere Database ka naam

// Vercel Serverless Optimization: Connection baar-baar na bane isliye Cache use karte hain
let cachedClient = null;

async function connectToDatabase() {
  if (cachedClient) return cachedClient;
  const client = new MongoClient(uri);
  // const client = new MongoClient(MONGODB_URI);
  await client.connect();
  cachedClient = client;
  return client;
}

module.exports = async function handler(req, res) {
  // CORS Headers (Browser error na de isliye)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // const { action, id, pin, enteredPin } = req.query;
  let { action, id, pin, enteredPin } = req.query;

  // 🔒 HASHIDS DECODING LOGIC
  if (req.query.code) {
    const decodedData = hashids.decode(req.query.code);
    
    if (decodedData.length === 2) {
      id = decodedData[0];   // Code se ID nikal kar purane variable mein daal di
      pin = decodedData[1];  // Code se PIN nikal kar purane variable mein daal di
    } else {
      return res.status(400).json({ status: "invalid_url", error: "Fake or Invalid QR Code" });
    }
  }

  try {
    // 🔗 MongoDB se connection jodo (0.1 second mein)
    const client = await connectToDatabase();
    const db = client.db(DB_NAME);
    const shopBatchesCollection = db.collection('Shop_Batches'); // Tera Collection jahan Shop Data hai


    // 🛡️ PROBLEM 1: URL Validation, CHEAT BLOCKER & The "Combo Box" Creator
    if (action === "checkUrl") {
      const modeParam = req.query.mode;

      if (isScanzyDemoTripleLock(id, pin, modeParam)) {
        // ==========================================
        // 🟢 SCANZY DEMO MODE LOGIC START
        // ==========================================
        let shopData = await db.collection('Shop_Batches').findOne({
          Start_ID: new Int32(9999),
        });
        if (!shopData) {
          shopData = await db.collection('Shop_Batches').findOne({ Start_ID: 9999 });
        }

        if (!shopData) {
          return res.status(200).json({ status: "not_found", demo_mode: true });
        }

        const offerData = await db.collection('Shop_Offers').findOne({ Shop_Name: shopData.Shop_Name });
        let finalOffers = [];
        if (offerData) {
          finalOffers = [
            { text: offerData.Offer_1_40 || "Offer 1 Missing", weight: 40 },
            { text: offerData.Offer_2_30 || "Offer 2 Missing", weight: 30 },
            { text: offerData.Offer_3_15 || "Offer 3 Missing", weight: 15 },
            { text: offerData.Offer_4_10 || "Offer 4 Missing", weight: 10 },
            { text: offerData.Offer_5_4 || "Offer 5 Missing", weight: 4 },
            { text: offerData.Offer_6_Jackpot_1 || "Offer 6 Missing", weight: 1 },
          ];
        } else {
          finalOffers = [
            { text: "FLAT ₹100 OFF (On ₹999)*", weight: 40 },
            { text: "FLAT ₹100 CASHBACK*", weight: 30 },
            { text: "FREE MYSTERY GIFT", weight: 15 },
            { text: "VIP: BUY 1 GET 1 FREE", weight: 10 },
            { text: "10% Offer", weight: 4 },
            { text: "BETTER LUCK", weight: 1 },
          ];
        }

        const sponsorsList = await db.collection('Sponsors').find({ Status: "Active" }).toArray();
        const activeSponsors = sponsorsList.map((s) => ({
          name: s.Sponsor_Name,
          imageUrl: s.Banner_Image_URL,
          redirectUrl: s.Redirect_Link,
        }));

        // let dynamicSocialLinks = [];
        // const allPlatforms = [
        //   { keyName: "Whatsapp Group", displayName: "WhatsApp" },
        //   { keyName: "Whatsapp_Group", displayName: "WhatsApp" },
        //   { keyName: "Whatsapp", displayName: "WhatsApp" },
        //   { keyName: "Telegram Channel", displayName: "Telegram" },
        //   { keyName: "Telegram_Channel", displayName: "Telegram" },
        //   { keyName: "Instagram", displayName: "Instagram" },
        //   { keyName: "Facebook", displayName: "Facebook" },
        //   { keyName: "Youtube", displayName: "YouTube" },
        //   { keyName: "Twitter", displayName: "Twitter" },
        //   { keyName: "Linkedin", displayName: "LinkedIn" },
        // ];
        // const addedPlatforms = [];

        // allPlatforms.forEach((platform) => {
        //   if (
        //     shopData[platform.keyName] &&
        //     shopData[platform.keyName] !== "" &&
        //     !addedPlatforms.includes(platform.displayName)
        //   ) {
        //     dynamicSocialLinks.push({ name: platform.displayName, url: shopData[platform.keyName] });
        //     addedPlatforms.push(platform.displayName);
        //   }
        // });


    //     let dynamicSocialLinks = [];
    
    // // Sirf WhatsApp aur Instagram ko allow karenge premium UI ke liye
    // const allPlatforms = [
    //   { keyName: "Whatsapp Group", displayName: "WhatsApp" },
    //   { keyName: "Whatsapp_Group", displayName: "WhatsApp" },
    //   { keyName: "Whatsapp", displayName: "WhatsApp" },
    //   { keyName: "Instagram", displayName: "Instagram" } // Database se naya column read karega
    // ];
    
    // const addedPlatforms = [];

    // allPlatforms.forEach((platform) => {
    //   // STRICT CHECK: Value honi chahiye, empty nahi honi chahiye, aur "No field" nahi honi chahiye
    //   if (
    //     shopData[platform.keyName] &&
    //     shopData[platform.keyName] !== "" &&
    //     shopData[platform.keyName] !== "No field" && 
    //     !addedPlatforms.includes(platform.displayName)
    //   ) {
    //     dynamicSocialLinks.push({ name: platform.displayName, url: shopData[platform.keyName] });
    //     addedPlatforms.push(platform.displayName);
    //   }
    // });


    let dynamicSocialLinks = [];
    
    // Ab saare platforms code mein hain, par dikhega wahi jo database mein valid hoga!
    const allPlatforms = [
      { keyName: "Whatsapp Group", displayName: "WhatsApp" },
      { keyName: "Whatsapp_Group", displayName: "WhatsApp" },
      { keyName: "Whatsapp", displayName: "WhatsApp" },
      { keyName: "Instagram", displayName: "Instagram" },
      { keyName: "Telegram Channel", displayName: "Telegram" },
      { keyName: "Telegram_Channel", displayName: "Telegram" },
      { keyName: "Facebook", displayName: "Facebook" },
      { keyName: "Youtube", displayName: "YouTube" },
      { keyName: "Twitter", displayName: "Twitter" },
      { keyName: "Linkedin", displayName: "LinkedIn" }
    ];
    
    const addedPlatforms = [];

    allPlatforms.forEach((platform) => {
      // STRICT CHECK: Value honi chahiye, empty nahi honi chahiye, aur "No field" nahi honi chahiye
      if (
        shopData[platform.keyName] &&
        shopData[platform.keyName] !== "" &&
        shopData[platform.keyName] !== "No field" && 
        !addedPlatforms.includes(platform.displayName)
      ) {
        dynamicSocialLinks.push({ name: platform.displayName, url: shopData[platform.keyName] });
        addedPlatforms.push(platform.displayName);
      }
    });

        return res.status(200).json({
          status: "valid",
          demo_mode: true,
          review_url:
            shopData["Google Review Link"] || shopData.Google_Review_Link || shopData.Review_Link || "",
          social_links: dynamicSocialLinks,
          sponsors: activeSponsors,
          offers: finalOffers,
          qr_id: 9999,
          shop_pin: shopData.Shop_PIN || shopData.Shop_Pin || "",
          Whatsapp_Group: shopData.Whatsapp_Group || shopData["Whatsapp Group"] || "",
        });
        // ==========================================
        // 🟢 SCANZY DEMO MODE LOGIC END
        // ==========================================
      } else {
      const expectedPin = (Number(id) * 847) + 3921;
      
      if (Number(pin) !== expectedPin) {
        return res.status(200).json({ status: "invalid_url" });
      }

      // 🛑 THE CHEAT BLOCKER: Check karo QR pehle scan hua hai kya?
      const existingScan = await db.collection('Scans_Data').findOne({ QR_ID: Number(id) });
      
      if (existingScan && existingScan.Status === "Claimed") {
          // 🔥 FIX: Sirf 'used' bhejne se naya device toot jaata tha.
          // Ab hum puri dukaan ki context bhi bhejte hain taaki UI sahi dikhe.
          const usedShopData = await db.collection('Shop_Batches').findOne({
              Start_ID: { $lte: Number(id) },
              End_ID:   { $gte: Number(id) }
          });

          let usedSponsors = [];
          if (usedShopData) {
              const usedSponsorsList = await db.collection('Sponsors').find({ Status: "Active" }).toArray();
              usedSponsors = usedSponsorsList.map(s => ({
                  name:        s.Sponsor_Name,
                  imageUrl:    s.Banner_Image_URL,
                  redirectUrl: s.Redirect_Link,
                  Sponsor_Name: s.Sponsor_Name,
                  Banner_Image_URL: s.Banner_Image_URL,
                  Redirect_Link:    s.Redirect_Link
              }));
          }

          let usedSocialLinks = [];
          if (usedShopData) {
              const usedPlatforms = [
                  { keyName: "Whatsapp Group",    displayName: "WhatsApp"  },
                  { keyName: "Whatsapp_Group",    displayName: "WhatsApp"  },
                  { keyName: "Whatsapp",          displayName: "WhatsApp"  },
                  { keyName: "Instagram",         displayName: "Instagram" },
                  { keyName: "Telegram Channel",  displayName: "Telegram"  },
                  { keyName: "Telegram_Channel",  displayName: "Telegram"  },
                  { keyName: "Facebook",          displayName: "Facebook"  },
                  { keyName: "Youtube",           displayName: "YouTube"   },
                  { keyName: "Twitter",           displayName: "Twitter"   },
                  { keyName: "Linkedin",          displayName: "LinkedIn"  }
              ];
              const usedAdded = [];
              usedPlatforms.forEach(platform => {
                  if (
                      usedShopData[platform.keyName] &&
                      usedShopData[platform.keyName] !== "" &&
                      usedShopData[platform.keyName] !== "No field" &&
                      !usedAdded.includes(platform.displayName)
                  ) {
                      usedSocialLinks.push({ name: platform.displayName, url: usedShopData[platform.keyName] });
                      usedAdded.push(platform.displayName);
                  }
              });
          }

          return res.status(200).json({
              status:       "used",
              prize:        existingScan.Prize || existingScan.prize || "Premium Reward",
              name:         existingScan.Name  || existingScan.name  || "",
              sponsors:     usedSponsors,
              social_links: usedSocialLinks,
              review_url:   usedShopData
                                ? (usedShopData["Google Review Link"] || usedShopData.Google_Review_Link || usedShopData.Review_Link || "")
                                : "",
              qr_id:        Number(id)
          });
      }

      let isPending = false;
      let oldPrize = "";
      let oldName = "";
      if (existingScan && (existingScan.Status === "Spun" || existingScan.Status === "Pending")) {
          isPending = true; // Agar ghumaya par claim nahi kiya
          oldPrize = existingScan.Prize;
          oldName = existingScan.Name;
      }

      // STEP 1: Dukaan Dhundo (Shop_Batches se)
      const shopData = await db.collection('Shop_Batches').findOne({
        Start_ID: { $lte: Number(id) },
        End_ID: { $gte: Number(id) }
      });

      if (!shopData) return res.status(200).json({ status: "not_found" });

      // STEP 2: Offers Laao (Shop_Offers se)
      const offerData = await db.collection('Shop_Offers').findOne({ Shop_Name: shopData.Shop_Name });
      let finalOffers = [];
      if (offerData) {
         finalOffers = [
            { text: offerData.Offer_1_40 || "Offer 1 Missing", weight: 40 },
            { text: offerData.Offer_2_30 || "Offer 2 Missing", weight: 30 },
            { text: offerData.Offer_3_15 || "Offer 3 Missing", weight: 15 },
            { text: offerData.Offer_4_10 || "Offer 4 Missing", weight: 10 },
            { text: offerData.Offer_5_4 || "Offer 5 Missing", weight: 4 },
            { text: offerData.Offer_6_Jackpot_1 || "Offer 6 Missing", weight: 1 }
         ];
      } else {
         finalOffers = [
           { text: "FLAT ₹100 OFF (On ₹999)*", weight: 40 },
           { text: "FLAT ₹100 CASHBACK*", weight: 30 },
           { text: "FREE MYSTERY GIFT", weight: 15 },
           { text: "VIP: BUY 1 GET 1 FREE", weight: 10 },
           { text: "10% Offer", weight: 4 },
           { text: "BETTER LUCK", weight: 1 }
         ];
      }

      // STEP 3: Ads & Sponsors Laao (FIXED SPELLINGS)
      const sponsorsList = await db.collection('Sponsors').find({ Status: "Active" }).toArray();
      let activeSponsors = sponsorsList.map(s => ({
         name: s.Sponsor_Name,
         imageUrl: s.Banner_Image_URL, // 👈 Photo aayegi ab!
         redirectUrl: s.Redirect_Link  // 👈 Link theek ho gaya!
      }));

      // STEP 4: Social Links Setup (THE "GOD MODE" AUTOLOADER)
      let dynamicSocialLinks = [];

      // Yeh master list hai. Kal ko aur badhani ho toh bas isme naam daal dena!
      const allPlatforms = [
          { keyName: "Whatsapp Group", displayName: "WhatsApp" },
          { keyName: "Whatsapp_Group", displayName: "WhatsApp" },
          { keyName: "Whatsapp", displayName: "WhatsApp" },
          { keyName: "Telegram Channel", displayName: "Telegram" },
          { keyName: "Telegram_Channel", displayName: "Telegram" },
          { keyName: "Instagram", displayName: "Instagram" },
          { keyName: "Facebook", displayName: "Facebook" }, // 👈 Naya Add ho gaya!
          { keyName: "Youtube", displayName: "YouTube" },   // 👈 Naya Add ho gaya!
          { keyName: "Twitter", displayName: "Twitter" },
          { keyName: "Linkedin", displayName: "LinkedIn" }
      ];

      // Backend apne aap loop lagakar check karega ki dukaan ne kya-kya diya hai
      let addedPlatforms = []; // Duplicate rokne ke liye
      
      allPlatforms.forEach(platform => {
          // Agar MongoDB mein yeh field hai, khali nahi hai, aur pehle add nahi hua hai
          if (shopData[platform.keyName] && shopData[platform.keyName] !== "" && !addedPlatforms.includes(platform.displayName)) {
              dynamicSocialLinks.push({ name: platform.displayName, url: shopData[platform.keyName] });
              addedPlatforms.push(platform.displayName); 
          }
      });

      // 🎁 STEP 5: THE FINAL COMBO BOX (BULLETPROOF REVIEW LINK)
      const responsePayload = {
        "status": isPending ? "pending" : "valid", 
        "review_url": shopData["Google Review Link"] || shopData.Google_Review_Link || shopData.Review_Link || "", 
        "social_links": dynamicSocialLinks, 
        "sponsors": activeSponsors,
        "offers": finalOffers,
        "qr_id": Number(id), 
        "shop_pin": shopData.Shop_PIN || shopData.Shop_Pin || ""
      };

      // Agar customer wapas aaya hai toh usko uska purana prize do
      if (isPending) {
          responsePayload.prize = oldPrize;
          responsePayload.name = oldName;
      }

      return res.status(200).json(responsePayload);
      } // end production checkUrl else
    }

    // 🛡️ PROBLEM 2: PIN Verification
    if (action === "verifyShopPin") {
      const modeParam = req.query.mode;
      const pinParam = req.query.pin;

      if (isScanzyDemoTripleLock(id, pinParam, modeParam)) {
        // ==========================================
        // 🟢 SCANZY DEMO MODE LOGIC START
        // ==========================================
        let shopData = await shopBatchesCollection.findOne({ Start_ID: new Int32(9999) });
        if (!shopData) {
          shopData = await shopBatchesCollection.findOne({ Start_ID: 9999 });
        }
        if (!shopData) {
          return res.status(400).json({ success: false, error: "Demo shop not found" });
        }
        const realPinFromDB = String(shopData.Shop_PIN || shopData.Shop_Pin || "").trim().toUpperCase();
        const userEnteredPin = String(enteredPin).trim().toUpperCase();
        return res.status(200).json({ success: realPinFromDB === userEnteredPin, demo_mode: true });
        // ==========================================
        // 🟢 SCANZY DEMO MODE LOGIC END
        // ==========================================
      } else {
      // Wahi same query, dukaan dhundne ke liye
      const shopData = await shopBatchesCollection.findOne({
        Start_ID: { $lte: Number(id) },
        End_ID: { $gte: Number(id) }
      });

      if (!shopData) {
        return res.status(400).json({ success: false, error: "Shop not found" });
      }

      const realPinFromDB = String(shopData.Shop_PIN).trim().toUpperCase();
      const userEnteredPin = String(enteredPin).trim().toUpperCase();

      if (realPinFromDB === userEnteredPin) {
        return res.status(200).json({ success: true });
      } else {
        return res.status(200).json({ success: false });
      }
      } // end production verifyShopPin else
    }

    // 🛡️ DATA SAVE KARNA (POST REQUEST)
    if (req.method === 'POST') {
        
        // 🚀 JSON PARHNE KA JUGAAD (Vercel ke liye zaruri)
        if (typeof req.body === 'string') {
            try { req.body = JSON.parse(req.body); } catch(e) {}
        }

        const body = req.body;
        
        // Agar body.action nahi mila, toh req.body.action check karega
        const postAction = body.action || req.body.action; 
        
        const now = new Date();
        const dateStr = now.toLocaleDateString("en-GB") + " " + now.toLocaleTimeString("en-GB");

    if (postAction === "sponsor_track") {
        const logsCollection = db.collection('Sponsor_Logs');
        const qrNum = Number(body.qrId);
        const sponsorName = body.sponsorName;

        let updateData = { Timestamp: dateStr }; // Har baar latest time save hoga

        if (body.trackType === "Viewed") {
            updateData.Viewed = "Yes";
            
            // 🚀 SMART UPSERT: Agar pehle se hai toh chhod do, naya hai toh Clicked="No" daalo
            await logsCollection.updateOne(
                { QR_ID: qrNum, Sponsor_Name: sponsorName }, // Master Key: ID aur Ad ka naam
                { 
                    $set: updateData,
                    $setOnInsert: { Clicked: "No" } // Sirf nayi line banne par "No" daalega
                },
                { upsert: true }
            );
        } 
        else if (body.trackType === "Clicked") {
            updateData.Viewed = "Yes";
            updateData.Clicked = "Yes";
            
            // 🚀 SMART UPDATE: Click hone par purani line ko hi "Yes" kardo
            await logsCollection.updateOne(
                { QR_ID: qrNum, Sponsor_Name: sponsorName },
                { $set: updateData },
                { upsert: true }
            );
        }
        
        return res.status(200).json({ success: true, message: "Sponsor Smartly Logged!" });
    }

      // 🌟 2. RATING SAVE
      if (postAction === "save_rating") {
         const scansCollection = db.collection('Scans_Data');
         await scansCollection.updateOne(
             { QR_ID: Number(body.qrId) },
             { $set: { Rating: Number(body.rating) } }
         );
         return res.status(200).json({ success: true, message: "Rating saved!" });
      }
     
    // ==========================================
        // 🚀 1. STANDEE RECOVERY (ANTI-CHEATING PRO)
        // ==========================================
        if (postAction === 'recover_qr') {
            const phoneStr = String(req.body.phone).trim();
            const currentShop = req.body.shop;
            
            // 🛡️ SPAM BLOCKER (Wahi purana solid guard)
            const lastAttempt = await db.collection("Rate_Limits").findOne({ Phone: phoneStr });
            if (lastAttempt && (Date.now() - lastAttempt.timestamp < 60000) && lastAttempt.count >= 3) {
                return res.status(429).json({ status: 'error', message: 'Too many attempts. Wait 1 minute.' });
            }

            // 🔍 STEP 1: Pehle dukaan ki range nikalo
            const shopRecord = await db.collection("Shop_Batches").findOne({ Shop_Name: currentShop });
            if (!shopRecord) return res.status(200).json({ status: 'not_found' });

            // 🔐 STEP 2: ABSOLUTE LATEST CHECK (Security Master Stroke)
            // Hum 'Status' filter nahi laga rahe, hum bas 'Aakhiri Record' dhoondh rahe hain
            // const latestInteraction = await db.collection("Scans_Data").findOne(
            //     {
            //         $or: [{ Phone: phoneStr }, { Phone: Number(phoneStr) }],
            //         QR_ID: { $gte: shopRecord.Start_ID, $lte: shopRecord.End_ID }
            //     },
            //     { sort: { _id: -1 } } // Sabse taaza entry
            // );

          // 🔥 FIX: findOne se sort nahi chalta tha, isiliye find().sort().limit(1) lagaya taaki hamesha LATEST entry mile!
            const latestInteractionList = await db.collection("Scans_Data")
                .find({
                    $or: [{ Phone: phoneStr }, { Phone: Number(phoneStr) }],
                    QR_ID: { $gte: shopRecord.Start_ID, $lte: shopRecord.End_ID }
                })
                .sort({ _id: -1 })
                .limit(1)
                .toArray();
    
            const latestInteraction = latestInteractionList[0] || null;

            // 🛡️ STEP 3: Agar aakhiri entry 'Pending' hai, tabhi darwaza khulega
            if (latestInteraction && latestInteraction.Status.toLowerCase() === 'pending') {
                await db.collection("Rate_Limits").deleteOne({ Phone: phoneStr });
                // return res.status(200).json({ status: 'success', qrId: latestInteraction.QR_ID });
              // ✅ ID ko backend par hi secure hashid mein convert karo
                const currentQrNumber = Number(latestInteraction.QR_ID);
                const calculatedPin = (currentQrNumber * 847) + 3921;[cite: 2]
                
                // 🔥 FRESH INSTANCE FOR LOCAL SCOPE CRASH FIX
                const HashidsRequire = require('hashids/cjs');
                const instanceHashids = new HashidsRequire("ScanZy_Billion_Dollar_Startup_2026", 8);[cite: 2]
                
                const secureHash = instanceHashids.encode(currentQrNumber, calculatedPin);[cite: 2]
                return res.status(200).json({ status: 'success', qrId: secureHash });[cite: 1]
            } else {
                // Agar latest 'Claimed' hai, toh purane 'Pending' cards ignore ho jayenge!
                return res.status(200).json({ status: 'not_found' });
            }
        }

      // 🎰 3. SCAN DATA SAVE (Spin & Claim)
      if (postAction === "spin" || postAction === "claim") {
          const scansCollection = db.collection('Scans_Data');

          if (postAction === "spin") {
              // Spin karne pe NAYA record banao (ya agar pehle se hai toh update kar do)
              await scansCollection.updateOne(
                  { QR_ID: Number(body.qrId) },
                  { 
                      $set: {
                          Name: body.name,
                          Phone: Number(body.phone),
                          Prize: body.prize,
                          Date_Time: dateStr,
                          Status: "Pending"
                      }
                  },
                  { upsert: true } // 👈 Yeh magic trick hai. Agar record nahi hai toh naya banayega, hai toh update karega.
              );


              } else if (postAction === "claim") {
            const scansCollection = db.collection('Scans_Data');

            // 🚀 BRAMHASTRA: Internet slow ho ya refresh ho, yeh dono format ko pakad lega
            const qrNum = Number(body.qrId);
            const qrStr = String(body.qrId).trim();

            // 🚀 ZIDDI UPDATE: Bina nakhre ke 'Claimed' thok do!
            await scansCollection.updateOne(
                { 
                    $or: [{ QR_ID: qrNum }, { QR_ID: qrStr }] 
                },
                {
                    $set: {
                        Status: "Claimed"
                        // Rating: Number(body.rating) || 5
                    }
                }
            );

            return res.status(200).json({ success: true, message: "Data updated in DB!" });
        }
    } // 👈 YEH WALA BRACKET GAYAB THA! (Ab Spin aur Claim dono chalenge)

        return res.status(400).json({ error: "Invalid Action Call" });
    } // Closes if POST request

    return res.status(400).json({ error: "Invalid Action Call" });

} catch (error) {
    console.error("Database Error:", error);
    return res.status(500).json({ error: "Server Error", msg: error.message });
}
}; // 👈 File perfectly ends here!
