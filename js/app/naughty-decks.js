// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The naughty games' cards (naughty.js, rounds.js), in two heats: flirty and steamy. Suggestive, never graphic.
// Rounds keep the numbers of what they picked, so new cards only ever go at the end of a list.

export const HEATS = [["flirty", "Flirty", "😘"], ["steamy", "Steamy", "🔥"]];
export const heatName = (h) => HEATS.find(([k]) => k === h)?.[1] || "";

/** Spin the dice: an action and a spot. */
export const DICE = {
  flirty: {
    acts: ["Kiss", "Nibble", "Whisper into", "Blow softly on", "Trace a finger on", "Massage", "Nuzzle", "Kiss slowly"],
    spots: ["their lips", "their neck", "their ear", "their cheek", "their hand", "their shoulder", "their forehead", "their wrist"],
  },
  steamy: {
    acts: ["Kiss", "Lick", "Gently bite", "Massage", "Caress", "Breathe on", "Tease", "Kiss slowly"],
    spots: ["their neck", "their collarbone", "their lower back", "their stomach", "their inner thigh", "their hip", "their earlobe",
      "anywhere you like"],
  },
};

/** Tease timer: [challenge, seconds]. */
export const TIMER = {
  flirty: [
    ["Hold eye contact without laughing", 30], ["Slow dance, no music", 60], ["Kiss for 10 seconds straight", 10],
    ["Give a shoulder rub", 60], ["Whisper three things you love about them", 30], ["Kiss their neck softly", 20],
    ["Hug from behind and don't let go", 30], ["Trace a heart on their back", 15], ["Compliment them nonstop", 30],
    ["Hold hands and stare: first to look away loses", 30], ["Forehead kiss, then cheek kiss, then lips", 15],
    ["Play with their hair", 45], ["Sit in their lap", 60], ["Kiss every fingertip", 30],
  ],
  steamy: [
    ["Kiss their neck slowly", 30], ["Massage their back, shirt off", 90], ["Kiss everywhere except the lips", 45],
    ["Whisper what you want to do later", 20], ["Sit on their lap: they can't touch you", 60], ["Make out like it's the first time", 60],
    ["Take off one piece of their clothing", 30], ["Kiss along their collarbone", 30], ["Eyes closed: guess where they kiss you", 60],
    ["Touch them anywhere but where they want it", 60], ["Full-body massage", 120], ["Tell them your favorite thing about their body", 20],
    ["Kiss from the wrist up to the shoulder", 30], ["Hands behind your back while they kiss you", 45],
  ],
};

/** Naughty This or that: [this, that]. */
export const PAIRS = {
  flirty: [
    ["Cuddle", "Make out"], ["Morning kisses", "Goodnight kisses"], ["Hand on the knee", "Arm around the shoulders"],
    ["Flirty text", "Flirty voice note"], ["Slow dance", "Close cuddle"], ["Kiss in the rain", "Kiss under the stars"],
    ["Back scratch", "Head scratch"], ["Wear their hoodie", "Wear their shirt"], ["Butterfly kisses", "Nose kisses"],
    ["Tickle fight", "Pillow fight"], ["Surprise kiss", "Long kiss"], ["Dress-up date", "Pajama date"],
    ["Bubble bath together", "Shower together"], ["Massage", "Cuddle"], ["Wink", "Blow a kiss"],
    ["Neck kisses", "Ear whispers"], ["Love bite", "Gentle peck"], ["Couch cuddles", "Bed cuddles"],
    ["Compliments", "Kisses"], ["Matching pajamas", "No pajamas"], ["Kiss hello", "Kiss goodbye"],
    ["Playful", "Romantic"], ["Sit on their lap", "Lie on their chest"], ["Candlelit dinner", "Breakfast in bed"],
    // from here: a question and its two answers (the ones above are retired, kept only for old rounds)
    ["Best kind of kiss?", "Slow and soft", "Quick and playful"], ["Where do you want my hand?", "On your knee", "Around your waist"],
    ["Cuddling, you're the…", "Big spoon", "Little spoon"], ["How should I wake you up?", "With kisses", "With breakfast in bed"],
    ["Best date night?", "Dressed up", "In pajamas"], ["Text me something…", "Sweet", "Flirty"], ["Kiss me on the…", "Neck", "Forehead"],
    ["After a long day?", "A back rub", "A long cuddle"], ["What of mine do you steal?", "My hoodie", "My side of the bed"],
    ["Slow dance where?", "In the kitchen", "In the living room"], ["Compliment my…", "Looks", "Laugh"],
    ["Kisses when?", "First thing in the morning", "Last thing at night"], ["What gets you more?", "My voice", "My smile"],
    ["Together in the…", "Shower", "Bath"], ["Surprise me with…", "A kiss", "A love note"],
    ["On the couch, you want…", "Your head in my lap", "Your feet in my lap"],
    ["Out together?", "Hold hands", "My arm around you"], ["In bed, I should…", "Tickle you", "Tease you"],
    ["Movie night: we…", "Actually watch it", "Make out through it"], ["Best place to be kissed?", "Lips", "Neck"],
    ["Rainy day plan?", "Stay in bed", "Bath together"], ["Flirt with me by…", "Winking", "Whispering"],
    ["Say goodnight with…", "A long kiss", "A long hug"], ["You love me in…", "Your shirt", "Something dressy"],
  ],
  steamy: [
    ["Lights on", "Lights off"], ["Fast", "Slow"], ["Morning", "Night"], ["Lead", "Follow"], ["Bedroom", "Somewhere new"],
    ["Teasing", "Straight to it"], ["Quiet", "Loud"], ["Lingerie", "Nothing at all"], ["Blindfold", "Eyes open"],
    ["Massage oil", "Whipped cream"], ["Neck", "Ears"], ["Shower", "Bath"], ["Dirty talk", "Silent stares"],
    ["Spicy text", "Spicy photo"], ["In charge", "Taken care of"], ["Ice cube", "Feather"],
    ["Undress them", "Watch them undress"], ["Quickie", "All night"], ["Satin sheets", "Cozy blanket"],
    ["Strip tease", "Slow dance"], ["Silk tie", "Handcuffs"], ["Before dinner", "After dinner"], ["Biting", "Kissing"],
    ["Their scent", "Their voice"],
    // from here: a question and its two answers (the ones above are retired, kept only for old rounds)
    ["Lights?", "On", "Off"], ["Pace?", "Slow and teasing", "Fast and eager"], ["Best time?", "Morning", "Late night"],
    ["Who's in charge tonight?", "I am", "You are"], ["Where?", "The bedroom", "Somewhere new"], ["Start with…", "A massage", "A kiss"],
    ["You like it…", "Quiet", "Loud"], ["What should I wear?", "Lingerie", "Nothing at all"], ["A blindfold?", "Yes please", "Eyes open"],
    ["Massage with…", "Warm oil", "Just hands"], ["Kiss me on the…", "Neck", "Inner wrist"], ["Together in the…", "Shower", "Bath"],
    ["Tell me or show me?", "Tell me", "Show me"], ["Send me…", "A spicy text", "A spicy photo"],
    ["Tonight you want to…", "Take charge", "Be taken care of"], ["Tease me with…", "An ice cube", "A feather"],
    ["Undressing:", "I undress you", "You watch me undress"], ["Tonight:", "Quick", "All night"],
    ["Get me in the mood with…", "A slow dance", "A strip tease"], ["Tie my hands?", "Yes", "No, I want to touch"],
    ["When?", "Before dinner", "After dinner"], ["Bite or kiss?", "A little bite", "Soft kisses"], ["What gets you going?", "My scent", "My voice"],
    ["Afterwards?", "Cuddle", "Round two"],
  ],
};

/** Naughty Quick-fire: true or false about you. */
export const STATEMENTS = {
  flirty: [
    "I've daydreamed about kissing you at work.", "I check you out when you're not looking.", "I love when you wear my clothes.",
    "Your morning voice gets me.", "I've reread our texts just to smile.", "I want more forehead kisses.",
    "I've worn something just because you like it.", "I'd kiss you in public right now.", "I love when you play with my hair.",
    "I still get butterflies when you text me.", "I like being the little spoon.", "Your laugh is my favorite sound.",
    "I want a make-out session tonight.", "I like when you kiss my neck.", "I'd rather cuddle than go out tonight.",
    "I still get nervous before a big kiss.", "I'd let you pick my outfit for a date.", "I love surprise kisses.",
    "I've smelled your pillow when you're gone.", "Holding hands still gives me butterflies.", "I want to slow dance in the kitchen.",
    "A flirty text from you makes my day.", "I'd skip a party for a night in with you.", "I've thought about you in the shower.",
    // clearer wording of retired ones
    "Your sleepy morning voice is a turn-on.",
  ],
  steamy: [
    "I've had a dream about you this week.", "I like being in charge.", "I like when you take the lead.", "Lights on is better.",
    "I've thought about you naked today.", "I want to try something new together.", "Neck kisses are my weak spot.",
    "I like a little teasing first.", "I'd go for a quickie right now.", "Mornings are the best time.", "I like it when you whisper to me.",
    "I've picked my underwear thinking of you.", "Your hands drive me crazy.", "I'd try a blindfold.",
    "I want a whole night with no phones.", "I like leaving marks.", "I like it when you're a little bossy.",
    "I've wanted you in public and had to wait.", "A massage usually ends one way with me.", "I like hearing what you want.",
    "Showering together is a yes.", "I'd send you a spicy photo right now.", "Watching you get dressed gets me.",
    "I want you more now than when we met.",
    // clearer wording of retired ones
    "I had a spicy dream about you this week.", "I like the lights on.", "I'm more in the mood in the morning than at night.",
    "I like leaving a little love bite.", "A massage from you almost always turns into more.", "Watching you get dressed turns me on.",
  ],
};

/** Photo dares, answered with a photo. */
export const DARES = {
  flirty: [
    "Your best kissy face", "Your lips, up close", "Something you're wearing that I'd like", "A wink at the camera",
    "Your bedroom eyes", "The outfit for our next date", "Your collarbone", "Biting your lip", "You in something of mine",
    "Your best \"come here\" look", "Blow me a kiss", "Your hand where you want mine",
    "Show me where you want my hand",
  ],
  steamy: [
    "Your favorite underwear", "A peek of your shoulder, nothing more", "Something you want me to take off",
    "Your back, in the mirror", "Where you want to be kissed tonight", "Your \"you'd better come home\" look",
    "Fresh out of the shower (towel on)", "What you're wearing to bed tonight", "Lips, a little messy", "Your best tease",
    "Your favorite part of you", "Your thighs",
    "The part of you you like best", "Your best teasing look",
  ],
};

/** Cards that are no longer picked (worded better at the end of their list); kept so old rounds still read right. */
const upTo = (n) => [...Array(n).keys()];
export const RETIRED = {
  pairs: { flirty: new Set(upTo(24)), steamy: new Set(upTo(24)) },
  statements: { flirty: new Set([3]), steamy: new Set([0, 3, 9, 15, 18, 22]) },
  dares: { flirty: new Set([11]), steamy: new Set([9, 10]) },
};
/** A random card number that isn't retired (and isn't `not`, the one just shown, when there's a choice). */
export function freshCard(list, retired, not = -1) {
  const ok = [...list.keys()].filter((i) => !retired?.has(i));
  const pool = ok.length > 1 ? ok.filter((i) => i !== not) : ok;
  return pool[Math.floor(Math.random() * pool.length)] ?? 0;
}
