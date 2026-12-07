require("dotenv").config();

const express = require("express");
const path = require("node:path");

const app = express();

app.use(express.json());
app.use("/promotions", express.static(path.join(__dirname, "public", "promotions")));

const PORT = process.env.PORT || 3000;


/*
|--------------------------------------------------------------------------
| SERVICE PRICE LIST IMAGES (PER BRANCH)
|--------------------------------------------------------------------------
| Nested by branch, then category. ML Quezon has no FACIAL key on
| purpose — that branch doesn't offer Facial & Slimming, so the
| category is automatically hidden from its pricelist menu.
*/

const SERVICE_IMAGES = {
    LAWIS: {
        HAIR_MAKEUP: "https://user19535.na.imgto.link/public/20260731/price-hairmakeup.avif",
        FACIAL: "https://user19535.na.imgto.link/public/20260731/price-aesthetics.avif",
        MASSAGE: "https://user19535.na.imgto.link/public/20260731/price-massage.avif",
        MAKEUP: "https://user19535.na.imgto.link/public/20260731/price-eyelash.avif",
        NAILS: "https://user19535.na.imgto.link/public/20260731/price-nails.avif"
    },
    QUEZON: {
        HAIR_MAKEUP: "https://user19535.na.imgto.link/public/20260731/price-hairmakeup.avif",
        // NOTE: no FACIAL key here on purpose — ML Quezon doesn't offer this
        MASSAGE:  "https://user19535.na.imgto.link/public/20260731/price-massage.avif",
        MAKEUP: "https://user19535.na.imgto.link/public/20260731/price-eyelash.avif",
        NAILS:"https://user19535.na.imgto.link/public/20260731/price-nails.avif"
    }
};

// Display metadata for each category, in the order they should appear
// in the pricelist menu. The actual menu shown to a customer is
// filtered down to whichever of these exist for their chosen branch.
const SERVICE_CATEGORIES = [
    { key:"HAIR_MAKEUP", title:"💇 Hair & Makeup" },
    { key:"FACIAL", title:"✨ Facial & Slimming" },
    { key:"MASSAGE", title:"💆 Massage & Waxing" },
    { key:"MAKEUP", title:"👁️ Semi-Permanent Makeup & Eyelashes" },
    { key:"NAILS", title:"💅 Nails & Relaxing Packages" }
];

// Display metadata for each branch, in the order they should appear
// in the branch-selection menu.
const BRANCHES = [
    { key:"LAWIS", title:"📍 C. Lawis Ext." },
    { key:"QUEZON", title:"📍 ML Quezon Ext." }
];


/*
|--------------------------------------------------------------------------
| CONNECTED FACEBOOK PAGES
|--------------------------------------------------------------------------
| This bot can reply on more than one Facebook Page (e.g. a separate
| Page per branch) as long as each Page's ID + Page Access Token is
| listed here. Every incoming webhook event tells us which Page ID
| received it (entry.id) — getPageAccessToken() maps that back to the
| right token so replies go out from the correct Page's identity.
|
| Required .env vars per page:
|   PAGE_ID_LAWIS / PAGE_ACCESS_TOKEN_LAWIS
|   PAGE_ID_QUEZON / PAGE_ACCESS_TOKEN_QUEZON
|
| A Page listed here with no ID/token set (e.g. not connected yet) is
| simply skipped — this lets you add PAGE_ID_QUEZON/PAGE_ACCESS_TOKEN_QUEZON
| whenever that Page is ready, without breaking the Lawis-only setup
| in the meantime.
*/

const PAGES = [
    { key:"LAWIS", pageId: process.env.PAGE_ID_LAWIS, accessToken: process.env.PAGE_ACCESS_TOKEN_LAWIS },
    { key:"QUEZON", pageId: process.env.PAGE_ID_QUEZON, accessToken: process.env.PAGE_ACCESS_TOKEN_QUEZON }
].filter(page => page.pageId && page.accessToken);

if(PAGES.length === 0){
    console.warn("⚠️ No pages configured! Set PAGE_ID_LAWIS/PAGE_ACCESS_TOKEN_LAWIS (and/or the QUEZON pair) in .env");
}

// Given the Facebook Page ID that received a webhook event, returns
// that Page's own access token so replies are sent from the right
// Page. Returns null if the Page ID isn't configured above.
function getPageAccessToken(pageId){
    const page = PAGES.find(p => p.pageId === pageId);
    return page ? page.accessToken : null;
}


/*
|--------------------------------------------------------------------------
| PROMOTIONS IMAGES
|--------------------------------------------------------------------------
*/

const PROMO_IMAGE_BASE_URL = "https://bot.modificasalonandspa.com/promotions/christmas-2026";
const PROMO_IMAGES = [
    "christmas-beauty-treats.jpg",
    "hair-color.jpg",
    "hair-treatment.jpg",
    "hair-rebond.jpg",
    "lash-and-nails.jpg",
    "christmas-glam.jpg",
    "slimming-and-waxing.jpg"
].map(filename => `${PROMO_IMAGE_BASE_URL}/${filename}`);


/*
|--------------------------------------------------------------------------
| BOT TEXT CONTENT
|--------------------------------------------------------------------------
| All fixed strings the bot ever sends, defined once here and reused
| everywhere below. This is also what powers human-takeover detection
| (see KNOWN_BOT_TEXTS) — if an outgoing message's text doesn't match
| one of these, it wasn't sent by this bot.
*/

const TEXTS = {

    GREETING:
    "Hello! 👋 Welcome to Modifica Salon and Spa.\n\nHow can I assist you today?",

    BRANCH_PROMPT:
    "📍 Which branch's pricelist would you like to see?",

    SERVICES_PROMPT:
    "🏷️ Please Choose from our Pricelist Categories below:",

    SERVICES_PROMOS_PROMPT:
    "💅 Services & Promos\n\nWhat would you like to check out?",

    LOCATION:
    "Our branches are located at: \n\n 📍 C. Lawis Ext., Brgy. San Luis, Antipolo City (Near Genesis College & Cerlas Hardware). \n\n 📍ML Quezon Ext., Brgy. Dalig, Antipolo City (In front of Vista Mall Antipolo).",

    STORE_HOURS:
    "🕒 Store Hours\n\n📍 ML Quezon Ext. Branch:\nMonday to Thursday: 10am – 7pm\nFriday to Sunday: 10am – 8pm\n\n📍 C. Lawis Ext., San Luis Branch:\nDaily: 10am – 9pm",

    UNRECOGNIZED:
    "I'm sorry, I didn't understand that. 😊\n\nYou can ask about:\n\n💅 Services\n📅 Appointments\n⭐ Rewards\n🕒 Store Hours\n📍 Locations\n\n📞 For further assistance, you may contact us directly at +63 915 627 3312.",

    REWARDS:
    "⭐ Modifica Rewards is coming soon!\n\nYour loyalty points and exclusive rewards will be available here.",

    REWARDS_ASK_IDENTIFIER:
    "⭐ To check your Modifica Rewards points, please type either the email or contact number you used to sign up (e.g. juan@email.com or 09151234567). 📧📱\n\n(Type \"cancel\" to stop)",

    REWARDS_INVALID_IDENTIFIER:
    "That doesn't look like a valid email or contact number. 📧📱 Please try again, or type \"cancel\" to stop.",

    REWARDS_NOT_FOUND:
    "We couldn't find a rewards account linked to that. 😕\n\nMake sure you're using the email or number you signed up with, or contact us at +63 915 627 3312.",

    REWARDS_ERROR:
    "Sorry, we're having trouble checking your rewards right now. 😓\n\nPlease try again later or contact us at +63 915 627 3312.",

    REWARDS_CANCELLED:
    "No problem! Let me know if you'd like to check your rewards again anytime. ⭐",

    REWARDS_DISCONNECTED:
    "🔌 Your account has been disconnected. No worries — let's link it again below. ⭐",

    BOOKING_PROMPT:
    "Ready to book your appointment? 💇‍♀️\n\nContinue through our official booking page:",

    PROMO_CLOSING:
    "Want to book one of these promos? 💇‍♀️\n\nContinue through our official booking page:"

};

// The rewards points reply is dynamic ("You currently have 120 points...")
// so it can never live in TEXTS/KNOWN_BOT_TEXTS as a fixed string. This
// builds that message and recognizes it for echo/human-takeover detection.
function buildRewardsPointsMessage(points){
    return `⭐ You currently have ${points} loyalty point${points === 1 ? "" : "s"} at Modifica Salon and Spa!\n\nKeep booking to earn more and unlock rewards. 🎁`;
}

const REWARDS_POINTS_PATTERN = /^⭐ You currently have \d+ loyalty points? at Modifica Salon and Spa!\n\nKeep booking to earn more and unlock rewards\. 🎁$/;

// Facebook's own built-in "Instant Reply" automation (a Page Inbox
// setting, not this bot) fires the first time a customer messages the
// Page, and personalizes the greeting with their Facebook name (e.g.
// "Hi James!"), so it can never match a fixed string in KNOWN_BOT_TEXTS.
// Recognized by pattern instead so it isn't mistaken for a human agent
// typing directly and doesn't trigger hibernation.
//
// NOTE: this used to be a plain anchored regex, but it was unreliable —
// the real-world text FB sends can contain a line break (e.g. an emoji
// after the name, or a blank line before "Thank you for contacting..."),
// and JS's `.` does NOT match newlines by default, so `.+` couldn't
// bridge that gap and the whole ^...$ match silently failed. Small
// formatting differences (double spaces, curly punctuation, a missing
// trailing "!") could break it too since it required an exact
// start-to-end match.
//
// Fix: collapse all whitespace (including newlines) down to single
// spaces before testing, and match case-insensitively with the "s"
// (dotall) flag as a safety net. This makes detection robust to
// whitespace/formatting quirks while still requiring the actual
// Instant Reply wording to be present.
function isFbInstantReply(text){
    if(!text) return false;

    const normalized = text.replace(/\s+/g, " ").trim();

    // Deliberately NOT a single ^...$ full-string match anymore — FB can
    // add trailing content after "assisting you" (e.g. an emoji like
    // "😊"), which broke the old anchored regex. Instead, just require
    // the message to start with a greeting and contain the core phrases
    // that only this automation sends. Order-independent and tolerant
    // of extra punctuation/emoji anywhere before/after each phrase.
    const startsAsGreeting = /^Hi\s+\S+/i.test(normalized);
    const hasThankYouLine = /Thank you for contacting Modifica Salon and Spa/i.test(normalized);
    const hasPhoneLine = /For a faster response,?\s*please call or text us at 09156273312/i.test(normalized);
    const hasClosingLine = /We look forward to assisting you/i.test(normalized);

    const matches = startsAsGreeting && hasThankYouLine && hasPhoneLine && hasClosingLine;

    if(!matches){
        // Helpful when FB tweaks the Instant Reply wording again in the future —
        // compare this logged string against the phrases above to see what drifted.
        console.log("🔍 FB Instant Reply check — no match. Normalized text was:", JSON.stringify(normalized));
    }

    return matches;
}

const KNOWN_BOT_TEXTS = new Set(Object.values(TEXTS));

// Use this instead of KNOWN_BOT_TEXTS.has() directly wherever bot-authored
// (or otherwise automated) text needs to be recognized — covers fixed
// strings, the dynamic rewards points message, and Facebook's own
// Instant Reply automation.
function isKnownBotText(text){
    return KNOWN_BOT_TEXTS.has(text) ||
        REWARDS_POINTS_PATTERN.test(text) ||
        isFbInstantReply(text);
}


/*
|--------------------------------------------------------------------------
| HUMAN AGENT TAKEOVER / BOT HIBERNATION
|--------------------------------------------------------------------------
| If a human agent sends a message from the Page that isn't one of the
| bot's known texts, the bot goes silent for that specific customer for
| 3 minutes. Every new human message resets the timer, so the bot stays
| asleep as long as the agent keeps replying.
|
| NOTE: In-memory only — resets on server restart. Also only detects
| takeover on messages that contain text; a human agent replying with
| only an image (no text) won't be detected as a takeover.
*/

const HUMAN_HIBERNATION_MS = 3 * 60 * 1000; // 3 minutes

const humanTakeoverState = new Map();
// customerId (PSID) -> lastHumanMessageAt timestamp

function registerHumanMessage(customerId){
    humanTakeoverState.set(customerId, Date.now());
    console.log("🧑‍💼 Human agent message detected for", customerId, "— bot hibernating for 3 minutes");
}

function isHibernating(customerId){
    const lastHuman = humanTakeoverState.get(customerId);
    if(!lastHuman) return false;
    return (Date.now() - lastHuman) < HUMAN_HIBERNATION_MS;
}


/*
|--------------------------------------------------------------------------
| FALLBACK MESSAGE RATE LIMITING
|--------------------------------------------------------------------------
| Tracks, per user, when they last received the "I don't understand"
| fallback message.
|
| Rules:
| - The fallback sends immediately on the FIRST unrecognized message.
| - After that, it stays silent on further unrecognized messages until
|   either: (a) the reset window has passed since the last fallback was
|   sent, or (b) the user sends a recognized message (handled in the
|   webhook via resetFallbackState), which re-arms it to fire again on
|   their very next unrecognized message.
|
| NOTE: In-memory only — resets on server restart.
*/

const FALLBACK_RESET_WINDOW_MS = 1 * 60 * 60 * 1000; // 1 hour

const userFallbackState = new Map();
// senderId -> { lastFallbackSentAt: number|null }

function shouldSendFallback(senderId){

    const state = userFallbackState.get(senderId) || { lastFallbackSentAt: null };

    const now = Date.now();

    const neverSent = state.lastFallbackSentAt === null;

    const resetWindowPassed =
        state.lastFallbackSentAt !== null &&
        (now - state.lastFallbackSentAt) > FALLBACK_RESET_WINDOW_MS;

    const shouldSend = neverSent || resetWindowPassed;

    if(shouldSend){
        state.lastFallbackSentAt = now;
        userFallbackState.set(senderId, state);
    }

    return shouldSend;
}

// Called whenever a user sends a RECOGNIZED message, so the next time
// they send something unrecognized, the fallback fires immediately
// again instead of waiting out the reset window.
function resetFallbackState(senderId){
    userFallbackState.delete(senderId);
}


/*
|--------------------------------------------------------------------------
| REWARDS RECOGNITION (VERIFIED CUSTOMERS)
|--------------------------------------------------------------------------
| Once a customer's phone number is successfully matched to a Wix
| Loyalty account, we remember them permanently (until server restart)
| so every future "My Rewards" tap goes straight to their points —
| no need to re-type their number again.
|
| NOTE: In-memory only — resets on server restart. For real persistence
| across restarts/deploys, this Map would need to be backed by a file
| or database instead.
*/

const verifiedRewardsCustomers = new Map();
// senderId (PSID) -> { contactId, phone }

function getVerifiedRewardsCustomer(senderId){
    return verifiedRewardsCustomers.get(senderId) || null;
}

function setVerifiedRewardsCustomer(senderId, contactId, identifier){
    verifiedRewardsCustomers.set(senderId, { contactId, identifier });
}

function clearVerifiedRewardsCustomer(senderId){
    verifiedRewardsCustomers.delete(senderId);
}


/*
|--------------------------------------------------------------------------
| REWARDS IDENTIFIER COLLECTION STATE
|--------------------------------------------------------------------------
| When a customer taps "Rewards" for the first time, we ask for either
| the email or contact number they used to sign up so we can look up
| their Wix Loyalty account. This tracks who's currently expected to
| reply with an identifier next, so the following text message is
| treated as that identifier instead of running through the normal
| keyword engine.
|
| NOTE: In-memory only — resets on server restart.
*/

const REWARDS_IDENTIFIER_WAIT_MS = 10 * 60 * 1000; // 10 minutes

const awaitingRewardsIdentifier = new Map();
// senderId -> timestamp the prompt was sent

function setAwaitingRewardsIdentifier(senderId){
    awaitingRewardsIdentifier.set(senderId, Date.now());
}

function clearAwaitingRewardsIdentifier(senderId){
    awaitingRewardsIdentifier.delete(senderId);
}

function isAwaitingRewardsIdentifier(senderId){
    const askedAt = awaitingRewardsIdentifier.get(senderId);
    if(!askedAt) return false;

    if((Date.now() - askedAt) > REWARDS_IDENTIFIER_WAIT_MS){
        awaitingRewardsIdentifier.delete(senderId);
        return false;
    }

    return true;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Loose match for PH-style numbers: optional +, 7-15 digits, spaces/dashes allowed
const PHONE_PATTERN = /^[+]?[\d\s-]{7,15}$/;


/*
|--------------------------------------------------------------------------
| WIX CONTACTS + LOYALTY PROGRAM INTEGRATION
|--------------------------------------------------------------------------
| Looks up a customer's Wix Loyalty account by either email or phone:
|   - Email: uses the Loyalty "Search Accounts" API directly, which can
|     search by contact.email.
|   - Phone: Loyalty Search Accounts can't search by phone, so this is
|     a two-step lookup instead — find the Wix Contact whose
|     primaryInfo.phone matches (Contacts API), then fetch that
|     contact's Loyalty account by contact ID (Get Account By
|     Secondary ID).
|
| Requires WIX_API_KEY and WIX_SITE_ID in .env — see Wix's API Keys
| Manager (Account Settings) and the site dashboard URL (site ID
| appears after /dashboard/) to obtain these. The API key needs
| "Read Contacts (PII)" and "Read Loyalty" permissions.
*/

function wixHeaders(){
    return {
        "Content-Type":"application/json",
        "Authorization": process.env.WIX_API_KEY,
        "wix-site-id": process.env.WIX_SITE_ID
    };
}

// Returns { contactId, points } or null if no account is found.
async function getWixLoyaltyAccountByEmail(email){

    const response = await fetch(
        "https://www.wixapis.com/loyalty-accounts/v1/accounts/search",
        {
            method:"POST",
            headers: wixHeaders(),
            body:JSON.stringify({
                search:{
                    filter:{
                        "contact.email": { "$eq": email }
                    }
                }
            })
        }
    );

    const data = await response.json();

    console.log("🏆 Wix Loyalty API (search by email):");
    console.log(JSON.stringify(data));

    if(!response.ok){
        throw new Error(`Wix Loyalty API error: ${response.status} ${JSON.stringify(data)}`);
    }

    const account = data.accounts && data.accounts[0];

    if(!account) return null;

    return {
        contactId: account.contactId,
        points: account.points && typeof account.points.balance === "number"
            ? account.points.balance
            : 0
    };
}

async function getWixContactIdByPhone(phone){

    const response = await fetch(
        "https://www.wixapis.com/contacts/v4/contacts/query",
        {
            method:"POST",
            headers: wixHeaders(),
            body:JSON.stringify({
                query:{
                    filter:{
                        "primaryInfo.phone": { "$eq": phone }
                    }
                }
            })
        }
    );

    const data = await response.json();

    console.log("👤 Wix Contacts API:");
    console.log(JSON.stringify(data));

    if(!response.ok){
        throw new Error(`Wix Contacts API error: ${response.status} ${JSON.stringify(data)}`);
    }

    const contact = data.contacts && data.contacts[0];

    return contact ? contact.id : null;
}

async function getWixLoyaltyPointsByContactId(contactId){

    const response = await fetch(
        `https://www.wixapis.com/loyalty-accounts/v1/accounts/fetch-by?contactId=${encodeURIComponent(contactId)}`,
        {
            method:"GET",
            headers: wixHeaders()
        }
    );

    const data = await response.json();

    console.log("🏆 Wix Loyalty API (fetch by contact ID):");
    console.log(JSON.stringify(data));

    if(!response.ok){
        // A 404 here just means this contact has no loyalty account yet
        if(response.status === 404) return null;
        throw new Error(`Wix Loyalty API error: ${response.status} ${JSON.stringify(data)}`);
    }

    const account = data.account;

    if(!account) return null;

    return account.points && typeof account.points.balance === "number"
        ? account.points.balance
        : 0;
}

// Given whatever the customer typed, looks up their Wix Loyalty account
// via email or phone as appropriate. Returns { contactId, points } or
// null if nothing matched.
async function lookupWixLoyaltyAccount(identifier){
    if(EMAIL_PATTERN.test(identifier)){
        return getWixLoyaltyAccountByEmail(identifier);
    }

    const contactId = await getWixContactIdByPhone(identifier);
    if(!contactId) return null;

    const points = await getWixLoyaltyPointsByContactId(contactId);
    if(points === null) return null;

    return { contactId, points };
}

// Sends the rewards points message with a "Disconnect" quick reply
// attached, so a customer who linked the wrong email/number can undo it
// and re-enter their identifier.
async function sendRewardsPointsMessage(senderId, points, pageId){
    return callMessengerAPI({
        recipient:{ id:senderId },
        message:{
            text: buildRewardsPointsMessage(points),
            quick_replies:[
                {
                    content_type:"text",
                    title:"🔌 Disconnect",
                    payload:"DISCONNECT_REWARDS"
                }
            ]
        }
    }, getPageAccessToken(pageId));
}

// Kicks off the rewards flow: if this Messenger user is already a
// verified customer, show their points immediately. Otherwise asks
// for their email or phone number. Falls back to the static "coming
// soon" message if Wix credentials aren't set up yet.
async function startRewardsFlow(senderId, pageId){
    if(!process.env.WIX_API_KEY || !process.env.WIX_SITE_ID){
        console.log("⚠️ WIX_API_KEY / WIX_SITE_ID not set — falling back to static rewards message");
        await sendText(senderId, TEXTS.REWARDS, pageId);
        return;
    }

    const verified = getVerifiedRewardsCustomer(senderId);

    if(verified){
        try{
            const points = await getWixLoyaltyPointsByContactId(verified.contactId);

            if(points === null){
                await sendText(senderId, TEXTS.REWARDS_NOT_FOUND, pageId);
            }
            else{
                await sendRewardsPointsMessage(senderId, points, pageId);
            }
        }
        catch(error){
            console.error("❌ Wix Loyalty Error:", error);
            await sendText(senderId, TEXTS.REWARDS_ERROR, pageId);
        }
        return;
    }

    setAwaitingRewardsIdentifier(senderId);
    await sendText(senderId, TEXTS.REWARDS_ASK_IDENTIFIER, pageId);
}

// Handles the customer's reply once we're waiting on their email/phone.
async function handleRewardsIdentifierReply(senderId, messageText, pageId){

    const trimmed = messageText.trim();

    if(trimmed.toLowerCase() === "cancel"){
        clearAwaitingRewardsIdentifier(senderId);
        await sendText(senderId, TEXTS.REWARDS_CANCELLED, pageId);
        return;
    }

    const isEmail = EMAIL_PATTERN.test(trimmed);
    const isPhone = PHONE_PATTERN.test(trimmed);

    if(!isEmail && !isPhone){
        await sendText(senderId, TEXTS.REWARDS_INVALID_IDENTIFIER, pageId);
        return; // stay in the awaiting-identifier state, let them try again
    }

    clearAwaitingRewardsIdentifier(senderId);

    try{
        const result = await lookupWixLoyaltyAccount(trimmed);

        if(!result){
            await sendText(senderId, TEXTS.REWARDS_NOT_FOUND, pageId);
            return;
        }

        // Remember this customer permanently so future "My Rewards"
        // taps skip straight to their balance.
        setVerifiedRewardsCustomer(senderId, result.contactId, trimmed);

        await sendRewardsPointsMessage(senderId, result.points, pageId);
    }
    catch(error){
        console.error("❌ Wix Rewards Lookup Error:", error);
        await sendText(senderId, TEXTS.REWARDS_ERROR, pageId);
    }
}

// Handles the "Disconnect" quick reply on the rewards points message:
// forgets the verified customer and immediately re-prompts for their
// email/phone number so they can re-link with the correct one.
async function disconnectRewardsCustomer(senderId, pageId){
    clearVerifiedRewardsCustomer(senderId);
    clearAwaitingRewardsIdentifier(senderId); // just in case, reset any stale wait state

    await sendText(senderId, TEXTS.REWARDS_DISCONNECTED, pageId);
    await startRewardsFlow(senderId, pageId); // no longer verified, so this asks for the identifier again
}


/*
|--------------------------------------------------------------------------
| CONVERSATION ENGINE
|--------------------------------------------------------------------------
*/

function handleMessage(messageText){

    const text = messageText.toLowerCase();

    // Greeting
    if(
        text.includes("hello") ||
        text.includes("hi") ||
        text.includes("hey") ||
        text.includes("get started")
    ){
        return {
            type:"menu",
            text: TEXTS.GREETING,
            replies:[
                { title:"💅 Services & Promos", payload:"SERVICES" },
                { title:"📅 Book Appointment", payload:"BOOK_APPOINTMENT" },
                { title:"⭐ Rewards", payload:"REWARDS" },
                { title:"🕒 Store Hours", payload:"STORE_HOURS" },
                { title:"📍 Locations", payload:"LOCATIONS" }
            ]
        };
    }

    // Booking Keywords
    if(
        text.includes("book") ||
        text.includes("appointment") ||
        text.includes("schedule") ||
        text.includes("reserve")
    ){
        return { type:"booking" };
    }

    // Price Keywords
    if(
        text.includes("price") ||
        text.includes("cost") ||
        text.includes("service") || 
        text.includes("services") ||
        text.includes("Services") ||
        text.includes("Services") ||
        text.includes("SERVICE") ||
        text.includes("SERVICES") ||
        text.includes("rate") ||
        text.includes("magkano") ||
        text.includes("how much") ||
        /\bhm\b/.test(text) ||
        // Category-specific keywords — all route to the same
        // generic pricelist flow (branch menu → category menu)
        text.includes("hair") ||
        text.includes("nails") ||
        text.includes("nail") ||
        text.includes("manicure") ||
        text.includes("pedicure") ||
        text.includes("mani") ||
        text.includes("pedi") ||
        text.includes("gel polish") ||
        text.includes("nail art") ||
        text.includes("massage") ||
        text.includes("facial") ||
        text.includes("aesthetics") ||
        text.includes("slimming") ||
        text.includes("eyelash") ||
        text.includes("lash") ||
        text.includes("eyebrow") ||
        text.includes("brows") ||
        text.includes("balayage") ||
        text.includes("avail") ||
        text.includes("waxing")
    ){
        return { type:"services" };
    }

    // Promotions Keywords
    if(
        text.includes("promo") ||
        text.includes("promotion") ||
        text.includes("promotions") ||
        text.includes("deals") ||
        text.includes("discount") ||
        text.includes("sale")
    ){
        return { type:"promotions" };
    }

    // Location Keywords
    if(
        text.includes("location") ||
        text.includes("address") ||
        text.includes("landmark") ||
        text.includes("branch") ||
        /\bloc\b/.test(text)
    ){
        return {
            type:"text",
            text: TEXTS.LOCATION
        };
    }

    // Store Hours Keywords
    if(
        text.includes("hours") ||
        text.includes("open") ||
        text.includes("close") ||
        text.includes("closing") ||
        text.includes("opening") ||
        text.includes("anong oras") ||
        text.includes("bukas")
    ){
        return {
            type:"text",
            text: TEXTS.STORE_HOURS
        };
    }

    // Default (unrecognized) — rate-limited fallback, handled by caller
    return {
        type:"unrecognized",
        text: TEXTS.UNRECOGNIZED
    };
}


/*
|--------------------------------------------------------------------------
| MESSENGER API CORE
|--------------------------------------------------------------------------
*/

async function callMessengerAPI(body, pageAccessToken){

    if(!pageAccessToken){
        console.error("❌ Messenger Error: no page access token available for this send — is the Page configured in PAGES?");
        return;
    }

    try{
        const response = await fetch(
            `https://graph.facebook.com/v21.0/me/messages?access_token=${pageAccessToken}`,
            {
                method:"POST",
                headers:{ "Content-Type":"application/json" },
                body:JSON.stringify(body)
            }
        );

        const data = await response.json();

        console.log("📤 Messenger API:");
        console.log(data);

        return data;
    }
    catch(error){
        console.error("❌ Messenger Error:", error);
    }
}


/*
|--------------------------------------------------------------------------
| SEND TEXT MESSAGE
|--------------------------------------------------------------------------
*/

async function sendText(senderId, text, pageId){
    return callMessengerAPI({
        recipient:{ id:senderId },
        message:{ text:text }
    }, getPageAccessToken(pageId));
}


/*
|--------------------------------------------------------------------------
| SEND QUICK REPLIES
|--------------------------------------------------------------------------
*/

async function sendQuickReplies(senderId, text, replies, pageId){
    return callMessengerAPI({
        recipient:{ id:senderId },
        message:{
            text:text,
            quick_replies: replies.map(reply => ({
                content_type:"text",
                title:reply.title,
                payload:reply.payload
            }))
        }
    }, getPageAccessToken(pageId));
}


/*
|--------------------------------------------------------------------------
| SEND BRANCH SELECTION MENU
|--------------------------------------------------------------------------
| Asks the customer which branch's pricelist they want to see, as CTA
| buttons (button template) rather than quick replies. Their choice
| comes back as a postback with a BRANCH_<key> payload (e.g.
| BRANCH_LAWIS), which then drives sendServiceCategories() for that
| branch. NOTE: Messenger button templates support a max of 3 buttons —
| fine for now with 2 branches, but keep that ceiling in mind if a
| third branch is ever added.
*/

async function sendBranchMenu(senderId, pageId){
    return callMessengerAPI({
        recipient:{ id:senderId },
        message:{
            attachment:{
                type:"template",
                payload:{
                    template_type:"button",
                    text: TEXTS.BRANCH_PROMPT,
                    buttons: BRANCHES.map(branch => ({
                        type:"postback",
                        title: branch.title,
                        payload: `BRANCH_${branch.key}`
                    }))
                }
            }
        }
    }, getPageAccessToken(pageId));
}


/*
|--------------------------------------------------------------------------
| SEND SERVICE IMAGE
|--------------------------------------------------------------------------
| category must be one of the KEYS in SERVICE_IMAGES[branch] (e.g.
| "HAIR_MAKEUP"), not the URL itself. Sends the pricelist image, then
| immediately follows up with the booking button message. The "Check
| our Promotions" quick reply is attached to that final booking message
| (NOT the image) since Messenger clears quick replies as soon as a
| newer message is sent — attaching it to the last message in the
| sequence keeps it visible.
*/

async function sendServiceImage(senderId, branch, category, pageId){

    await callMessengerAPI({
        recipient:{ id:senderId },
        message:{
            attachment:{
                type:"image",
                payload:{
                    url:SERVICE_IMAGES[branch][category],
                    is_reusable:true
                }
            }
        }
    }, getPageAccessToken(pageId));

    return sendBookingButton(senderId, [
        {
            content_type:"text",
            title:"🏷️ Check our Promotions",
            payload:"PROMOTIONS"
        }
    ], pageId);
}


/*
|--------------------------------------------------------------------------
| SEND SERVICES & PROMOS MENU
|--------------------------------------------------------------------------
| Intermediate choice menu shown when "Services & Promos" is tapped
| (from the persistent menu or the greeting quick replies). Lets the
| customer pick between the pricelist categories or the promotions,
| each routing to their own existing flow.
*/

async function sendServicesPromosMenu(senderId, pageId){
    return sendQuickReplies(
        senderId,
        TEXTS.SERVICES_PROMOS_PROMPT,
        [
            { title:"🏷️ Our Pricelist", payload:"OUR_PRICELIST" },
            { title:"🎉 Current Promotions", payload:"PROMOTIONS" }
        ],
        pageId
    );
}


/*
|--------------------------------------------------------------------------
| SEND SERVICE CATEGORY MENU
|--------------------------------------------------------------------------
| Shows the pricelist category menu for a specific branch. Categories
| are filtered down to whichever ones actually exist in
| SERVICE_IMAGES[branch] — e.g. ML Quezon has no FACIAL entry, so
| "Facial & Slimming" simply won't appear as an option for that branch.
| Each button's payload encodes both the category AND the branch
| (e.g. "HAIR_MAKEUP__QUEZON") so the next tap doesn't need any extra
| stored state to know which branch's image to send.
*/

async function sendServiceCategories(senderId, branch, pageId){

    const availableCategories = SERVICE_CATEGORIES.filter(
        category => SERVICE_IMAGES[branch] && SERVICE_IMAGES[branch][category.key]
    );

    return sendQuickReplies(
        senderId,
        TEXTS.SERVICES_PROMPT,
        availableCategories.map(category => ({
            title: category.title,
            payload: `${category.key}__${branch}`
        })),
        pageId
    );
}


/*
|--------------------------------------------------------------------------
| SEND PROMOTIONS
|--------------------------------------------------------------------------
| Sends every promo image one after another, then a SINGLE closing
| message that combines the text + booking button together.
*/

async function sendPromotions(senderId, pageId){

    const pageAccessToken = getPageAccessToken(pageId);

    for(const url of PROMO_IMAGES){
        await callMessengerAPI({
            recipient:{ id:senderId },
            message:{
                attachment:{
                    type:"image",
                    payload:{
                        url:url,
                        is_reusable:true
                    }
                }
            }
        }, pageAccessToken);
    }

    // Single closing message: text + booking button together
    await callMessengerAPI({
        recipient:{ id:senderId },
        message:{
            attachment:{
                type:"template",
                payload:{
                    template_type:"button",
                    text: TEXTS.PROMO_CLOSING,
                    buttons:[
                        {
                            type:"web_url",
                            url:"https://www.modificasalonandspa.com/booknow",
                            title:"📅 Book Appointment"
                        }
                    ]
                }
            }
        }
    }, pageAccessToken);
}


/*
|--------------------------------------------------------------------------
| BOOKING BUTTON
|--------------------------------------------------------------------------
| quickReplies (optional) lets a caller attach quick replies to this
| message. Used by sendServiceImage() so the "Check our Promotions"
| quick reply survives as the final message in that flow, instead of
| being wiped out by a message sent right after it.
*/

async function sendBookingButton(senderId, quickReplies, pageId){

    const message = {
        attachment:{
            type:"template",
            payload:{
                template_type:"button",
                text: TEXTS.BOOKING_PROMPT,
                buttons:[
                    {
                        type:"web_url",
                        url:"https://www.modificasalonandspa.com/booknow",
                        title:"📅 Book Appointment"
                    }
                ]
            }
        }
    };

    if(quickReplies){
        message.quick_replies = quickReplies;
    }

    return callMessengerAPI({
        recipient:{ id:senderId },
        message
    }, getPageAccessToken(pageId));
}


/*
|--------------------------------------------------------------------------
| MESSENGER PROFILE (GREETING + GET STARTED + PERSISTENT MENU)
|--------------------------------------------------------------------------
| Configures the pre-chat greeting screen, the "Get Started" button new
| customers see on their very first visit (tapping it fires a postback
| with payload GET_STARTED — handled in handlePayload), and the
| persistent menu. Loops over every connected Page in PAGES so both
| branches get the same greeting/menu setup.
*/

async function setMessengerProfile(){

    if(PAGES.length === 0){
        console.warn("⚠️ Skipping Messenger profile setup — no pages configured");
        return;
    }

    for(const page of PAGES){
        try{
            const response = await fetch(
                `https://graph.facebook.com/v21.0/me/messenger_profile?access_token=${page.accessToken}`,
                {
                    method:"POST",
                    headers:{ "Content-Type":"application/json" },
                    body:JSON.stringify({
                        greeting:[
                            {
                                locale:"default",
                                text:"Welcome to Modifica Salon and Spa! 💇‍♀️ Tap Get Started to see our services, book an appointment, and more."
                            }
                        ],
                        get_started:{
                            payload:"GET_STARTED"
                        },
                        persistent_menu:[
                            {
                                locale:"default",
                                composer_input_disabled:false,
                                call_to_actions:[
                                    { type:"postback", title:"💅 Services & Promos", payload:"SERVICES" },
                                    { type:"web_url", title:"📅 Book Appointment", url:"https://www.modificasalonandspa.com/booknow" },
                                    { type:"postback", title:"⭐ My Rewards", payload:"REWARDS" },
                                    { type:"postback", title:"📍 Locations", payload:"LOCATIONS" }
                                ]
                            }
                        ]
                    })
                }
            );

            const data = await response.json();

            console.log(`📌 Messenger Profile Updated for ${page.key}:`);
            console.log(data);
        }
        catch(error){
            console.error(`❌ Messenger Profile Error for ${page.key}:`, error);
        }
    }
}


/*
|--------------------------------------------------------------------------
| HOME ROUTE
|--------------------------------------------------------------------------
*/

app.get("/", (req, res) => {
    res.send("🎉 Modifica Smart Assistant is running!");
});


/*
|--------------------------------------------------------------------------
| PRIVACY POLICY
|--------------------------------------------------------------------------
*/

app.get("/privacy-policy", (req, res) => {
    res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>Privacy Policy — Modifica Salon and Spa Messenger Bot</title>
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="font-family: -apple-system, sans-serif; max-width: 700px; margin: 40px auto; padding: 0 20px; line-height: 1.6; color: #222;">
            <h1>Privacy Policy</h1>
            <p><em>Last updated: August 2026</em></p>

            <p>This Privacy Policy explains how Modifica Salon and Spa ("we", "us", "our") collects, uses, and protects information when you interact with our Messenger bot ("the Bot") on Facebook Messenger.</p>

            <h2>Information We Collect</h2>
            <ul>
                <li>Your Facebook Page-Scoped ID (PSID), a unique identifier used to send you messages through Messenger.</li>
                <li>The content of messages you send to the Bot, including selections from menus and quick replies.</li>
                <li>If you use the Rewards feature, the email address or phone number you provide to look up your loyalty account.</li>
            </ul>

            <h2>How We Use Your Information</h2>
            <ul>
                <li>To respond to your messages and provide information about our services, promotions, and locations.</li>
                <li>To look up your loyalty rewards account and display your points balance, using our Wix Loyalty and Contacts records.</li>
                <li>To allow our staff to take over a conversation from the Bot when needed to assist you directly.</li>
            </ul>

            <h2>Data Sharing</h2>
            <p>We do not sell or share your information with third parties for marketing purposes. Information you provide is shared only with:</p>
            <ul>
                <li>Meta (Facebook), as the platform through which Messenger operates.</li>
                <li>Wix, our website and business management platform, to verify and retrieve your loyalty rewards account.</li>
            </ul>

            <h2>Data Retention</h2>
            <p>Certain identifiers (such as your PSID and linked rewards account) are retained to provide a continuous experience, such as remembering your rewards account for future visits. You may disconnect your linked rewards account at any time using the "Disconnect" option in the Bot.</p>

            <h2>Your Choices</h2>
            <p>You may stop interacting with the Bot at any time by blocking or unsubscribing from our Facebook Page. You can request removal of your data by contacting us using the details below.</p>

            <h2>Contact Us</h2>
            <p>If you have questions about this Privacy Policy or your data, please contact us at:</p>
            <p>📞 +63 915 627 3312<br>
            🌐 <a href="https://www.modificasalonandspa.com">modificasalonandspa.com</a></p>
        </body>
        </html>
    `);
});


/*
|--------------------------------------------------------------------------
| WEBHOOK VERIFICATION
|--------------------------------------------------------------------------
*/

app.get("/webhook", (req, res) => {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];

    if(
        mode === "subscribe" &&
        token === process.env.VERIFY_TOKEN
    ){
        console.log("✅ Webhook Verified!");
        return res.status(200).send(challenge);
    }

    console.log("❌ Verification Failed");
    res.sendStatus(403);
});


/*
|--------------------------------------------------------------------------
| WEBHOOK RECEIVER
|--------------------------------------------------------------------------
| Acknowledge Facebook immediately with 200, then process events
| asynchronously. This avoids Facebook timing out and re-sending
| the same event as a retry.
|
| Echo events (event.message.is_echo === true) represent messages sent
| FROM the Page. If the echoed text matches one of the bot's own known
| strings, it was the bot's own send — ignored as before. If it doesn't
| match, it's a human agent typing directly, which triggers hibernation
| for that specific customer (event.recipient.id, since in an echo the
| customer is the recipient, not the sender).
*/

app.post("/webhook", (req, res) => {

    res.sendStatus(200); // ack immediately, before any async work

    (async () => {

        const body = req.body;

        if(body.object !== "page") return;

        for(const entry of body.entry){

            if(!entry.messaging) continue;

            // The Facebook Page ID that actually received this event —
            // used to look up which Page's access token to reply with,
            // since multiple Pages can share this one webhook.
            const pageId = entry.id;

            for(const event of entry.messaging){

                console.log("📨 EVENT RECEIVED for page", pageId);

                // ECHO HANDLER — detect human agent takeover
                if(event.message && event.message.is_echo){

                    const customerId = event.recipient.id;

                    const echoedText =
                        event.message.text ||
                        (event.message.attachment &&
                         event.message.attachment.payload &&
                         event.message.attachment.payload.text);

                    console.log("🔍 ECHO DEBUG:", {
                        customerId,
                        echoedText,
                        matchesKnownBotText: echoedText ? isKnownBotText(echoedText) : null,
                        timestamp: new Date().toISOString()
                    });

                    if(echoedText && !isKnownBotText(echoedText)){
                        registerHumanMessage(customerId);
                    }

                    continue;
                }

                const senderId = event.sender.id;

                // If a human agent is currently handling this customer, stay silent
                if(isHibernating(senderId)){
                    console.log("😴 Bot hibernating for", senderId, "— skipping auto-reply");
                    continue;
                }

                // QUICK REPLY HANDLER
                if(event.message && event.message.quick_reply){
                    const payload = event.message.quick_reply.payload;

                    console.log("🔘 QUICK REPLY:", payload);

                    await handlePayload(senderId, payload, pageId);
                    continue;
                }

                // NORMAL TEXT MESSAGE
                if(event.message && event.message.text){
                    const messageText = event.message.text;

                    console.log("📩 USER:", messageText);

                    // If we just asked this customer for their rewards
                    // email/phone, treat this reply as that identifier
                    // instead of running it through the normal keyword engine.
                    if(isAwaitingRewardsIdentifier(senderId)){
                        await handleRewardsIdentifierReply(senderId, messageText, pageId);
                        continue;
                    }

                    const reply = handleMessage(messageText);

                    // A recognized message re-arms the fallback so the
                    // NEXT unrecognized message fires immediately again.
                    if(reply.type !== "unrecognized"){
                        resetFallbackState(senderId);
                    }

                    if(reply.type === "menu"){
                        await sendQuickReplies(senderId, reply.text, reply.replies, pageId);
                    }
                    else if(reply.type === "booking"){
                        await sendBookingButton(senderId, undefined, pageId);
                    }
                    else if(reply.type === "services"){
                        await sendBranchMenu(senderId, pageId);
                    }
                    else if(reply.type === "promotions"){
                        await sendPromotions(senderId, pageId);
                    }
                    else if(reply.type === "text"){
                        await sendText(senderId, reply.text, pageId);
                    }
                    else if(reply.type === "unrecognized"){
                        if(shouldSendFallback(senderId)){
                            await sendText(senderId, reply.text, pageId);
                        }
                        // else: stay silent, already replied to the first
                        // unrecognized message in this streak
                    }
                }

                // POSTBACK HANDLER
                if(event.postback){
                    const payload = event.postback.payload;

                    console.log("📌 POSTBACK:", payload);

                    await handlePayload(senderId, payload, pageId);
                }
            }
        }

    })().catch(err => console.error("❌ Webhook processing error:", err));

});


/*
|--------------------------------------------------------------------------
| PAYLOAD HANDLER
|--------------------------------------------------------------------------
*/

async function handlePayload(senderId, payload, pageId){

    console.log("📌 Handling Payload:", payload, "on page", pageId);

    // Category + branch payloads look like "HAIR_MAKEUP__LAWIS" or
    // "MASSAGE__QUEZON" — the double underscore separates the two.
    // Checked first since these are dynamic, not fixed strings.
    if(payload.includes("__")){
        const [category, branch] = payload.split("__");

        if(SERVICE_IMAGES[branch] && SERVICE_IMAGES[branch][category]){
            await sendServiceImage(senderId, branch, category, pageId);
            return;
        }
    }

    if(payload === "GET_STARTED"){
        await sendQuickReplies(senderId, TEXTS.GREETING, [
            { title:"💅 Services & Promos", payload:"SERVICES" },
            { title:"📅 Book Appointment", payload:"BOOK_APPOINTMENT" },
            { title:"⭐ Rewards", payload:"REWARDS" },
            { title:"🕒 Store Hours", payload:"STORE_HOURS" },
            { title:"📍 Locations", payload:"LOCATIONS" }
        ], pageId);
        return;
    }

    if(payload === "SERVICES"){
        await sendServicesPromosMenu(senderId, pageId);
        return;
    }

    if(payload === "OUR_PRICELIST"){
        await sendBranchMenu(senderId, pageId);
        return;
    }

    if(payload === "BRANCH_LAWIS"){
        await sendServiceCategories(senderId, "LAWIS", pageId);
        return;
    }

    if(payload === "BRANCH_QUEZON"){
        await sendServiceCategories(senderId, "QUEZON", pageId);
        return;
    }

    if(payload === "PROMOTIONS"){
        await sendPromotions(senderId, pageId);
        return;
    }

    if(payload === "BOOK_APPOINTMENT"){
        await sendBookingButton(senderId, undefined, pageId);
        return;
    }

    if(payload === "REWARDS"){
        await startRewardsFlow(senderId, pageId);
        return;
    }

    if(payload === "DISCONNECT_REWARDS"){
        await disconnectRewardsCustomer(senderId, pageId);
        return;
    }

    if(payload === "STORE_HOURS"){
        await sendText(senderId, TEXTS.STORE_HOURS, pageId);
        return;
    }

    if(payload === "LOCATIONS"){
        await sendText(senderId, TEXTS.LOCATION, pageId);
        return;
    }
}


app.listen(PORT, async () => {
    console.log(`🚀 Server running on port ${PORT}`);
    await setMessengerProfile();
});