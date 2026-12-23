// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Games played in rounds, any time (supabase/done/rounds.sql): Finish my sentence, This or that,
// Photo hunt (starts once you're both ready), Tic-tac-toe, Four in a row and Couple trivia.
// Hidden answers come from round_answers: your partner's only once you've answered that round too.
import { api, state } from "./state.js";
import { esc, fmtDay, friendlyError, partner, partnerName, toast } from "./helpers.js";
import { openOverlay } from "./compose.js";
import { preparePhoto } from "./media.js";
import { emojiArt, icon } from "../features/look.js";
import { html } from "../features/html.js";
import { setRows } from "./store.js";
import { board, boardTurn, moveFor } from "./boards.js";
const showSheet = (content) => openOverlay(content, { inPlace: true }); // each step updates the open sheet, no redraw

export const ROUND_GAMES = [
  ["sentence", "Finish my sentence", "💌"], ["thisthat", "This or that", "🤪"], ["hunt", "Photo hunt", "📸"],
  ["ttt", "Tic-tac-toe", "⭐"], ["four", "Four in a row", "💗"], ["trivia", "Couple trivia", "🧸"],
];
const NAME = Object.fromEntries(ROUND_GAMES.map(([k, n]) => [k, n]));

const STARTERS = [
  "The best day we ever had was…", "I knew I loved you when…", "If we won the lottery, the first thing we'd do is…",
  "You're the cutest when…", "In 10 years we'll be…", "The funniest thing you ever did was…", "Our dream house has…",
  "I can't wait until we…", "The first time I saw you I thought…", "Our perfect lazy Sunday is…",
  "If we were in a movie it would be called…", "You always make me laugh when…", "Our next adventure should be…",
  "If the pups could talk they'd say…", "I feel the most loved when you…", "The best meal we ever had was…",
  "Our song is…", "If we had a theme party it would be…", "The thing I'd never get tired of is…",
  "Our love story in three words is…", "The weirdest thing we both love is…", "If I could plan our day tomorrow, we'd…",
  "Something you do that nobody else knows about is…", "Our couple superpower is…",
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
  ["Love notes", "Voice notes"],   ["Good morning text", "Good night text"],   ["Surprise visit", "Planned date"],   ["You first", "Me first"],   ["Tacos", "Enchiladas"],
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
  ["Loud music", "Quiet drive"],   ["You drive", "I drive"],   ["Kittens", "Bunnies"],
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
const roundsOf = (kind) => R().rounds.filter((r) => r.kind === kind).sort((a, b) => a.created_at.localeCompare(b.created_at));
const latest = (kind) => roundsOf(kind).at(-1) || null;
const eventsOf = (id, kind) => R().events.filter((e) => e.round_id === id && (!kind || e.kind === kind)).sort((a, b) => a.created_at.localeCompare(b.created_at));
const answeredBy = (id, uid) => R().answered.some((a) => a.round_id === id && a.user_id === uid) || R().answers.some((a) => a.round_id === id && a.user_id === uid);
const answerOf = (id, uid) => R().answers.find((a) => a.round_id === id && a.user_id === uid)?.answer || null;
/** n This-or-that pairs neither of you has had lately: the ones in earlier rounds come back only once all the others have. */
function freshPairs(n) {
  const used = [];
  for (const r of roundsOf("thisthat").reverse()) for (const q of r.state?.qs || []) if (!used.includes(q)) used.push(q); // newest first
  const unused = pick(THISTHAT, THISTHAT.length).filter((q) => !used.includes(q) && !RETIRED.has(q));
  return [...unused, ...used.reverse().filter((q) => !RETIRED.has(q))].slice(0, n); // then the ones from longest ago
}
const pick = (list, n) => [...list.keys()].sort(() => Math.random() - 0.5).slice(0, n);

async function reload() {
  const got = await api.listRounds().catch(() => null);
  if (got) setRows("rounds", got);
}

async function step(fn, btn) {
  if (btn) btn.disabled = true;
  try { await fn(); await reload(); return true; } catch (e) { toast(friendlyError(e)); return false; }
  finally { if (btn) btn.disabled = false; } // the sheet now updates in place, so the button stays: it mustn't stay off
}

const head = (title) => html`<div class="sheet-head"><button class="link" data-action="games">${icon("back", "‹")} Back</button><b>${esc(title)}</b>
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
      : mine ? "Your move" : html`${esc(partnerName())}'s move`}</p>
    ${grid}
    ${b.over ? html`<button class="btn primary" data-action="round-new" data-kind="${kind}">Rematch</button>` : ""}
    ${logButton(kind)}
  </div>`);
}

/** The board's squares; `live` ones take taps. A finished one lights the winning row. */
function boardGrid(kind, b, live) {
  const win = (i) => (b.line.includes(i) ? " rd-win" : ""), over = b.winner ? " rd-over" : "";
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
let ttPicks = [];
/** A round's picks side by side (theirs blank if they never finished it), and how many matched. */
function ttResult(r, me, them) {
  const rows = r.state.qs.map((q, i) => {
    const [a, b] = THISTHAT[q] || ["", ""];
    const m = me?.picks[i], t = them?.picks[i], same = m != null && m === t;
    const say = (v) => (v == null ? "…" : esc(v ? b : a));
    return html`<div class="tt-row ${same ? "same" : ""}"><span>${say(m)}</span><i>${same ? emojiArt("💞") : "·"}</i><span>${say(t)}</span></div>`;
  }).joinHtml("");
  const same = me && them ? r.state.qs.filter((_, i) => me.picks[i] === them.picks[i]).length : 0;
  return html`${me && them ? html`<p class="gm-verdict">You matched ${same} of ${r.state.qs.length}</p>` : ""}
    <div class="tt-head"><b>You</b><b>${esc(partnerName())}</b></div>${rows}`;
}
/** Earlier rounds of a game, newest first (the one on screen isn't repeated here). */
const pastRounds = (kind) => roundsOf(kind).slice(0, -1).reverse();
const ttLogButton = () => logButton("thisthat");
/** "Past rounds" under a game, once there's an earlier round. */
function logButton(kind) {
  return pastRounds(kind).length
    ? html`<button class="link gm-log-btn" data-action="round-log" data-kind="${kind}">${emojiArt("📅")} Past rounds</button>` : "";
}
/** One earlier round: a line for the fold (how it went) and the round itself. */
function pastRound(kind, r) {
  const them = esc(partnerName()), me = answerOf(r.id, state.userId), t = answerOf(r.id, other());
  if (kind === "thisthat") {
    const same = me && t ? r.state.qs.filter((_, i) => me.picks[i] === t.picks[i]).length : null;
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
  const b = board(r); // ttt, four
  return [b.winner ? html`${whoName(b.winner)} won` : b.draw ? "A tie" : "Not finished", boardGrid(kind, b, false)];
}
export function showRoundLog(kind) {
  showSheet(html`<div class="sheet-head"><button class="link" data-action="round-open" data-kind="${kind}">${icon("back", "‹")} Back</button><b>Past rounds</b>
    <button class="link strong" data-action="close-overlay">Done</button></div>
    <div class="games rd gm-log">${pastRounds(kind).map((r) => {
      const [line, body] = pastRound(kind, r);
      return html`<details class="card gm-log-day"><summary><b>${esc(fmtDay(new Date(r.created_at).toLocaleDateString("en-CA")))}</b><span
        class="muted">${line}</span></summary>${body}</details>`;
    }).joinHtml("")}</div>`);
}
export const showThisThatLog = () => showRoundLog("thisthat");

function showThisThat() {
  const r = latest("thisthat");
  const me = r && answerOf(r.id, state.userId), them = r && answerOf(r.id, other());
  if (!r || (me && them)) {
    showSheet(html`${head(NAME.thisthat)}<div class="games rd">
      ${r ? ttResult(r, me, them) : html`<p class="muted">10 quick picks each. See how many you match.</p>`}
      <button class="btn primary" data-action="round-new" data-kind="thisthat">${r ? "Play again" : "Start"}</button>
      ${ttLogButton()}</div>`);
    return;
  }
  if (me) {
    showSheet(html`${head(NAME.thisthat)}<div class="games rd" data-round-live="thisthat"><p class="gm-verdict">Picked all 10!</p>
      <p class="muted gm-wait">Waiting for ${esc(partnerName())}. You'll get a notification.</p>
      ${ttResult(r, me, null)}${ttLogButton()}</div>`);
    return;
  }
  if (ttPicks.round !== r.id) { ttPicks = []; ttPicks.round = r.id; }
  const i = ttPicks.length;
  const [a, b] = THISTHAT[r.state.qs[i]] || ["", ""];
  showSheet(html`${head(NAME.thisthat)}<div class="games rd">
    <p class="rd-turn">${i + 1} / ${r.state.qs.length}</p>
    <div class="gm-ab"><button class="gm-choice" data-action="tt-pick" data-v="0"><b>${esc(a)}</b></button><span class="gm-or">or</span>
      <button class="gm-choice" data-action="tt-pick" data-v="1"><b>${esc(b)}</b></button></div></div>`);
}

export async function ttPick(el) {
  const r = latest("thisthat");
  if (!r || ttPicks.round !== r.id) return;
  ttPicks.push(Number(el.dataset.v));
  if (ttPicks.length < r.state.qs.length) { showThisThat(); return; }
  const picks = [...ttPicks];
  if (await step(async () => {
    await api.answerRound({ id: crypto.randomUUID(), round_id: r.id, answer: { picks } });
    if (answeredBy(r.id, other())) await api.finishRound(r.id);
  }, el)) showThisThat();
  else ttPicks.pop(); // try the last one again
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

// ---------- Couple trivia ----------
function trivia() {
  const all = roundsOf("trivia").reverse();
  const mark = (r) => eventsOf(r.id, "mark")[0]?.data || null;
  return { all, mark, forMe: all.filter((r) => r.started_by !== state.userId), byMe: all.filter((r) => r.started_by === state.userId) };
}

function showTrivia() {
  const t = trivia();
  const score = (rs) => rs.filter((r) => t.mark(r)?.right).length;
  const row = (r, mine) => {
    const q = esc(r.state.q || ""), m = t.mark(r);
    const theirAns = answerOf(r.id, mine ? other() : state.userId), writer = answerOf(r.id, r.started_by);
    if (mine) {
      if (!answeredBy(r.id, other())) return html`<div class="tv-row"><b>${q}</b><small>Answer: ${esc(writer?.text || "")}
        · waiting for ${esc(partnerName())}</small></div>`;
      if (!m) return html`<div class="tv-row"><b>${q}</b><small>Yours: ${esc(writer?.text || "")}</small><p>${esc(partnerName())}:
        “${esc(theirAns?.text || "")}”</p>
        <div class="row-btns"><button class="btn small" data-action="trivia-mark"
            data-id="${r.id}" data-right="1">${icon("check", "✓")} Right</button><button
            class="btn small" data-action="trivia-mark" data-id="${r.id}"
            data-right="0">${icon("close", "✕")} Wrong</button></div></div>`;
      return html`<div class="tv-row"><b>${q}</b><small>${esc(partnerName())}: “${esc(theirAns?.text || "")}” ${m.right ? "✅" : "❌"}</small></div>`;
    }
    if (!answeredBy(r.id, state.userId)) return html`<button class="tv-row tv-new"
        data-action="trivia-answer" data-id="${r.id}"><b>${q}</b><small>Tap to answer</small></button>`;
    return html`<div class="tv-row"><b>${q}</b><small>You: “${esc(theirAns?.text || "")}” ${m
      ? (m.right ? "✅" : html`❌ · it was “${esc(writer?.text || "")}”`)
      : html`· waiting for ${esc(partnerName())} to mark it`}</small></div>`;
  };
  showSheet(html`${head(NAME.trivia)}<div class="games rd" data-round-live="trivia">
    <button class="btn primary" data-action="trivia-write">${icon("pencil", "✏️")} Write a question for ${esc(partnerName())}</button>
    ${t.all.some((r) => t.mark(r))
      ? html`<div class="gm-score"><span>You <b>${score(t.forMe)}</b></span><span>${esc(partnerName())} <b>${score(t.byMe)}</b></span><small>right
        answers</small></div>`
      : ""}
    <h3 class="rd-h">For you</h3>${t.forMe.length ? t.forMe.slice(0, 20).map((r) => row(r, false)).joinHtml("") : html`<p class="muted">Nothing yet.</p>`}
    <h3 class="rd-h">You wrote</h3>${t.byMe.length ? t.byMe.slice(0, 20).map((r) => row(r, true)).joinHtml("") : html`<p class="muted">Nothing yet.</p>`}
  </div>`);
}

export function triviaWrite() {
  showSheet(html`${head(NAME.trivia)}<div class="games rd tv-form">
    <label><span>Question</span><input data-tv-q maxlength="200" placeholder="Where was our first date?"></label>
    <label><span>The answer</span><input data-tv-a maxlength="200" placeholder="Only you see this until they answer"></label>
    <button class="btn primary" data-action="trivia-save">Send it</button></div>`);
}

export async function triviaSave(btn) {
  const q = document.querySelector("[data-tv-q]")?.value.trim(), a = document.querySelector("[data-tv-a]")?.value.trim();
  if (!q || !a) { toast("Write the question and its answer"); return; }
  const id = crypto.randomUUID();
  if (await step(async () => {
    await api.startRound({ id, kind: "trivia", state: { q } });
    await api.answerRound({ id: crypto.randomUUID(), round_id: id, answer: { text: a } });
  }, btn)) { toast(`Sent to ${partnerName()} 🎮`); showTrivia(); }
}

export function triviaAnswer(id) {
  const r = R().rounds.find((x) => x.id === id);
  if (!r) return;
  showSheet(html`${head(NAME.trivia)}<div class="games rd tv-form" data-id="${r.id}"><h2>${esc(r.state.q || "")}</h2>
    <input data-tv-guess maxlength="200" placeholder="Your answer">
    <button class="btn primary" data-action="trivia-send">Answer</button></div>`);
}

export async function triviaSend(btn) {
  const id = document.querySelector(".tv-form")?.dataset.id, text = document.querySelector("[data-tv-guess]")?.value.trim();
  if (!id || !text) { toast("Type your answer"); return; }
  if (await step(() => api.answerRound({ id: crypto.randomUUID(), round_id: id, answer: { text } }), btn)) showTrivia();
}

export async function triviaMark(el) {
  const id = el.dataset.id;
  if (await step(async () => {
    await api.roundEvent({ id: crypto.randomUUID(), round_id: id, kind: "mark", data: { right: el.dataset.right === "1" } });
    await api.finishRound(id);
  }, el)) showTrivia();
}

// ---------- shared ----------
export function showRound(kind) {
  ({
    sentence: showSentence,
    thisthat: showThisThat,
    hunt: showHunt,
    ttt: () => showBoard("ttt"),
    four: () => showBoard("four"),
    trivia: showTrivia
  })[kind]?.();
}

export async function newRound(kind, btn) {
  const st = kind === "sentence"
    ? { s: pick(STARTERS, 1)[0] }
    : kind === "thisthat"
    ? { qs: freshPairs(10) }
    : kind === "hunt" ? { items: pick(HUNT, 5) } : {};
  // an unfinished one of the same game is closed first, so there's only ever one going
  const open = latest(kind);
  if (await step(async () => {
    if (open && !open.finished_at) await api.finishRound(open.id);
    await api.startRound({ id: crypto.randomUUID(), kind, state: st });
  }, btn)) showRound(kind);
}

/** What's waiting on you in each game: the Games button counts them. */
export function roundTurn(kind) {
  if (!other()) return false;
  if (kind === "trivia") {
    const t = trivia();
    return t.forMe.some((r) => !answeredBy(r.id, state.userId)) || t.byMe.some((r) => answeredBy(r.id, other()) && !t.mark(r));
  }
  const r = latest(kind);
  if (!r || r.finished_at) return false;
  if (kind === "sentence" || kind === "thisthat") return answeredBy(r.id, other()) && !answeredBy(r.id, state.userId);
  if (kind === "hunt") { const h = hunt(r); return !h.winner && h.themReady; }
  return boardTurn(kind);
}

export function roundStatus(kind) {
  if (roundTurn(kind)) return "Your turn";
  const r = latest(kind);
  if (!r) return {
    sentence: "Finish the same sentence",
    thisthat: "10 quick picks: do you match?",
    hunt: "Race to snap 5 things",
    ttt: "Three in a row",
    four: "Four in a row",
    trivia: "Questions about you two"
  }[kind];
  if (kind === "trivia") return "Write or answer a question";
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
  "round-new": (el) => { newRound(el.dataset.kind, el); },
  "board-move": (el) => { boardMove(el); },
  "sentence-send": (el) => { sendSentence(el); },
  "tt-pick": (el) => { ttPick(el); },
  "tt-log": () => { showThisThatLog(); },
  "round-log": (el) => { showRoundLog(el.dataset.kind); },
  "hunt-ready": (el) => { huntReady(el); },
  "trivia-write": () => { triviaWrite(); },
  "trivia-save": (el) => { triviaSave(el); },
  "trivia-answer": (el) => { triviaAnswer(el.dataset.id); },
  "trivia-send": (el) => { triviaSend(el); },
  "trivia-mark": (el) => { triviaMark(el); },
};
