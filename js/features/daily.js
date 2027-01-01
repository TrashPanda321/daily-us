// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — question of the day, "on this day", milestones, moods, themes.
import { QUESTIONS_TILL_DEC_17 } from "./old-questions.js";
import { html } from "./html.js";
import { hasArt } from "./look.js";

// ---------- question of the day ----------
export const QUESTIONS = [
  "Show me your view right now 👀", "Something that made you smile today 😊", "What you're eating today 🍽️",
  "Something that reminded you of me 💭", "Your outfit of the day 👕", "The best thing you saw today ✨",
  "Where you're sitting right now 🪑", "Something you'd love to share with me 🥰", "Your favorite thing in this room 🏠",
  "Something the color of my eyes 💙", "A selfie with your best face 🤪", "Something you'd want to do together 💞",
  "What the sky looks like 🌤️", "Something you'd buy me 🎁", "Your current mood as a photo 🎭",
  "The first thing you see when you look left ⬅️", "Something cozy 🧸", "Your hands doing something 🙌",
  "A spot you'd take me on a date 🌹", "Where you wish we were right now 🏝️", "Your drink of choice today ☕",
  "Something tiny 🔍", "Something that made you laugh 😂", "Your favorite moment of today 🌅",
  "Something you made 🎨", "A shadow 🌗", "Something soft ☁️", "Something that smells good 🌸",
  "Something you'd cook for me 🍝", "A reflection 🪞", "Something you want to show me in person 💕",
  "Your shoes today 👟", "Something green 🌿", "Something that feels like home 🏡", "A sign or a word you saw 🪧",
  "Something red, like my heart for you ❤️", "Your view from bed 🛏️", "Something sweet 🍬", "Something that's ours 💑",
  "A selfie blowing me a kiss 😘",
  "Your best smile, just for me 😁", "Something heart-shaped 💗", "A selfie with your sleepy face 😴",
  "Your favorite snack right now 🍿", "Something that would make me laugh 🤭", "What you're wearing to bed tonight 🌙",
  "Your hair today 💇", "Something that looks like a face 🙃", "A place we've been together 📍",
  "The last thing you bought 🛍️", "Your feet up, relaxing 🦶", "A cute animal you spotted 🐶",
  "Something that's your favorite color 🎨", "Where you'd take me tonight 🌃", "Something you're wearing that I gave you 🎀",
  "Your workspace today 💻", "Something that made today better 🌈", "The prettiest thing you saw today 🌼",
  "Something you'd put in our home 🛋️", "A selfie with something you love 🤳",
  // Dec 25: 300 more (360 in all; with 7 steps a day every one comes up once before any repeats)
  "Your coffee or tea this morning ☕", "The view out your window right now 🏠", "Something that made you think of us 💞", "Your lunch today 🍽️",
  "Your favorite mug ☕", "The sky at sunset 🌅", "Something you'd love to do with me this weekend 💑", "A selfie with your cutest pout 💋",
  "The comfiest spot you sat today 🛋️", "Something pink 💗", "Something blue like the sky 💙", "A flower you passed today 🌸",
  "Something that made you go \"aww\" 🥺", "Your socks today 🧦", "The street you're on 🗺️", "Your favorite corner of home 🏡",
  "Something you're grateful for today 💖", "A tree you love 🌳", "Your nails today 💖", "Something that sparkles ✨", "Your playlist right now 🎵",
  "A book or show you're into 📚", "The last text that made you smile 💬", "Something that smells like me 💭", "Your pillow 🛏️",
  "A selfie with your best wink 😜", "Your keys 🔑", "The car or ride you're in 🚗", "Something you'd wear on a date with me 🎀", "Your dinner tonight 🍝",
  "Your dessert, or the one you wish you had 🍰", "A cozy blanket 🧸", "Something that reminds you of our first date 🌹", "Your favorite thing you own 💝",
  "A cloud with a funny shape ☁️", "The moon tonight 🌙", "The stars, if you can see them 🌟", "Something yellow and happy 🌻",
  "A view you'd want to share with me 🏞️", "Something warm 🔥", "Something cold ❄️", "Your hand, as if I'm holding it 🙌", "Your smile right now 😁",
  "Your sleepy face this morning 😴", "Your getting-ready face 💇", "The mirror selfie of the day 🪞", "Your favorite drink 🥛",
  "Something you'd pack for a trip with me 🧳", "A place you'd want to travel with me ✈️", "A sign that made you laugh 🪧",
  "A door you walked through today 🏠", "Something round 🍪", "Something heart-shaped you found 💗", "Something you wrote 📝", "A doodle for me ✏️",
  "Your favorite candle 🕯️", "A plant 🌿", "Your favorite song lyric right now 🎶", "The thing on your mind right now 💭", "Something old 📸",
  "Something new 🎁", "Something borrowed 🎀", "Something that's soft and fluffy 🧸", "A dog you saw today 🐶", "A cat you saw today 🐱",
  "A bird, or anything with wings 🦋", "Something that made you hungry 🍕", "Your snack drawer 🍪", "Your fridge, honestly 🥛",
  "Something you cooked or want to cook 🍳", "A photo of your shadow 🌗", "Your best \"I miss you\" face 🥺", "A selfie with sunglasses 😎",
  "A selfie laughing 😂", "Your \"come here\" look 😘", "Something that's peaceful 🕊️", "Something that's loud 🎉", "Something you collect 🧩",
  "A game you'd want to play with me 🎮", "A movie we should watch together 🎬", "Your favorite hoodie 👕", "Your shoes by the door 👟",
  "Your desk right now 💻", "Something on your wall 🖼️", "A place that makes you calm 🏝️", "A puddle or a reflection 💧", "Something made of wood 🌳",
  "Something golden 👑", "Something that's your favorite scent 🌸", "Your favorite candy 🍬", "Your favorite fruit 🍎", "Something red 🌹",
  "Something purple 🦋", "Something orange 🧡", "Something green and growing 🍀", "Something that looks like love 💖", "Your view while you wait ⏳",
  "The clock right now 🕛", "Something you'd give me 💝", "Something that got you through today 💖", "Something that made today easy 🌈",
  "The road ahead 🗺️", "A bench you'd sit on with me 🪑", "Your favorite cozy outfit 🧣", "Something with a heart on it 💗", "A picnic spot 🧺",
  "A spot for our next date 📍", "Your best \"good morning\" 🌅", "Your best \"goodnight\" 🌙", "Your morning routine in one photo ☕",
  "Your evening routine in one photo 🕯️", "Something tiny and cute 🐥", "Something big 🏔️", "A building you like 🏙️",
  "Something that feels like summer 🏖️", "Something that feels like fall 🍂", "Something that feels like winter ⛄", "Something that feels like spring 🌷",
  "A cozy drink in your hands ☕", "Something you'd bring me if I were sick 🍜", "Something that makes you feel safe 🏠", "Your lips, just for me 💋",
  "Your eyes, just for me 👀", "Your favorite photo of us, on your screen 📱", "Something that would make me jealous 😤",
  "Something that would make me proud 👏", "Something you finished today ✅", "Something you're looking forward to 📅", "A countdown you're excited for ⏳",
  "Something that made you blush 😊", "Something you can't stop thinking about 💭", "A song you'd dance to with me 💃",
  "Your favorite spot to kiss me (pointing at it) 💋", "Your \"thinking of you\" face 🥰", "A silly face just for me 🤪", "Your favorite treat 🍦",
  "The best part of your day 🌟", "The weirdest thing you saw today 🙃", "Something that's ours alone 💑", "Something you'd frame 🖼️",
  "A spot you'd propose 💍", "Your dream house detail 🏡", "Something you made with your hands 🎨", "Your favorite room 🛋️", "Your favorite chair 🪑",
  "Something you'd put on our fridge 🍎", "Something that sounds good 🎹", "Your favorite outfit piece 👕", "Something sentimental 💌",
  "A gift I gave you 🎁", "A place we kissed 💋", "A place we'll go someday 🗺️", "A sunrise or sunset, any time 🌇", "Water: a lake, a pool, a glass 💧",
  "Something you saw on your walk 👟", "The weather out your window 🌦️", "Rain on the window 🌧️", "Snow, if you've got it 🌨️",
  "Sunshine on something ☀️", "Your favorite cozy socks 🧦", "A selfie with your hair down 💇", "A selfie with your hair up 🎀", "Your favorite jewelry 💍",
  "Your watch or bracelet 💍", "A selfie in good light 🤳", "Your car's view 🚗", "Something you'd say yes to ✅",
  "Something that made you think \"date night\" 🍷", "Something to toast to 🥂", "Something sweet you ate 🍫", "A cute mug or cup ☕",
  "Your bed, made or not 🛏️", "Your view from the couch 🛋️", "Something bright ✨", "Something dark 🌌", "Something sparkly at night 🎇",
  "A photo of where you'll sleep tonight 🌙", "What's in your hand right now 🙌", "What's next to you right now 👀",
  "What you'd show me if I were there 💞", "A photo that says \"wish you were here\" 💌", "A photo that says \"come home\" 🏡",
  "A photo that says \"I love you\" ❤️", "Your best kissy face 😘", "Your happiest face 😁", "Your coziest face 🥰", "Your most dramatic face 🎭",
  "Your proudest moment today 👑", "Something that made you dance 💃", "Something you learned today 📚", "Something you'd teach me 🎨",
  "A place you love in town 📍", "A shop window 🛍️", "Something on the menu you'd order for me 🍽️", "Your favorite takeout 🍔",
  "Something you'd share with me 🍕", "Something crunchy 🍿", "Something fresh 🍃", "Something you'd grow in our garden 🌻",
  "A butterfly, a bug, any little creature 🦋", "A sweet animal on your screen 🐻", "A pet you'd want us to have 🐶", "Something fuzzy 🐰",
  "Something shiny 🪙", "Something wrapped 🎁", "A present you'd wrap for me 🎀", "A card or note you kept 💌", "The last photo in your camera roll 📷",
  "Your lock screen 🔒", "The app you opened most today 📱", "Something from your childhood 🧸", "A place from your childhood 🏡",
  "Something that makes you feel young 🎈", "A thing that makes you laugh every time 🤭", "Something that matches your mood 🎭",
  "Something that matches my eyes 💙", "Something you'd name after me 💕", "Something that's \"so us\" 💑",
  "Your best attempt at a heart with your hands 💗", "A heart drawn on anything 💖", "Your initials and mine, anywhere 💘",
  "Something you'd put in a time capsule 📦", "Something you'd keep forever 💝", "A photo for our future selves 🌟", "Your favorite hat 👑",
  "Your coat or jacket 🧣", "An umbrella or rain boots ☔", "Something cozy to wear tonight 🧣", "A fireplace, candle or warm light 🕯️",
  "Fairy lights or string lights ✨", "Your holiday decor 🎄", "A celebration, big or small 🎊", "Balloons or something festive 🎈", "A cake or cookie 🎂",
  "Something homemade 🍪", "Something from your favorite cafe ☕", "A bakery treat 🍰", "Your grocery basket 🛍️", "Something you'd buy us for home 🛋️",
  "A plant you'd put in our home 🌿", "A view you'd wake up to with me 🌅", "Your favorite place to sit and think 🪑",
  "Your feet on the ground right now 👟", "Your shadow next to something 🌗", "Your hand on something soft 🧸",
  "Something that made you think of a song 🎶", "The best snack you had today 🍿", "The first thing you ate today 🍳", "The last thing you drank 🥛",
  "Something in a jar 🍬", "Something in a box 📦", "Something you found by chance 🍀", "Something lucky 🍀", "Something magical 🌈",
  "Something that looks like a painting 🎨", "A view worth a postcard 🏞️", "Something that makes you feel home with me 💞",
  "A selfie you'd send if I were away 🤳", "A selfie you'd send if I were next to you 🥰", "Your outfit, from the shoes up 👟",
  "Your \"on my way\" face 🚗", "Your \"can't wait to see you\" face 🥺", "Your weekend plans in one photo 📅", "Your favorite way to relax 🛋️",
  "A bath or shower vibe 🕯️", "Your favorite lotion or perfume 🌸", "Something you can't live without 💖", "A small win from today 🎉",
  "Something you're proud of this week 👏", "Something you're working on 💻", "A spot where you'd kiss me right now 💋",
  "Something that would make me smile 😊", "The prettiest color you saw today 🌈", "The view on your way home 🌇", "A moment you wanted to share 💌",
  "Something that says \"us\" to you 💑", "Something that would make a perfect date 🍷", "A snapshot of your happy place 🏝️",
  "Something you'd whisper to me 💋", "Something that's warm and fuzzy 🐻", "A flower you'd pick for me 💐", "Something that looks delicious 🍰",
  "Your favorite spot for a kiss in town 📍", "Something that made you feel loved today 💖", "A view from up high 🏔️",
  "Something that's simple and perfect 🌼", "Something you'd bring on our picnic 🧺", "Something you'd want to try with me 🎢",
  "A place for our next adventure 🗺️", "Your favorite night-time view 🌃", "Something that says \"cozy night in\" 🍿",
  "Something that would make a good gift for me 🎁", "A selfie with something blue 💙", "A selfie with something pink 💗", "Your favorite sweet treat 🍭",
  "Something that looks like a dream 🌌", "Something that feels like a hug 🧸", "A moment you want to remember 📸",
  "Something that would make us laugh together 😂", "Your heart, in a photo ❤️",
];

function dayNumber(day) {
  const [y, m, d] = day.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 864e5);
}

/** Same question for both of you on the same day. The list grew over time (40 till Dec 17, 2026, then 60 till Dec 25,
 * then all), and a day keeps the question it was asked with, so Memories shows the real one. */
export function questionFor(day, sky = null, when = null) {
  const list = day <= "2026-12-17" ? QUESTIONS_TILL_DEC_17 : day <= "2026-12-25" ? QUESTIONS.slice(0, 60) : QUESTIONS;
  const n = dayNumber(day), i = ((n * 7) % list.length + list.length) % list.length;
  if (day < "2026-12-31") return list[i]; // days before v345 keep the question they were asked with
  const holiday = holidayQuestion(day);
  if (holiday) return holiday;
  // From v345 a weather question only comes up when the sky matches for both of you ("it's not raining out"): else the next one
  for (let k = 0; k < list.length; k++) {
    const q = list[(i + k) % list.length], need = WEATHER_QUESTIONS[q], time = TIMED_QUESTIONS[q];
    if ((!need || sky?.has(need)) && (!time || fitsTime(time, day, when))) return q;
  }
  return list[i];
}

/** Questions that only fit some times (v346, his ask: "Something cozy to wear tonight ... kinda leaves the whole day open",
 * his pick "Match the time"): night and whole-day look-backs from 5 PM, morning 5-11 AM, luck and going out from noon,
 * holidays Nov 15 - Jan 6. Without a time (`when` null: Memories for a day with no photo) they're skipped. */
const T = (tag, qs) => qs.map((q) => [q, tag]);
export const TIMED_QUESTIONS = Object.fromEntries([
  ...T("night", ["What you're wearing to bed tonight 🌙", "Where you'd take me tonight 🌃", "Your dinner tonight 🍝", "The moon tonight 🌙",
    "The sky at sunset 🌅", "A photo of where you'll sleep tonight 🌙", "Something cozy to wear tonight 🧣", "Something sparkly at night 🎇",
    "Your best \"goodnight\" 🌙", "Your evening routine in one photo 🕯️", "Your favorite night-time view 🌃", "Something that says \"cozy night in\" 🍿",
    "The view on your way home 🌇"]),
  ...T("morning", ["Your coffee or tea this morning ☕", "Your sleepy face this morning 😴", "Your best \"good morning\" 🌅", "Your morning routine in one photo ☕"]),
  ...T("lookback", ["Something that made you smile today 😊", "The best thing you saw today ✨", "Your favorite moment of today 🌅",
    "Something that made today better 🌈", "The prettiest thing you saw today 🌼", "The comfiest spot you sat today 🛋️",
    "Something that got you through today 💖", "Something that made today easy 🌈", "Something you finished today ✅",
    "The weirdest thing you saw today 🙃", "Your proudest moment today 👑", "Something you learned today 📚", "The app you opened most today 📱",
    "The best snack you had today 🍿", "A small win from today 🎉", "The prettiest color you saw today 🌈", "Something that made you feel loved today 💖",
    "Something you're grateful for today 💖", "Your lunch today 🍽️"]),
  ...T("out", ["A dog you saw today 🐶", "A cat you saw today 🐱", "A flower you passed today 🌸", "A door you walked through today 🏠",
    "Something you saw on your walk 👟", "The car or ride you're in 🚗", "Your car's view 🚗", "A shop window 🛍️", "Your grocery basket 🛍️",
    "Something from your favorite cafe ☕", "A bakery treat 🍰", "A view from up high 🏔️"]),
  ...T("season", ["Your holiday decor 🎄", "Fairy lights or string lights ✨"]),
]);
/** The part of the day an hour is in: e evening (5 PM - 3 AM), m morning (5-11 AM), d day (11 AM - 5 PM), x the small hours. */
export const phaseOf = (hour) => (hour >= 17 || hour < 3 ? "e" : hour >= 5 && hour < 11 ? "m" : hour >= 11 ? "d" : "x");
function fitsTime(tag, day, when) {
  if (tag === "season") { const md = day.slice(5); return md >= "11-15" || md <= "01-06"; }
  if (!when) return false;
  const p = phaseOf(when.getHours());
  return tag === "morning" ? p === "m" : tag === "out" ? (p === "e" || (p === "d" && when.getHours() >= 12)) : p === "e";
}

/** Holiday questions (v355, his ask: "Add them", "it's New Year's Eve and didn't get a question"): during a holiday's
 * dates (the same as its theme: holidayWindows below) the question of the day is one of its own, and on the big day
 * itself one for that day. Christmas keeps the season questions (Nov 15 - Jan 6) with its own on the 24th and 25th.
 * Hanukkah has none yet. The same for both phones: it goes only by the day. */
const HOLIDAY_QUESTIONS = {
  newyear: ["Your favorite photo from this year ✨", "Something you want us to do next year 🎉", "A goal for the new year ⭐",
    "Something from this year you're proud of 👑", "The best thing we did this year 💖", "Something you're leaving behind this year 🍂",
    "Your view as the year wraps up 🌅"],
  valentine: ["Something red or pink 💕", "Something that reminds you of us 💖", "A sweet treat 🍰", "Something heart-shaped ❤️",
    "Flowers you'd pick for me 🌹", "The cutest thing you saw today 💕", "Something you love about us 💘"],
  stpatrick: ["Something green ☘️", "Something lucky 🍀", "A rainbow, or something colorful 🌈", "Something gold 🪙", "Your lucky charm 🍀",
    "The greenest thing you saw today ☘️", "Something that makes you feel lucky 🍀"],
  easter: ["Something pastel 🌷", "Spring flowers 🌸", "Something that feels like spring 🌷", "An egg, any kind 🥚", "A bunny, real or not 🐰",
    "Something blooming 🌸", "Your favorite spring color 🌷"],
  july4: ["Something red, white and blue ⭐", "A summer treat 🍦", "Your summer view ☀️", "Something for the cookout 🍽️", "Your summer outfit ☀️"],
  halloween: ["Something spooky 👻", "A pumpkin 🎃", "Fall leaves 🍂", "Something orange 🎃", "Your scary movie pick 🦇", "The spookiest house you passed 👻",
    "Your costume idea 🎃"],
  thanksgiving: ["Something you're thankful for 🦃", "Fall colors 🍁", "Something cozy for fall 🍂", "A pie or fall treat 🥧", "Something you're thankful for about us 💖",
    "Your favorite fall food 🥧", "The prettiest tree you saw today 🍁"],
};
/** The big days: [month-day or a function of the year, the questions]. */
const HOLIDAY_DAYS = [
  ["12-31", ["Your New Year's Eve outfit 🥂", "Where you're ringing in the new year 🎆", "Your New Year's Eve drink 🥂", "Where you'll be at midnight ✨",
    "Something sparkly for New Year's Eve 🎇", "Your New Year's Eve snacks 🍿"]],
  ["01-01", ["The first photo of the new year 🎆", "Your first meal of the new year 🍽️", "How you're starting the new year ✨", "Your New Year's Day view 🌅",
    "Your New Year's resolution in a photo ⭐"]],
  ["02-14", ["Your Valentine's Day outfit 💘", "What you'd give me for Valentine's Day 🎁", "Your Valentine's Day treat 🍰", "Something that says \"I love you\" 💖",
    "Your Valentine's Day view 🌹"]],
  ["03-17", ["Your St. Patrick's Day green ☘️", "Your lucky charm today 🍀", "Your St. Patrick's Day drink or treat 🥂"]],
  [(y) => easter(y), ["Your Easter outfit 🐣", "Your Easter basket or treat 🥚", "Your Easter table 🍽️"]],
  ["07-04", ["Your Fourth of July outfit ⭐", "Fireworks, or your spot to watch them 🎆", "Your Fourth of July food 🍽️"]],
  ["10-31", ["Your Halloween costume 🎃", "Your Halloween candy 👻", "The spookiest thing you saw today 🦇", "Your Halloween decor 🎃"]],
  [(y) => thanksgiving(y), ["Your Thanksgiving plate 🍽️", "Your Thanksgiving table 🦃", "Your Thanksgiving dessert 🥧", "Something you're thankful for about us 💖"]],
  ["12-24", ["Your Christmas Eve outfit 🎄", "The tree tonight 🎄", "Your Christmas Eve dinner 🍽️"]],
  ["12-25", ["Your Christmas morning 🎁", "Your favorite gift 🎁", "Your Christmas dinner 🍽️", "Your Christmas sweater or pajamas 🎄"]],
];
const keyOf = (d) => `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** The holiday question for a day ("YYYY-MM-DD"), or null on an ordinary day. */
export function holidayQuestion(day) {
  const [y, m, d] = day.split("-").map(Number), date = atDay(y, m, d), md = day.slice(5), n = dayNumber(day);
  const big = HOLIDAY_DAYS.find(([when]) => (typeof when === "function" ? keyOf(when(y)) : when) === md);
  if (big) return big[1][((n % big[1].length) + big[1].length) % big[1].length];
  const hit = holidayWindows(y).find(([id, a, b]) => HOLIDAY_QUESTIONS[id] && date >= a && date <= b);
  if (!hit) return null;
  const list = HOLIDAY_QUESTIONS[hit[0]];
  return list[((n % list.length) + list.length) % list.length];
}
/** Bumped when the rules for picking a day's question change, so a question already shown today is picked again (v355). */
export const QUESTION_RULES = 2;

/** Questions that only fit some weather: rain (a 50%+ chance or storms), snow, or sun in the daytime. */
export const WEATHER_QUESTIONS = { "An umbrella or rain boots ☔": "rain", "Rain on the window 🌧️": "rain",
  "Snow, if you've got it 🌨️": "snow", "Sunshine on something ☀️": "sun" };

/** The question a photo was posted with: saved on it (photos.question) from v320, worked out from its day before that. */
export const questionOf = (photo) => photo?.question || (photo?.day ? questionFor(photo.day) : "");

// ---------- on this day ----------
function shift(day, { months = 0, years = 0, days = 0 }) {
  const [y, m, d] = day.split("-").map(Number);
  const dt = new Date(y + years, m - 1 + months, d + days);
  if (months || years) { if (dt.getDate() !== d) return null; } // e.g. no Feb 30
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

/** Past days with photos, e.g. a week / month / year ago today. */
export function onThisDay(today, hasPhotos) {
  const out = [];
  for (const [label, delta] of [
    ["A year ago", { years: -1 }],
    ["6 months ago", { months: -6 }],
    ["A month ago", { days: -28 }], // v345, his ask: "make it say a month ago just use the 4weeks as the guide for it"
    ["A week ago", { days: -7 }]
  ]) {
    const day = shift(today, delta);
    if (day && hasPhotos(day)) out.push({ label, day });
  }
  return out;
}

// ---------- countdowns ----------
export function daysUntil(day, today) {
  return dayNumber(day) - dayNumber(today);
}

// ---------- milestones ----------
export function milestones(counts) {
  // what each kind counts, for the badge's page
  const how = { best: "Most days in a row you've both posted", together: "Days you've both posted", photos: "Photos and extras between you",
    voice: "Voice notes on your photos", trips: "Trips saved in Places", reactions: "Reactions and comments", notes: "Love notes between you",
    dayNotes: "Days with a \"What we did\" note", moods: "Moods you've checked in", letters: "Open-when letters written",
    bucket: "Bucket list things done together", games: "Daily game answers", holidays: "Holidays you both posted on",
    months: "Days since your first day together", pups: "Photos in the pups album" };
  const m = (id, icon, title, kind, goal) => ({ id, icon, title, kind, have: counts[kind] || 0, goal, got: (counts[kind] || 0) >= goal, how: how[kind] });
  return [
    m("first", "🌱", "First day together", "together", 1),
    m("s3", "🔥", "3-day streak", "best", 3),
    m("s7", "🔥", "One-week streak", "best", 7),
    m("s14", "⚡", "Two-week streak", "best", 14),
    m("s30", "🏅", "30-day streak", "best", 30),
    m("s100", "💯", "100-day streak", "best", 100),
    m("s365", "👑", "A whole year of streak", "best", 365),
    m("d10", "📅", "10 days together", "together", 10),
    m("d50", "🗓️", "50 days together", "together", 50),
    m("d100", "💞", "100 days together", "together", 100),
    m("d200", "💞", "200 days together", "together", 200),
    m("d365", "💍", "365 days together", "together", 365),
    m("m1", "📆", "One month since our first day", "months", 30),
    m("m6", "🌷", "Six months since our first day", "months", 182),
    m("y1", "🎂", "A year since our first day", "months", 365),
    m("p100", "📸", "100 photos", "photos", 100),
    m("p250", "📸", "250 photos", "photos", 250),
    m("p500", "🖼️", "500 photos", "photos", 500),
    m("p1000", "🏆", "1,000 photos", "photos", 1000),
    m("p2000", "🏆", "2,000 photos", "photos", 2000),
    m("voice", "🎙️", "First voice note", "voice", 1),
    m("voice10", "🎙️", "10 voice notes", "voice", 10),
    m("voice50", "🎙️", "50 voice notes", "voice", 50),
    m("trip", "✈️", "First trip", "trips", 1),
    m("trip5", "✈️", "5 trips", "trips", 5),
    m("react", "😍", "10 reactions", "reactions", 10),
    m("react100", "😍", "100 reactions", "reactions", 100),
    m("react500", "😍", "500 reactions", "reactions", 500),
    m("note1", "💌", "First love note", "notes", 1),
    m("note25", "💌", "25 love notes", "notes", 25),
    m("note100", "💌", "100 love notes", "notes", 100),
    m("did1", "📝", "First \"What we did\"", "dayNotes", 1),
    m("did30", "📝", "30 days of \"What we did\"", "dayNotes", 30),
    m("mood7", "😊", "7 mood check-ins", "moods", 7),
    m("mood100", "😊", "100 mood check-ins", "moods", 100),
    m("letter1", "✉️", "First open-when letter", "letters", 1),
    m("bucket1", "🪣", "First bucket list thing done", "bucket", 1),
    m("bucket10", "🪣", "10 bucket list things done", "bucket", 10),
    m("game10", "🎮", "10 game answers", "games", 10),
    m("game100", "🎮", "100 game answers", "games", 100),
    m("hol1", "🎉", "Our first holiday", "holidays", 1),
    m("hol5", "🎉", "5 holidays together", "holidays", 5),
    m("pups10", "🐶", "10 pup photos", "pups", 10),
  ];
}

/** The events' own medals (the spare x-… ones), counted from event photos only. */
export function eventMilestones(counts) {
  const how = { adventures: "Events with photos", photos: "Photos and videos from events", midnight: "Events that went past midnight",
    late: "Event photos taken after 2 am", home: "Event photos saved to home", reactions: "Reactions on event photos",
    winter: "Events in December, January or February", both: "Events you both added photos to" };
  const m = (id, icon, title, kind, goal) => ({ id, icon, title, kind, have: counts[kind] || 0, goal, got: (counts[kind] || 0) >= goal, how: how[kind] });
  return [
    m("x-balloons", "🎈", "Our first adventure", "adventures", 1),
    m("x-shooting-star", "🌠", "5 adventures", "adventures", 5),
    m("x-peak", "⛰️", "10 adventures", "adventures", 10),
    m("x-infinity", "♾️", "25 adventures", "adventures", 25),
    m("x-cheers", "🥂", "First event photo", "photos", 1),
    m("x-rainbow", "🌈", "50 event photos", "photos", 50),
    m("x-clover", "🍀", "100 event photos", "photos", 100),
    m("x-hourglass", "⏳", "Out past midnight", "midnight", 1),
    m("x-coffee", "☕", "The morning after", "late", 1),
    m("x-home", "🏠", "First photo saved to home", "home", 1),
    m("x-heart", "❤️", "25 reactions on event photos", "reactions", 25),
    m("x-snow", "❄️", "A winter adventure", "winter", 1),
    m("x-lock", "🔒", "Both of us there", "both", 1),
  ];
}

export function bestStreak(bothDays) {
  const sorted = [...bothDays].map(dayNumber).sort((a, b) => a - b);
  let best = 0, run = 0, prev = null;
  for (const n of sorted) { run = prev !== null && n === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = n; }
  return best;
}

// ---------- moods ----------
export const MOODS = ["😊", "🥰", "😂", "🤩", "😌", "😴", "🥲", "😤", "🤒", "🥳", "😎", "🤯"];

// ---------- themes ----------
export const THEMES = [
  { id: "rose", label: "Rose", swatch: "#f4577e" },
  { id: "lavender", label: "Lavender", swatch: "#8b6cf6" },
  { id: "ocean", label: "Ocean", swatch: "#2f8fd8" },
  { id: "sage", label: "Sage", swatch: "#4f9d69" },
  { id: "sunset", label: "Sunset", swatch: "#f2763b" },
  { id: "midnight", label: "Midnight", swatch: "#1f2340" },
  { id: "snowy", label: "Snowy", swatch: "#7fb8e6", icon: "❄️", fall: ["❄"] },
  // holidays: each has a little something drifting down the screen (or up, for hearts and fireworks)
  { id: "christmas", label: "Christmas", holiday: true, swatch: "#c8283c", icon: "🎄", fall: ["❄", "❄", "🎁", "⭐"] },
  { id: "hanukkah", label: "Hanukkah", holiday: true, swatch: "#2f62c8", icon: "🕎", fall: ["✨", "⭐", "✨"] },
  { id: "newyear", label: "New Year", holiday: true, swatch: "#d4a72c", bar: "#14121f", icon: "🎆", fall: ["✨", "🎉", "🥂", "✨"], up: true },
  { id: "valentine", label: "Valentine", holiday: true, swatch: "#e0245e", icon: "💘", fall: ["❤️", "💕", "💖", "🌹"], up: true },
  { id: "stpatrick", label: "St. Patrick", holiday: true, swatch: "#2e9e4f", icon: "☘️", fall: ["☘️", "🍀", "🪙"] },
  { id: "easter", label: "Easter", holiday: true, swatch: "#b48be0", icon: "🐣", fall: ["🌷", "🥚", "🌸", "🐰"] },
  { id: "july4", label: "July 4th", holiday: true, swatch: "#2b4fa8", icon: "🎆", fall: ["⭐", "🎆", "✨"], up: true },
  { id: "halloween", label: "Halloween", holiday: true, swatch: "#f07b1a", bar: "#16110d", icon: "🎃", fall: ["🦇", "🍂", "🎃", "👻"] },
  { id: "thanksgiving", label: "Thanksgiving", holiday: true, swatch: "#b5652a", icon: "🦃", fall: ["🍁", "🍂", "🍁"] },
];
export const THEME_KEY = "daily-us-theme";
export function currentTheme() { return localStorage.getItem(THEME_KEY) || "rose"; }

// ---------- switching to holiday themes by themselves ----------
// Off unless turned on in Settings. Each holiday can be left out, and picking a theme yourself
// during a holiday keeps yours until that holiday is over.
const AUTO_KEY = "daily-us-holiday-auto";      // "on" or missing
const SKIP_KEY = "daily-us-holiday-skip";      // holidays left out, e.g. ["hanukkah"]
const PAUSE_KEY = "daily-us-holiday-paused";   // "christmas-2026": picked your own this time
export const holidayAutoOn = () => localStorage.getItem(AUTO_KEY) === "on";
export function setHolidayAuto(on) {
  if (on) localStorage.setItem(AUTO_KEY, "on"); else localStorage.removeItem(AUTO_KEY);
  localStorage.removeItem(PAUSE_KEY);
}
export function skippedHolidays() { try { return JSON.parse(localStorage.getItem(SKIP_KEY)) || []; } catch { return []; } }
export function toggleHolidaySkip(id) {
  const skip = new Set(skippedHolidays());
  skip.has(id) ? skip.delete(id) : skip.add(id);
  localStorage.setItem(SKIP_KEY, JSON.stringify([...skip]));
}

const atDay = (y, m, d) => new Date(y, m - 1, d);
const addDays = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
function easter(y) { // Anonymous Gregorian method
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return atDay(y, month, day);
}
function thanksgiving(y) { const nov1 = atDay(y, 11, 1); return atDay(y, 11, 1 + ((4 - nov1.getDay() + 7) % 7) + 21); }
function hanukkah(y) { // starts the evening before 25 Kislev, which falls in late Nov or Dec
  try {
    const f = new Intl.DateTimeFormat("en-u-ca-hebrew", { month: "long", day: "numeric" });
    for (let d = atDay(y, 11, 20); d <= atDay(y, 12, 31); d = addDays(d, 1)) {
      const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
      if (p.month === "Kislev" && p.day === "25") return addDays(d, -1);
    }
  } catch {} // no Hebrew calendar on this phone
  return null;
}
/** Holiday windows for a year: [id, first day, last day]. Earlier entries win when two overlap. */
function holidayWindows(y) {
  const h = hanukkah(y), e = easter(y), t = thanksgiving(y);
  return [
    ["newyear", atDay(y - 1, 12, 27), atDay(y, 1, 2)],
    ["newyear", atDay(y, 12, 27), atDay(y + 1, 1, 2)],
    ...(h ? [["hanukkah", h, addDays(h, 8)]] : []),
    ["christmas", atDay(y, 12, 1), atDay(y, 12, 26)],
    ["valentine", atDay(y, 2, 7), atDay(y, 2, 14)],
    ["stpatrick", atDay(y, 3, 10), atDay(y, 3, 17)],
    ["easter", addDays(e, -7), addDays(e, 1)],
    ["july4", atDay(y, 7, 1), atDay(y, 7, 5)],
    ["halloween", atDay(y, 10, 24), atDay(y, 10, 31)],
    ["thanksgiving", addDays(t, -6), addDays(t, 1)],
  ];
}
/** The holiday on a date (or null), leaving out the ones in `skip`. Returns { id, start, end }. */
export function holidayOn(date = new Date(), skip = skippedHolidays()) {
  const day = atDay(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const hit = holidayWindows(day.getFullYear()).find(([id, a, b]) => !skip.includes(id) && day >= a && day <= b);
  return hit ? { id: hit[0], start: hit[1], end: hit[2] } : null;
}
/** Every holiday's next dates, for the list in Settings. */
export function upcomingHolidays(from = new Date()) {
  const today = atDay(from.getFullYear(), from.getMonth() + 1, from.getDate());
  const seen = new Map();
  for (const y of [today.getFullYear(), today.getFullYear() + 1]) {
    for (const [id, a, b] of holidayWindows(y)) if (b >= today && !seen.has(id)) seen.set(id, { id, start: a, end: b });
  }
  return HOLIDAY_ORDER.map((id) => seen.get(id)).filter(Boolean);
}
const HOLIDAY_ORDER = ["newyear", "valentine", "stpatrick", "easter", "july4", "halloween", "thanksgiving", "hanukkah", "christmas"];
const pauseTag = (h) => `${h.id}-${h.end.getFullYear()}-${h.end.getMonth()}`;
/** The holiday being shown right now, if the switch is on and you haven't picked your own this time. */
export function activeHoliday() {
  if (!holidayAutoOn()) return null;
  const h = holidayOn();
  return h && localStorage.getItem(PAUSE_KEY) !== pauseTag(h) ? h : null;
}
/** You picked a theme yourself: keep it for the rest of this holiday. */
export function pauseHoliday() { const h = holidayAutoOn() && holidayOn(); if (h) localStorage.setItem(PAUSE_KEY, pauseTag(h)); }
export const shownTheme = () => activeHoliday()?.id || currentTheme();

export function applyTheme(id = shownTheme()) {
  document.documentElement.dataset.theme = id;
  const meta = document.querySelector('meta[name="theme-color"]');
  const t = THEMES.find((x) => x.id === id) || THEMES[0];
  if (meta) meta.content = t.bar || t.swatch;
  // falling snow, hearts, leaves… for the themes that have them
  document.getElementById("snow")?.remove();
  if (t.fall && t.id === id) {
    const snow = document.createElement("div");
    snow.id = "snow"; snow.className = `fall-${t.id}${t.up ? " up" : ""}`; snow.setAttribute("aria-hidden", "true");
    if (!t.fall.every(hasArt)) snow.dataset.plain = ""; // painted only when every one of them has a picture, never half and half
    const n = t.fall.length > 1 ? 18 : 28; // emoji are busier than snowflakes, so fewer of them
    snow.innerHTML = Array.from({ length: n }, (_, i) =>
      html`<i style="left:${(i * 37) % 100}%;animation-delay:${-(i * 1.7) % 12}s;animation-duration:${
        9 + (i % 5) * 2}s;font-size:${(t.fall.length > 1 ? 12 : 10) + (i % 4) * 4}px">${t.fall[i % t.fall.length]}</i>`).joinHtml("");
    document.body.appendChild(snow);
  }
}
