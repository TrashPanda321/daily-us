// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Games played in rounds, any time (supabase/done/rounds.sql): Finish my sentence, This or that,
// Photo hunt (starts once you're both ready), Tic-tac-toe, Four in a row and Quick-fire (true or false, against the clock).
// Hidden answers come from round_answers: your partner's only once you've answered that round too.
import { api, state } from "./state.js";
import { esc, fmtDay, friendlyError, namesBoth, partner, partnerName, toast, whoText } from "./helpers.js";
import { openOverlay } from "./compose.js";
import { preparePhoto } from "./media.js";
import { emojiArt, icon } from "../features/look.js";
import { html } from "../features/html.js";
import { setRows } from "./store.js";
import { board, boardTurn, moveFor } from "./boards.js";
import { QUICK } from "./quick-statements.js";
import { NEWER_CARDS, needNewerCards } from "./fresh.js";
import { PAIRS, RETIRED as NAUGHTY_RETIRED, STATEMENTS, deckFor, heatName } from "./naughty-decks.js";
import { logged, reportError } from "./errors.js";
const showSheet = (content) => openOverlay(content, { inPlace: true }); // each step updates the open sheet, no redraw

export const ROUND_GAMES = [
  ["sentence", "Finish my sentence", "💌"], ["thisthat", "This or that", "🤪"], ["hunt", "Photo hunt", "📸"],
  ["ttt", "Tic-tac-toe", "⭐"], ["four", "Four in a row", "💗"], ["trivia", "Quick-fire", "⚡"],
];
const NAME = Object.fromEntries(ROUND_GAMES.map(([k, n]) => [k, n]));
// The naughty versions of This or that and Quick-fire (naughty.js) play as "n-thisthat" / "n-trivia": the same kind in
// the database, with the heat in state.naughty, and the cards from naughty-decks.js. They never mix with the plain ones.
const SPICY = "n-";
const baseOf = (kind) => kind.replace(/^n-/, "");
const spicy = (kind) => kind.startsWith(SPICY);
const nameOf = (kind) => (spicy(kind) ? `Naughty ${NAME[baseOf(kind)]}` : NAME[kind]);
/** A naughty round's deck; one this app doesn't know (a newer phone's) says so in the Problem log and gets the newest
 *  version (fresh.js); a card it doesn't have shows NEWER_CARDS meanwhile, never a blank. */
function deckOf(lists, r) {
  const list = lists[r.state.naughty];
  if (!list) { reportError("shown", `naughty round: no deck "${String(r.state.naughty).slice(0, 20)}" here`, "naughty deck"); needNewerCards(r.state.naughty); }
  return list || [];
}
/** One card's words, or NEWER_CARDS while a card this phone doesn't have is fetched with the newest version. */
const cardText = (list, i) => { const c = list[i]; if (c == null) { needNewerCards(`card ${i}`); return NEWER_CARDS; } return c; };
const pairsOf = (r) => (r.state?.naughty ? deckOf(PAIRS, r) : THISTHAT);
// One This or that card: a question (newer naughty cards have one) and its two answers. Cards whose answers name one of
// you write {me} (whoever is answering) and {them} (the other one); each phone shows your names. On those, the same
// answer is the opposite button on each phone, so a match is two different buttons (v337).
/** One card as `who` (the one answering; you by default) sees it, and whether its answers are the two of you. */
const pairOf = (r, q, who = state.userId) => {
  const got = pairsOf(r)[q];
  if (!got) { needNewerCards(`pair ${q}`); return { ask: NEWER_CARDS, a: "…", b: "…", mirror: false }; } // a newer phone's card
  const [ask, a, b] = got.length === 3 ? got : ["", got[0], got[1]];
  return { ask: whoText(ask, who), a: whoText(a, who), b: whoText(b, who), mirror: namesBoth(a, b) };
};
/** Whether two picks of a card agree: the same button, or on a card naming you two, the same person. */
const agree = (r, q, m, t) => m != null && t != null && (pairOf(r, q).mirror ? m !== t : m === t);
const matches = (r, me, t) => r.state.qs.filter((q, i) => agree(r, q, me.picks[i], t.picks[i])).length;
const statementsOf = (r) => (r.state?.naughty ? deckOf(STATEMENTS, r) : QUICK);

const STARTERS = [
  "The best day we ever had was…", "I knew I loved you when…", "If we won the lottery, the first thing we'd do is…",
  "You're the cutest when…", "In 10 years we'll be…", "The funniest thing you ever did was…", "Our dream house has…",
  "I can't wait until we…", "The first time I saw you I thought…", "Our perfect lazy Sunday is…",
  "If we were in a movie it would be called…", "You always make me laugh when…", "Our next adventure should be…",
  "If the pups could talk they'd say…", "I feel the most loved when you…", "The best meal we ever had was…",
  "Our song is…", "If we had a theme party it would be…", "The thing I'd never get tired of is…",
  "Our love story in three words is…", "The weirdest thing we both love is…", "If I could plan our day tomorrow, we'd…",
  "Something you do that nobody else knows about is…", "Our couple superpower is…",
  // Dec 25: 100 more (always added at the end: a round keeps the number of its starter)
  "The moment I fell for you was…", "My favorite thing about waking up next to you is…", "If I could relive one day with you, it would be…",
  "The song that makes me think of you is…", "You make me feel…", "The first thing I noticed about you was…", "Our first kiss felt like…",
  "The thing I love most about your smile is…", "If we had a whole day with no plans, I'd want to…", "The sweetest thing you've ever done for me is…",
  "I feel safest when…", "The best date we've had was…", "My favorite way you say my name is…", "One thing I'd never change about you is…",
  "When I'm away from you, I miss…", "The cutest habit you have is…", "Our love is like…", "The place I want to take you next is…",
  "I think about you most when…", "If I wrote you a love song, it would be called…", "The best hug you ever gave me was…",
  "Something I want to tell you more often is…", "You're my favorite because…", "The little thing you do that means the world is…",
  "My dream date with you would be…", "I knew you were the one when…", "Our perfect night in looks like…",
  "The most romantic thing we could do this year is…", "When we're old, I hope we still…", "The best gift you ever gave me was…",
  "If we had a theme song, it would be…", "The thing that makes us us is…", "I love it when you…", "The way you look at me makes me…",
  "My favorite memory of us laughing is…", "The first time you made me laugh was…", "I'm proud of you for…", "One adventure I want us to have is…",
  "The best part of my day is…", "If I could give you anything, it would be…", "The thing I'd thank you for today is…", "My favorite photo of us is…",
  "You always know how to…", "The best advice you've given me is…", "Something I've never told you is…", "Our perfect vacation would be…",
  "When I hear your voice, I…", "My favorite way to spend a Sunday with you is…", "The way you make me feel loved is…",
  "If our love story was a movie, the best scene would be…", "The silliest thing we've done together is…", "The thing I can't wait to do with you is…",
  "My heart skips when…", "You look the cutest when you…", "If I could freeze one moment with you, it would be…", "The cozy night I want with you is…",
  "The thing about you that surprised me most was…", "I'd travel anywhere with you, especially…", "The way you calm me down is…",
  "The way we make up is…", "Our home will always have…", "The meal I want to make for you is…", "The best surprise I could give you is…",
  "You make ordinary days feel…", "The tradition I want us to start is…", "When you hold my hand, I feel…",
  "My favorite thing to do on a rainy day with you is…", "If I could text you one thing right now, it would be…",
  "I fall for you again every time you…", "The one word that describes us is…", "Something I want us to learn together is…",
  "The thing I'd write on our wall is…", "If we had a holiday just for us, it would be…", "My favorite way to kiss you is…",
  "The way you take care of me makes me…", "The best thing about being yours is…", "The first thing I'll do when I see you next is…",
  "Our next big milestone will be…", "The promise I'd make you today is…", "The thing I want more of with you is…", "I smile every time I remember…",
  "The most beautiful you've ever looked was…", "If I could plan your perfect birthday, it would…", "The way I'd describe you to a stranger is…",
  "Our love language is…", "The one thing that always makes us laugh is…", "If we danced right now, the song would be…",
  "The thing I'd never get tired of hearing you say is…", "The best morning with you was…", "The best night with you was…",
  "I want to grow old with you because…", "The thing that makes me feel closest to you is…", "Our story in one sentence is…",
  "The thing I want to say thank you for is…", "If you were a season, you'd be…", "If you were a song, you'd be…",
  "The place that feels most like us is…", "The thing I love about your heart is…", "Tonight I wish we could…", "Forever with you means…",
];
const THISTHAT = [
  ["Coffee", "Tea"], ["Sunrise", "Sunset"], ["Beach", "Mountains"], ["Pizza", "Burgers"], ["Texting", "Calling"],
  ["Movies", "TV shows"], ["Sweet", "Salty"], ["Morning", "Night"], ["Cats", "Dogs"], ["Summer", "Winter"],
  ["Books", "Movies"], ["City", "Country"], ["Pancakes", "Waffles"], ["Rain", "Sun"], ["Hugs", "Kisses"],
  ["Fries", "Onion rings"], ["Cake", "Pie"], ["Stay in", "Go out"], ["Car", "Plane"], ["Chocolate", "Vanilla"],
  ["Sneakers", "Sandals"], ["Ketchup", "Mustard"], ["Spicy", "Mild"], ["Early bird", "Night owl"], ["Bath", "Shower"],
  ["Pool", "Ocean"], ["Cook", "Takeout"], ["Text", "Voice note"], ["Big party", "Small group"], ["Hoodie", "Sweater"],
  ["Breakfast", "Dinner"], ["Comedy", "Horror"], ["Board games", "Video games"], ["Road trip", "Flight"],
  ["Ice cream", "Cookies"], ["Pickles", "Olives"], ["Cuddle all night", "Room to sleep"], ["Fall", "Spring"],
  ["Tacos", "Burritos"], ["Candles", "Fairy lights"],

  // added later: always at the end, since a round keeps the numbers of its pairs
  ["Netflix", "YouTube"],   ["Hot chocolate", "Coffee"],   ["Snow day", "Beach day"],   ["Breakfast in bed", "Brunch out"],   ["Roller coaster", "Ferris wheel"],
  ["Camping", "Hotel"],   ["Sushi", "Pizza"],   ["Popcorn", "Candy"],   ["Window seat", "Aisle seat"],   ["Mountains at sunrise", "Beach at sunset"],
  ["Slow dance", "Party dance"],   ["Love letter", "Surprise gift"],   ["Movie night", "Game night"],   ["Cuddles", "Kisses"],   ["Morning walk", "Night drive"],
  ["Puppies", "Kittens"],   ["Thunderstorm", "Sunny day"],   ["Theme park", "Museum"],   ["Spontaneous", "Planned"],   ["Sing in the car", "Quiet ride"],
  ["Fancy dinner", "Picnic"],   ["Paris", "Tokyo"],   ["Lake", "River"],   ["Bubble bath", "Hot tub"],   ["Christmas", "Halloween"],
  ["Fireworks", "Stargazing"],   ["Big spoon", "Little spoon"],   ["Pajamas all day", "Dressed up"],   ["Burger", "Hot dog"],   ["Strawberries", "Cherries"],
  ["Cheesecake", "Brownies"],   ["Lemonade", "Iced tea"],   ["Mac and cheese", "Lasagna"],   ["Pancakes", "French toast"],   ["Donuts", "Muffins"],
  ["Chips", "Pretzels"],   ["Soda", "Juice"],   ["Wings", "Nuggets"],   ["Bowling", "Mini golf"],   ["Karaoke", "Trivia night"],
  ["Concert", "Comedy show"],   ["Zoo", "Aquarium"],   ["Hiking", "Biking"],   ["Sunglasses", "Hat"],   ["Socks on", "Socks off"],
  ["Fan on", "Fan off"],   ["Blanket hog", "Pillow hog"],   ["Early to bed", "Up all night"],   ["Text first", "Wait for them"],   ["Selfie", "Someone takes it"],
  ["Matching outfits", "No way"],   ["Rom-com", "Action movie"],   ["Cartoons", "Reality TV"],   ["Snowman", "Sandcastle"],   ["Rainbow", "Shooting star"],
  ["Moon", "Sun"],   ["Ocean waves", "Rain on the roof"],   ["Roses", "Sunflowers"],   ["Gold", "Silver"],   ["Pink", "Red"],
  ["Handwritten note", "Long text"],   ["Surprise party", "Quiet birthday"],   ["Road snacks", "Gas station food"],   ["Drive-thru", "Sit down"],   ["Cook together", "Order in"],
  ["Clean now", "Clean later"],   ["Plan the trip", "Wing it"],   ["Old songs", "New songs"],   ["Dance in the kitchen", "Dance in the rain"],   ["Board game", "Card game"],
  ["Puzzle", "Coloring book"],   ["Bigger house", "Better view"],   ["Farm", "Beach house"],   ["Snow cone", "Ice cream cone"],   ["Tickles", "Back rubs"],
  ["Forehead kiss", "Cheek kiss"],   ["Holding hands", "Arm around"],   ["Couch", "Bed"],
  ["Waterfall", "Hot spring"],   ["Hoodie", "Flannel"],   ["Mountain cabin", "Beach cottage"],   ["Cookies", "Cupcakes"],   ["Hot cocoa", "Apple cider"],
  ["Pasta", "Steak"],   ["Ketchup", "Ranch"],   ["Peanut butter", "Nutella"],   ["Bagel", "Croissant"],   ["Smoothie", "Milkshake"],
  ["Movie theater", "Drive-in"],   ["Horror movie", "Comedy"],   ["Disney", "Pixar"],   ["Podcast", "Playlist"],   ["Country music", "Pop music"],
  ["Slow songs", "Upbeat songs"],   ["Headphones", "Speakers"],   ["Photos", "Videos"],   ["Instagram", "TikTok"],   ["Morning cuddles", "Night cuddles"],
  ["Breakfast date", "Dinner date"],   ["Matching tattoos", "Matching rings"],   ["Love song", "Inside joke"],   ["Holding hands", "Linking arms"],   ["Nicknames", "Real names"],
  ["Say it", "Show it"],   ["Flowers", "Chocolates"],   ["Jewelry", "Experiences"],   ["Thunder", "Lightning"],   ["Fog", "Frost"],
  ["Sunrise hike", "Sunset picnic"],   ["Stars", "Northern lights"],   ["Italy", "Greece"],   ["New York", "Las Vegas"],   ["Hawaii", "Alaska"],
  ["Cruise", "All-inclusive"],   ["Tent", "Glamping"],   ["Lazy Sunday", "Busy Saturday"],   ["Nap", "Coffee"],   ["Messy bun", "Hair down"],
  ["Sneakers", "Boots"],   ["Jeans", "Sweatpants"],   ["Sweater weather", "Shorts weather"],   ["Long hair", "Short hair"],   ["Freckles", "Dimples"],
  ["Glasses", "Contacts"],   ["Wrapped gift", "Gift bag"],   ["Presents Christmas Eve", "Christmas morning"],   ["Real tree", "Fake tree"],   ["White lights", "Colored lights"],
  ["Gingerbread house", "Cookie decorating"],   ["Snowball fight", "Sledding"],   ["Pumpkin patch", "Apple picking"],
  ["Haunted house", "Hayride"],   ["Valentine's dinner out", "Valentine's at home"],
  ["New Year's kiss", "New Year's toast"],   ["Fruit", "Veggies"],   ["Crunchy", "Chewy"],   ["Hot food", "Cold food"],   ["Cook", "Bake"],
  ["Grill out", "Bake in"],   ["Bacon", "Sausage"],   ["Scrambled", "Over easy"],   ["Syrup", "Powdered sugar"],   ["Toast", "Biscuits"],
  ["Video game", "Board game night"],   ["Cards", "Dice"],   ["Win", "Play for fun"],   ["Teammates", "Rivals"],   ["Jigsaw", "Crossword"],
  ["Garden", "Pool"],   ["Big backyard", "Big kitchen"],   ["Fireplace", "Porch swing"],   ["Hammock", "Rocking chair"],   ["Lake house", "Ski lodge"],
  ["Dog walk", "Car ride"],   ["Bird watching", "Fishing"],   ["Paint together", "Bake together"],   ["Photo booth", "Polaroid"],   ["Scrapbook", "Photo album"],
  ["Love notes", "Voice notes"],   ["Good morning text", "Good night text"],   ["Surprise visit", "Planned date"],   ["{them} first", "{me} first"],   ["Tacos", "Enchiladas"],
  ["Chocolate chip", "Oatmeal raisin"],   ["Mashed potatoes", "Baked potato"],   ["Ice skating", "Roller skating"],   ["Hot sauce", "No sauce"],   ["Water park", "Beach"],
  ["Cotton candy", "Caramel apple"],   ["Long drive", "Long walk"],   ["Candlelit dinner", "Breakfast for dinner"],   ["Corny jokes", "Sarcasm"],   ["Sleep in", "Sunrise together"],
  ["Chapstick", "Lip gloss"],   ["Front seat", "Back seat"],   ["Drive", "Ride along"],   ["Vacation photos", "Vacation souvenirs"],   ["Ocean", "Pool party"],
  ["Sunrise drive", "Midnight drive"],   ["Pizza night", "Taco night"],   ["Ice cream truck", "Lemonade stand"],
  ["Front porch", "Back deck"],   ["Long kiss", "Lots of little kisses"],   ["Cuddle on the couch", "Cuddle in bed"],
  ["Morning person partner", "Night owl partner"],   ["Spa day", "Adventure day"],   ["Hot tub", "Pool"],
  ["Movie marathon", "Show marathon"],   ["Chocolate fountain", "Cheese board"],   ["Sweet tea", "Unsweet tea"],
  ["Iced coffee", "Hot coffee"],   ["Pumpkin pie", "Apple pie"],   ["Cherry pie", "Pecan pie"],
  ["Hot wings", "Mild wings"],   ["Thin crust", "Deep dish"],   ["Ranch", "Blue cheese"],
  ["Pepperoni", "Sausage"],   ["Shrimp", "Crab"],   ["Steak", "Lobster"],
  ["Sushi rolls", "Hibachi"],   ["Chinese takeout", "Pizza delivery"],   ["Grilled cheese", "Tomato soup"],
  ["Cinnamon rolls", "Donuts"],   ["Gummy bears", "Sour worms"],   ["Skittles", "M&Ms"],
  ["Kit Kat", "Reese's"],   ["Doritos", "Cheetos"],   ["Popsicle", "Ice cream sandwich"],
  ["Christmas lights", "Halloween decorations"],   ["Ugly sweater", "Matching pajamas"],   ["Stocking stuffers", "One big gift"],
  ["Elf", "Home Alone"],   ["Snow globe", "Ornament"],   ["Hot cocoa with marshmallows", "Hot cocoa with whipped cream"],
  ["Fourth of July", "New Year's Eve"],   ["Birthday cake", "Birthday pie"],   ["Surprise date", "Planned date night"],
  ["Breakfast in bed", "Dinner out"],   ["Tickle fight", "Pillow fight"],   ["Truth", "Dare"],
  ["Pictionary", "Charades"],   ["Uno", "Go Fish"],   ["Mario Kart", "Minecraft"],
  ["Zoo day", "Farm visit"],   ["Bowling alley", "Arcade"],   ["Escape room", "Haunted house"],
  ["Go-karts", "Bumper cars"],   ["Water slide", "Lazy river"],   ["Beach bonfire", "Backyard fire pit"],
  ["Seashells", "Sea glass"],   ["Kayak", "Paddle board"],   ["Fishing trip", "Boat ride"],
  ["Mountain view", "Ocean view"],   ["Florida", "California"],   ["Paris", "London"],
  ["Mexico", "Caribbean"],   ["Disneyland", "Disney World"],   ["Cabin trip", "Beach trip"],
  ["Train", "Plane"],   ["Window down", "AC on"],   ["Gas station snacks", "Drive-thru"],
  ["Loud music", "Quiet drive"],   ["{them} drives", "{me} drives"],   ["Kittens", "Bunnies"],
  ["Big dog", "Little dog"],   ["Golden retriever", "Husky"],   ["Parrot", "Fish tank"],
  ["Horse riding", "Pony ride"],   ["Love letter", "Love song"],   ["First date", "First kiss"],
  ["Saying it first", "Hearing it first"],   ["Morning texts", "Night calls"],   ["Inside jokes", "Pet names"],
  ["Wedding dress shopping", "Cake tasting"],   ["Honeymoon beach", "Honeymoon city"],   ["Big family", "Small family"],
  ["Boy first", "Girl first"],   ["Name picked early", "Name picked at birth"],   ["Clean room", "Messy room"],
  ["Make the bed", "Leave it"],   ["Dishes right away", "Dishes later"],   ["Laundry day", "Grocery day"],
  ["Vacuum", "Mop"],   ["Lake swim", "Ocean swim"],   ["Snow boots", "Rain boots"],
  ["Lightning bugs", "Shooting stars"],   ["Full moon", "New moon"],   ["Sunrise coffee", "Sunset wine"],
  // added to replace the retired ones below
  ["Crunchy peanut butter", "Smooth peanut butter"],   ["Cupcakes", "Donuts"],   ["Grilled cheese", "BLT"],
  ["Hammock", "Porch swing"],   ["Puzzle", "Crossword"],   ["Polaroids", "Phone pics"],
  ["Vinyl", "Streaming"],   ["Fuzzy socks", "Bare feet"],   ["Weighted blanket", "Light sheet"],
  ["Bookstore", "Record store"],   ["Museum", "Planetarium"],   ["Fortune cookie", "Lucky penny"],
  ["Rainbow", "Northern lights"],   ["Treehouse", "Blanket fort"],   ["Snowman", "Snow angel"],
  ["Sparklers", "Glow sticks"],   ["Love seat", "Recliner"],   ["Morning shower", "Night shower"],
  ["Lip balm", "Lotion"],   ["Corn dog", "Funnel cake"],   ["Root beer float", "Milkshake"],
  ["Peach", "Plum"],   ["Lighthouse", "Pier"],   ["Carousel", "Swings"],
  ["Snow globe", "Music box"],   ["Crayons", "Markers"],   ["Bike ride", "Scooter ride"],
  ["Sunflower field", "Lavender field"],   ["Mini fridge", "Snack drawer"],   ["Tulips", "Daisies"],
  ["Paper map", "GPS"],
];
// Kept so past rounds still read right, never picked again: the same as a "Would you rather" question, or as another pair here.
const RETIRED = new Set([0, 1, 8, 11, 12, 15, 24, 32, 42, 43, 48, 61, 64, 78, 80, 81, 82, 104, 129, 141, 152, 166, 217, 223, 226, 227, 255, 256, 288, 290, 295]);
const HUNT = [
  "Something red", "A heart shape", "A sign with a number", "Something that smells good", "Something soft",
  "Your shoes", "Something round", "A plant", "Something blue", "Your favorite snack", "Something that reminds you of me",
  "A reflection", "Something tiny", "Your funniest face", "The sky right now", "Something with stripes",
  "Something shiny", "Something you'd buy me", "Your cozy spot", "Something sweet", "An animal", "Something with wheels",
  "Your view right now", "Something yellow", "A cup or mug", "Something old", "Something that makes noise", "A shadow",
  "A letter of my name", "Something that makes you smile",
];

// ---------- the data ----------
const R = () => state.rounds;
const other = () => partner()?.user_id;
const roundsOf = (kind) => R().rounds.filter((r) => r.kind === baseOf(kind) && !!r.state?.naughty === spicy(kind)).sort((a, b) => a.created_at.localeCompare(b.created_at));
const latest = (kind) => roundsOf(kind).at(-1) || null;
const eventsOf = (id, kind) => R().events.filter((e) => e.round_id === id && (!kind || e.kind === kind)).sort((a, b) => a.created_at.localeCompare(b.created_at));
const answeredBy = (id, uid) => R().answered.some((a) => a.round_id === id && a.user_id === uid) || R().answers.some((a) => a.round_id === id && a.user_id === uid);
const answerOf = (id, uid) => R().answers.find((a) => a.round_id === id && a.user_id === uid)?.answer || null;
/** n picks from a game's list that neither of you has had lately: the ones in earlier rounds come back only once all
 *  the others have. key is where a round keeps its picks (state.qs, state.quick). */
function freshPicks(kind, key, list, n, skip = new Set(), heat = null) {
  const used = [];
  for (const r of roundsOf(kind).filter((x) => (x.state?.naughty || null) === heat).reverse()) for (const q of r.state?.[key] || []) if (!used.includes(q)) used.push(q); // newest first
  const unused = pick(list, list.length).filter((q) => !used.includes(q) && !skip.has(q));
  return [...unused, ...used.reverse().filter((q) => !skip.has(q))].slice(0, n); // then the ones from longest ago
}
const freshPairs = (n) => freshPicks("thisthat", "qs", THISTHAT, n, RETIRED);
const pick = (list, n) => [...list.keys()].sort(() => Math.random() - 0.5).slice(0, n);

async function reload() {
  const got = await api.listRounds().catch(logged("rounds: list rounds"));
  if (got) setRows("rounds", got);
}

async function step(fn, btn) {
  if (btn) btn.disabled = true;
  try { await fn(); await reload(); return true; } catch (e) { toast(friendlyError(e)); return false; }
  finally { if (btn) btn.disabled = false; } // the sheet now updates in place, so the button stays: it mustn't stay off
}

const head = (title, kind = "") => html`<div class="sheet-head"${spicy(kind) ? html` data-naughty` : ""}><button class="link"
    data-action="${spicy(kind) ? "naughty-home" : "games"}">${icon("back", "‹")} Back</button><b>${esc(title)}</b>
  <button class="link strong" data-action="close-overlay">Done</button></div>`;

// ---------- board games (the rules are in boards.js) ----------
const piece = (b, who) => (who === b.firstP ? icon("hearts", "💞") : icon("star", "⭐"));
const whoName = (uid) => (uid === state.userId ? "You" : esc(partnerName()));

function showBoard(kind) {
  const r = latest(kind);
  if (!r) {
    showSheet(html`${head(NAME[kind])}<div class="games rd" data-round-live="${kind}">
      <p class="muted">Take turns. ${kind === "ttt" ? "Three in a row wins." : "Drop a piece in a column; four in a row (any way) wins."}</p>
      <button class="btn primary" data-action="round-new" data-kind="${kind}">Start a game</button>${logButton(kind)}</div>`);
    return;
  }
  const b = board(r);
  const mine = b.next === state.userId && !b.over;
  // Every square is drawn the same way whoever's turn it is (boardMove checks the turn), so after
  // a move only the square that got a piece changes on screen; the rest of the board stays put.
  // A finished game keeps its board up, with the winning row lit, so you can see how it was won.
  const grid = boardGrid(kind, b, true);
  const second = b.firstP === state.userId ? other() : state.userId; // who plays second
  showSheet(html`${head(NAME[kind])}<div class="games rd" data-round-live="${kind}">
    <div class="rd-legend"><span>${piece(b, b.firstP)} ${whoName(b.firstP)}</span><span>${piece(b, second)} ${whoName(second)}</span></div>
    <p class="rd-turn">${b.over
      ? (b.winner
      ? html`${whoName(b.winner)} won! ${emojiArt("🎉")}`
      : "A tie!")
      : mine ? "Your move" : html`Waiting for ${esc(partnerName())}`}</p>
    ${grid}
    ${b.over ? html`<button class="btn primary" data-action="round-new" data-kind="${kind}">Rematch</button>` : ""}
    ${logButton(kind)}
  </div>`);
}

/** The board's squares; `live` ones take taps. A finished one lights the winning row. */
function boardGrid(kind, b, live) {
  const win = (i) => (b.line.includes(i) ? " rd-win" : "") + (i === b.last ? " rd-last" : ""), over = b.winner ? " rd-over" : "";
  const tap = (attrs) => (live ? attrs : html`disabled`);
  return kind === "ttt"
    ? html`<div class="rd-ttt${over}">${b.cells.map((c, i) => html`<button class="rd-cell${win(i)}" ${tap(html`data-action="board-move"
      data-i="${i}"`)}>${c ? piece(b, c) : ""}</button>`).joinHtml("")}</div>`
    : html`<div class="rd-four${over}">${b.cells.map((c, i) => html`<button class="rd-slot${win(i)}" ${tap(html`data-action="board-move"
      data-col="${i % 7}"`)}>${c ? piece(b, c) : ""}</button>`).joinHtml("")}</div>`;
}

export async function boardMove(el) {
  const kind = document.querySelector("[data-round-live]")?.dataset.roundLive;
  const r = latest(kind);
  if (!r) return;
  const mv = moveFor(r, Number(kind === "ttt" ? el.dataset.i : el.dataset.col)); // null: not your turn, taken, or the column is full
  if (!mv) return;
  if (await step(async () => {
    await api.roundEvent({ id: crypto.randomUUID(), round_id: r.id, kind: "move", data: mv.data });
    if (mv.over) await api.finishRound(r.id);
  }, el)) showRound(kind);
}

// ---------- Finish my sentence ----------
function showSentence() {
  const r = latest("sentence");
  const me = r && answerOf(r.id, state.userId), them = r && answerOf(r.id, other());
  if (!r || (me && them)) {
    showSheet(html`${head(NAME.sentence)}<div class="games rd">
      ${r ? html`<h2>${esc(STARTERS[r.state.s] || "")}</h2>
        <div class="gm-res"><b>You</b><span>${esc(me.text)}</span></div>
        <div class="gm-res"><b>${esc(partnerName())}</b><span>${esc(them.text)}</span></div>` : html`<p
            class="muted">You both finish the same sentence, then see each other's.</p>`}
      <button class="btn primary" data-action="round-new" data-kind="sentence">${r ? "Another one" : "Start"}</button>${logButton("sentence")}</div>`);
    return;
  }
  if (me) {
    showSheet(html`${head(NAME.sentence)}<div class="games rd" data-round-live="sentence"><h2>${esc(STARTERS[r.state.s] || "")}</h2>
      <div class="gm-res"><b>You</b><span>${esc(me.text)}</span></div>
      <p class="muted gm-wait">Waiting for ${esc(partnerName())}. You'll get a notification.</p></div>`);
    return;
  }
  showSheet(html`${head(NAME.sentence)}<div class="games rd">
    <h2>${esc(STARTERS[r.state.s] || "")}</h2>
    <textarea data-sentence rows="4" maxlength="500" placeholder="Finish it…"></textarea>
    <p class="muted small">${answeredBy(r.id, other())
      ? html`${esc(partnerName())} already answered. `
      : ""}You'll see each other's once you've both answered.</p>
    <button class="btn primary" data-action="sentence-send">Send</button></div>`);
}

export async function sendSentence(btn) {
  const r = latest("sentence");
  const text = document.querySelector("[data-sentence]")?.value.trim();
  if (!r || !text) { toast("Finish the sentence first"); return; }
  if (await step(async () => {
    await api.answerRound({ id: crypto.randomUUID(), round_id: r.id, answer: { text } });
    if (answeredBy(r.id, other())) await api.finishRound(r.id);
  }, btn)) showSentence();
}

// ---------- This or that ----------
let ttPicks = []; // this round's picks so far (ttPicks.at: the one on screen; going back keeps the later ones to change)
/** A round's picks side by side (theirs blank if they never finished it), and how many matched. */
function ttResult(r, me, them) {
  const rows = r.state.qs.map((q, i) => {
    const { ask } = pairOf(r, q), mine = pairOf(r, q, state.userId), theirs = pairOf(r, q, other()); // each pick in its picker's words
    const m = me?.picks[i], t = them?.picks[i], same = agree(r, q, m, t);
    const say = (v, p) => (v == null ? "…" : esc(v ? p.b : p.a));
    return html`${ask ? html`<p class="tt-ask">${esc(ask)}</p>` : ""}<div class="tt-row ${same ? "same" : ""}"><span>${say(m, mine)}</span><i>·</i><span>${say(t, theirs)}</span></div>`;
  }).joinHtml("");
  const same = me && them ? matches(r, me, them) : 0;
  return html`${me && them ? html`<p class="gm-verdict">You matched ${same} of ${r.state.qs.length}</p>` : ""}
    <div class="tt-head"><b>You</b><b>${esc(partnerName())}</b></div>${rows}`;
}
/** Earlier rounds of a game, newest first (the one on screen isn't repeated here). */
const pastRounds = (kind) => { const now = baseOf(kind) === "trivia" ? latestQuick(kind) : latest(kind); return roundsOf(kind).filter((r) => r !== now).reverse(); };
/** "Past rounds" under a game, once there's an earlier round. */
function logButton(kind) {
  return pastRounds(kind).length
    ? html`<button class="link gm-log-btn" data-action="round-log" data-kind="${kind}">${emojiArt("📅")} Past rounds</button>` : "";
}
/** Start (or Play again): for a naughty game, one button for each heat. */
function startButtons(kind, again) {
  if (!spicy(kind)) return html`<button class="btn primary" data-action="round-new" data-kind="${kind}">${again ? "Play again" : "Start"}</button>`;
  return html`<div class="nt-heats">${[["flirty", "😘"], ["steamy", "🔥"]].map(([h, e]) => html`<button class="btn ${h === "steamy" ? "primary" : ""}"
    data-action="round-new" data-kind="${kind}" data-heat="${h}">${emojiArt(e)} ${heatName(h)}</button>`).joinHtml("")}</div>
    <p class="muted small nt-18">Steamy is 18+${state.couple?.explicit ? ", in plain words" : ""}.</p>`;
}
/** One earlier round: a line for the fold (how it went) and the round itself. */
function pastRound(kind, r) {
  const them = esc(partnerName()), me = answerOf(r.id, state.userId), t = answerOf(r.id, other());
  kind = baseOf(kind);
  if (kind === "thisthat") {
    const same = me && t ? matches(r, me, t) : null;
    return [same != null ? html`Matched ${same} of ${r.state.qs.length}` : me ? html`${them} didn't finish` : "You didn't finish", ttResult(r, me, t)];
  }
  if (kind === "sentence") {
    return [me && t ? "You both answered" : me ? html`${them} didn't answer` : t ? "You didn't answer" : "Nobody answered",
      html`<h2>${esc(STARTERS[r.state.s] || "")}</h2><div class="gm-res"><b>You</b><span>${me ? esc(me.text) : "…"}</span></div>
        <div class="gm-res"><b>${them}</b><span>${t ? esc(t.text) : "…"}</span></div>`];
  }
  if (kind === "hunt") {
    const h = hunt(r);
    return [h.winner ? html`${whoName(h.winner)} won` : "Not finished",
      html`${r.state.items.map((it, n) => html`<div class="hn-row"><p>${esc(HUNT[it] || "")}</p><div class="hn-pair">
        ${[h.mine[n], h.theirs[n]].map((p) => (p ? html`<img alt="" data-path="${esc(p)}">` : html`<span class="hn-none">—</span>`)).joinHtml("")}</div></div>`).joinHtml("")}`];
  }
  if (kind === "trivia" && isQuick(r)) {
    const a = me && t ? qfScore(me.guess, t.mine) : null;
    return [a ? html`You got ${a.right} of ${r.state.quick.length}, ${them} ${qfScore(t.guess, me.mine).right}` : me ? html`${them} didn't play` : "You didn't play",
      qfResult(r, me, t)];
  }
  if (kind === "trivia") { // a Couple trivia question, from before Quick-fire
    const writer = answerOf(r.id, r.started_by), guesser = r.started_by === state.userId ? t : me, m = eventsOf(r.id, "mark")[0]?.data;
    return [m ? (m.right ? "Right" : "Wrong") : "Not marked", html`<div class="tv-row"><b>${esc(r.state.q || "")}</b><small>Answer: ${esc(writer?.text || "…")}</small>
      <small>Guess: ${esc(guesser?.text || "…")}</small></div>`];
  }
  const b = board(r); // ttt, four
  return [b.winner ? html`${whoName(b.winner)} won` : b.draw ? "A tie" : "Not finished", boardGrid(kind, b, false)];
}
export function showRoundLog(kind) {
  showSheet(html`<div class="sheet-head"${spicy(kind) ? html` data-naughty` : ""}><button class="link" data-action="round-open"
      data-kind="${kind}">${icon("back", "‹")} Back</button><b>Past rounds</b>
    <button class="link strong" data-action="close-overlay">Done</button></div>
    <div class="games rd gm-log">${pastRounds(kind).length ? "" : html`<p class="muted">Finished rounds will show here.</p>`}${pastRounds(kind).map((r) => {
      const [line, body] = pastRound(kind, r);
      return html`<details class="card gm-log-day"><summary><b>${esc(fmtDay(new Date(r.created_at).toLocaleDateString("en-CA")))}</b><span
        class="muted">${line}</span></summary>${body}</details>`;
    }).joinHtml("")}</div>`);
}
export const showThisThatLog = () => showRoundLog("thisthat");

function showThisThat(kind = "thisthat") {
  const r = latest(kind), title = nameOf(kind);
  const me = r && answerOf(r.id, state.userId), them = r && answerOf(r.id, other());
  if (!r || (me && them)) {
    showSheet(html`${head(title, kind)}<div class="games rd">
      ${r ? ttResult(r, me, them) : html`<p class="muted">10 quick picks each. See how many you match.</p>`}
      ${startButtons(kind, !!r)}
      ${logButton(kind)}</div>`);
    return;
  }
  if (me) {
    showSheet(html`${head(title, kind)}<div class="games rd" data-round-live="${kind}"><p class="gm-verdict">Picked all 10!</p>
      <p class="muted gm-wait">Waiting for ${esc(partnerName())}.${spicy(kind) ? "" : " You'll get a notification."}</p>
      ${ttResult(r, me, null)}${logButton(kind)}</div>`);
    return;
  }
  if (ttPicks.round !== r.id) { ttPicks = []; ttPicks.round = r.id; ttPicks.at = 0; }
  ttPicks.kind = kind;
  const i = ttPicks.at, was = ttPicks[i];
  const { ask, a, b } = pairOf(r, r.state.qs[i]);
  showSheet(html`${head(title, kind)}<div class="games rd">
    <p class="rd-turn tt-turn">${i ? html`<button class="tt-back" data-action="tt-back" aria-label="Back a question">${icon("back", "‹")}</button>` : ""}${i + 1} / ${r.state.qs.length}</p>
    ${ask ? html`<h2 class="qf-q tt-q">${esc(ask)}</h2>` : ""}<div class="gm-ab"><button class="gm-choice ${was === 0 ? "on" : ""}"
      data-action="tt-pick" data-v="0"><b>${esc(a)}</b></button><span class="gm-or">or</span>
      <button class="gm-choice ${was === 1 ? "on" : ""}" data-action="tt-pick" data-v="1"><b>${esc(b)}</b></button></div></div>`);
}

export async function ttPick(el) {
  const kind = ttPicks.kind || "thisthat", r = latest(kind);
  if (!r || ttPicks.round !== r.id) return;
  ttPicks[ttPicks.at] = Number(el.dataset.v);
  if (ttPicks.at + 1 < r.state.qs.length) { ttPicks.at++; showThisThat(kind); return; }
  const picks = ttPicks.slice(0, r.state.qs.length);
  await step(async () => {
    await api.answerRound({ id: crypto.randomUUID(), round_id: r.id, answer: { picks } });
    if (answeredBy(r.id, other())) await api.finishRound(r.id);
  }, el);
  showThisThat(kind); // sent: the results or the wait; not sent: the last one stays on screen (marked) to try again
}
/** Back a question, to change a pick you tapped by mistake (only while picking: the 10 go together at the end). */
function ttBack() {
  const kind = ttPicks.kind || "thisthat", r = latest(kind);
  if (!r || ttPicks.round !== r.id || !ttPicks.at) return;
  ttPicks.at--;
  showThisThat(kind);
}

// ---------- Photo hunt ----------
function hunt(r) {
  const ev = eventsOf(r.id);
  const ready = (uid) => ev.some((e) => e.kind === "ready" && e.user_id === uid);
  const found = (uid) => { const m = {}; ev.filter((e) => e.kind === "found" && e.user_id === uid).forEach((e) => { m[e.data.n] = e.data.path; }); return m; };
  const done = ev.find((e) => e.kind === "done");
  return { meReady: ready(state.userId), themReady: ready(other()), mine: found(state.userId), theirs: found(other()), winner: done?.user_id || null };
}

function showHunt() {
  const r = latest("hunt");
  const h = r && hunt(r);
  const readyText = (yes) => (yes ? html`ready ${icon("check", "✓")}` : "not yet");
  if (!r || h.winner) {
    showSheet(html`${head(NAME.hunt)}<div class="games rd" data-round-live="hunt">
      ${r ? html`<p class="gm-verdict">${whoName(h.winner)} found all 5 first! ${emojiArt("🎉")}</p>
        <div class="tt-head"><b>You</b><b>${esc(partnerName())}</b></div>
        ${r.state.items.map((it, n) => html`<div class="hn-row"><p>${esc(HUNT[it] || "")}</p><div class="hn-pair">
          ${[h.mine[n], h.theirs[n]].map((p) => (p
            ? html`<img alt="" data-path="${esc(p)}">`
            : html`<span class="hn-none">—</span>`)).joinHtml("")}</div></div>`).joinHtml("")}`
        : html`<p class="muted">You both get the same 5 things to find. It starts when you're both ready; first to snap all 5 wins.</p>`}
      <button class="btn primary" data-action="round-new" data-kind="hunt">${r ? "New hunt" : "Start a hunt"}</button>${logButton("hunt")}</div>`);
    return;
  }
  if (!h.meReady || !h.themReady) {
    showSheet(html`${head(NAME.hunt)}<div class="games rd" data-round-live="hunt">
      <div class="lt-big">${emojiArt("📸")}</div>
      <p class="rd-turn">5 things to find. They show when you're both ready.</p>
      <div class="hn-ready"><span>You: ${readyText(h.meReady)}</span><span>${esc(partnerName())}: ${readyText(h.themReady)}</span></div>
      ${h.meReady
        ? html`<p class="muted gm-wait">Waiting for ${esc(partnerName())}. You'll get a notification.</p>`
        : html`<button class="btn primary" data-action="hunt-ready">I'm ready</button>`}
    </div>`);
    return;
  }
  const mineN = Object.keys(h.mine).length, theirN = Object.keys(h.theirs).length;
  showSheet(html`${head(NAME.hunt)}<div class="games rd" data-round-live="hunt">
    <div class="hn-ready"><span>You ${mineN}/5</span><span>${esc(partnerName())} ${theirN}/5</span></div>
    ${r.state.items.map((it, n) => html`<label class="hn-item ${h.mine[n] ? "got" : ""}">
      ${h.mine[n] ? html`<img alt="" data-path="${esc(h.mine[n])}">` : html`<span class="hn-cam">${icon("camera", "📷")}</span>`}
      <b>${esc(HUNT[it] || "")}</b>${h.mine[n] ? html`<i>${icon("check", "✓")}</i>` : ""}
      <input class="file" type="file" accept="image/*" capture="environment" data-hunt-pic data-n="${n}"></label>`).joinHtml("")}
  </div>`);
}

export async function huntReady(btn) {
  const r = latest("hunt");
  if (r && await step(() => api.roundEvent({ id: crypto.randomUUID(), round_id: r.id, kind: "ready", data: {} }), btn)) showHunt();
}

export async function huntPic(input) {
  const file = input.files?.[0];
  const r = latest("hunt");
  if (!file || !r) return;
  const n = Number(input.dataset.n);
  toast("Adding your photo…", 60000);
  const ok = await step(async () => {
    const path = await api.uploadGamePhoto(await preparePhoto(file));
    await api.roundEvent({ id: crypto.randomUUID(), round_id: r.id, kind: "found", data: { n, path } });
    R().events.push({ id: "local", round_id: r.id, user_id: state.userId, kind: "found", data: { n, path }, created_at: new Date().toISOString() });
    const h = hunt(r);
    if (Object.keys(h.mine).length >= r.state.items.length && !h.winner) {
      await api.roundEvent({ id: crypto.randomUUID(), round_id: r.id, kind: "done", data: {} });
      await api.finishRound(r.id);
    }
  });
  if (ok) { toast("Got it ✓"); showHunt(); }
}

// ---------- Quick-fire ----------
// It plays in the "trivia" slot (rounds.sql allows that kind): the rounds before it were Couple trivia questions
// ({ q }), still shown in Past rounds. A round is { quick: [10 places in QUICK] }; each answer { mine, guess }:
// true / false for each, and null for a guess the clock ran out on.
const QF_SECS = 5;
const isQuick = (r) => Array.isArray(r?.state?.quick);
const latestQuick = (kind = "trivia") => roundsOf(kind).filter(isQuick).at(-1) || null;
let qf = { kind: "trivia", round: null, mine: [], guess: [], go: false, timer: 0, sending: false };
/** How many guesses were right, and the longest run of right ones. */
function qfScore(guess, truth) {
  let right = 0, run = 0, best = 0;
  guess.forEach((g, i) => { if (g != null && g === truth[i]) { right++; run++; best = Math.max(best, run); } else run = 0; });
  return { right, best };
}
/** Each statement with what you each said and guessed (theirs only once they've played). */
function qfResult(r, me, them) {
  const name = esc(partnerName()), tf = (v) => (v == null ? "no answer" : v ? "True" : "False");
  const mark = (g, truth) => (g != null && g === truth ? icon("check", "✓") : icon("close", "✗")); // painted, as in How well do you know me
  let top = "";
  if (me && them) {
    const a = qfScore(me.guess, them.mine), b = qfScore(them.guess, me.mine);
    top = html`<div class="gm-score"><span>You <b>${a.right}</b></span><span>${name} <b>${b.right}</b></span><small>right guesses of
      ${r.state.quick.length}</small></div><p class="gm-verdict">Best streak: you ${a.best}, ${name} ${b.best}</p>`;
  }
  // Side by side, like This or that: what each of you said, and under it whether the other guessed it.
  const rows = r.state.quick.map((q, i) => {
    return html`<div class="qf-row"><p>${esc(cardText(statementsOf(r), q))}</p><div class="tt-row qf-pair">
      <span><b>${tf(me?.mine[i])}</b>${them ? html`<small>${name} guessed ${tf(them.guess[i])} ${mark(them.guess[i], me?.mine[i])}</small>` : ""}</span><i>·</i>
      <span><b>${them ? tf(them.mine[i]) : "…"}</b><small>You guessed ${tf(me?.guess[i])}${them ? html` ${mark(me?.guess[i], them.mine[i])}` : ""}</small></span></div></div>`;
  }).joinHtml("");
  return html`${top}<div class="tt-head"><b>You</b><b>${name}</b></div>${rows}`;
}

function showQuick(kind = qf.kind) {
  const r = latestQuick(kind), name = esc(partnerName()), title = nameOf(kind), says = r ? statementsOf(r) : [];
  qf.kind = kind;
  const me = r && answerOf(r.id, state.userId), them = r && answerOf(r.id, other());
  clearTimeout(qf.timer);
  if (!r || (me && them)) {
    showSheet(html`${head(title, kind)}<div class="games rd" data-round-live="${kind}">
      ${r ? qfResult(r, me, them) : html`<p class="muted">10 statements. Mark each true or false about you, then guess how ${name} answered:
        ${QF_SECS} seconds each.</p>`}
      ${startButtons(kind, !!r)}${logButton(kind)}</div>`);
    return;
  }
  if (me) {
    showSheet(html`${head(title, kind)}<div class="games rd" data-round-live="${kind}"><p class="gm-verdict">Done!</p>
      <p class="muted gm-wait">Waiting for ${name}.${spicy(kind) ? "" : " You'll get a notification."}</p>${qfResult(r, me, null)}${logButton(kind)}</div>`);
    return;
  }
  if (qf.round !== r.id) qf = { kind, round: r.id, mine: [], guess: [], go: false, timer: 0, sending: false };
  const n = r.state.quick.length, tfButtons = (action) => html`<div class="qf-tf"><button class="gm-choice" data-action="${action}" data-v="1"><b>True</b></button>
    <button class="gm-choice" data-action="${action}" data-v="0"><b>False</b></button></div>`;
  if (qf.mine.length < n) {
    const i = qf.mine.length;
    showSheet(html`${head(title, kind)}<div class="games rd" data-qf="mine"><p class="rd-turn">About you · ${i + 1} / ${n}</p>
      <h2 class="qf-q">${esc(cardText(says, r.state.quick[i]))}</h2>${tfButtons("qf-mine")}</div>`);
    return;
  }
  if (!qf.go) {
    showSheet(html`${head(title, kind)}<div class="games rd" data-qf="ready"><p class="gm-verdict">${emojiArt("⚡")} Now guess how ${name} answered</p>
      <p class="muted">${QF_SECS} seconds each. Run out of time and it counts as wrong.</p>
      <button class="btn primary" data-action="qf-go">Go</button></div>`);
    return;
  }
  const i = qf.guess.length;
  showSheet(html`${head(title, kind)}<div class="games rd" data-qf="guess" data-i="${i}"><p class="rd-turn">Guess ${name} · ${i + 1} / ${n}</p>
    <div class="qf-clock"><i data-i="${i}"></i></div>
    <h2 class="qf-q">${esc(cardText(says, r.state.quick[i]))}</h2>${tfButtons("qf-guess")}</div>`);
  qf.timer = setTimeout(() => {
    // still on this statement (not closed, not already answered): time's up
    if (document.querySelector(`#overlay.open [data-qf=guess][data-i="${i}"]`) && qf.guess.length === i) qfGuess(null);
  }, QF_SECS * 1000);
}

function qfMine(el) {
  const r = latestQuick(qf.kind);
  if (!r || qf.round !== r.id) return;
  qf.mine.push(el.dataset.v === "1");
  showQuick();
}

async function qfGuess(el) {
  const r = latestQuick(qf.kind);
  // one guess per statement: a tap as the clock runs out (or while the answers are sending) is ignored
  if (!r || qf.round !== r.id || !qf.go || qf.sending) return;
  clearTimeout(qf.timer);
  qf.guess.push(el ? el.dataset.v === "1" : null);
  if (qf.guess.length < r.state.quick.length) { showQuick(); return; }
  const answer = { mine: [...qf.mine], guess: [...qf.guess] };
  qf.sending = true; // show it's on its way at once: saving and loading both of yours can take a few seconds
  showSheet(html`${head(nameOf(qf.kind), qf.kind)}<div class="games rd" data-qf="sending"><p class="gm-verdict">Sending your answers…</p></div>`);
  const sent = await step(async () => {
    await api.answerRound({ id: crypto.randomUUID(), round_id: r.id, answer });
    if (answeredBy(r.id, other())) await api.finishRound(r.id);
  });
  qf.sending = false;
  if (!sent) { qf.guess.pop(); toast("Didn't send: tap your last guess again"); }
  showQuick();
}

// ---------- shared ----------
export function showRound(kind) {
  // a naughty one opens only from a naughty screen (naughty.js), so never without the lock
  if (spicy(kind) && (!["thisthat", "trivia"].includes(baseOf(kind)) || !document.querySelector("#overlay.open [data-naughty]"))) return;
  ({
    sentence: showSentence,
    thisthat: () => showThisThat(kind),
    hunt: showHunt,
    ttt: () => showBoard("ttt"),
    four: () => showBoard("four"),
    trivia: () => showQuick(kind)
  })[baseOf(kind)]?.();
}

/** heat: "flirty" or "steamy", for a naughty game (Steamy plays the plain-words deck while that's on for the two of you;
 *  the round keeps the deck it started with, so a change mid-round doesn't change its cards). */
export async function newRound(kind, btn, heat = null) {
  const base = baseOf(kind), hot = spicy(kind) ? deckFor(heat === "steamy" ? "steamy" : "flirty", !!state.couple?.explicit) : null;
  const st = base === "sentence"
    ? { s: pick(STARTERS, 1)[0] }
    : base === "thisthat"
    ? (hot ? { naughty: hot, qs: freshPicks(kind, "qs", PAIRS[hot], 10, NAUGHTY_RETIRED.pairs[hot], hot) } : { qs: freshPairs(10) })
    : base === "hunt" ? { items: pick(HUNT, 5) }
    : base === "trivia" ? { ...(hot ? { naughty: hot } : {}), quick: freshPicks(kind, "quick", hot ? STATEMENTS[hot] : QUICK, 10,
    hot ? NAUGHTY_RETIRED.statements[hot] : new Set(), hot) } : {};
  // an unfinished one of the same game is closed first, so there's only ever one going
  const open = latest(kind);
  if (await step(async () => {
    if (open && !open.finished_at) await api.finishRound(open.id);
    await api.startRound({ id: crypto.randomUUID(), kind: base, state: st });
  }, btn)) showRound(kind);
}

/** What's waiting on you in each game: the Games button counts them (the plain games only: naughty ones never show there). */
export function roundTurn(kind) {
  if (!other()) return false;
  const base = baseOf(kind), r = base === "trivia" ? latestQuick(kind) : latest(kind);
  if (!r || r.finished_at) return false;
  if (base === "sentence" || base === "thisthat" || base === "trivia") return answeredBy(r.id, other()) && !answeredBy(r.id, state.userId);
  if (base === "hunt") { const h = hunt(r); return !h.winner && h.themReady; }
  return boardTurn(kind);
}

export function roundStatus(kind) {
  if (roundTurn(kind)) return "Your turn";
  const r = baseOf(kind) === "trivia" ? latestQuick(kind) : latest(kind);
  if (!r) return {
    sentence: "Finish the same sentence",
    thisthat: "10 quick picks: do you match?",
    hunt: "Race to snap 5 things",
    ttt: "Three in a row",
    four: "Four in a row",
    trivia: "True or false, against the clock"
  }[baseOf(kind)];
  return r.finished_at ? "Play again" : html`Waiting for ${esc(partnerName())}`;
}

/** When the other one moves while a game is open, show it (not while you're typing). */
export function refreshOpenRound() {
  const live = document.querySelector("#overlay.open [data-round-live]");
  if (live) showRound(live.dataset.roundLive);
}

// ---------- taps (data-action) ----------
export const actions = {
  "round-open": (el) => { showRound(el.dataset.kind); },
  "round-new": (el) => { newRound(el.dataset.kind, el, el.dataset.heat); },
  "board-move": (el) => { boardMove(el); },
  "sentence-send": (el) => { sendSentence(el); },
  "tt-pick": (el) => { ttPick(el); },
  "tt-back": () => { ttBack(); },
  "tt-log": () => { showThisThatLog(); },
  "round-log": (el) => { showRoundLog(el.dataset.kind); },
  "hunt-ready": (el) => { huntReady(el); },
  "qf-mine": (el) => { qfMine(el); },
  "qf-go": () => { qf.go = true; showQuick(); },
  "qf-guess": (el) => { qfGuess(el); },
};
