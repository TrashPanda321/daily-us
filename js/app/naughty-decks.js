// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The naughty games' cards (naughty.js, rounds.js), in two heats: flirty and steamy. Suggestive, never graphic.
// Rounds keep the numbers of what they picked, so new cards only ever go at the end of a list.

export const HEATS = [["flirty", "Flirty", "😘"], ["steamy", "Steamy", "🔥"]];
export const heatName = (h) => HEATS.find(([k]) => k === h)?.[1] || "";

/** Spin the dice: an action and a spot. */
export const DICE = {
  flirty: {
    acts: ["Kiss", "Nibble", "Tickle", "Whisper to", "Blow on", "Trace a finger on", "Massage", "Nuzzle"],
    spots: ["Lips", "Neck", "Ear", "Cheek", "Hand", "Shoulder", "Forehead", "Wrist"],
  },
  steamy: {
    acts: ["Kiss", "Lick", "Bite", "Massage", "Caress", "Breathe on", "Tease", "Kiss slowly"],
    spots: ["Neck", "Collarbone", "Lower back", "Stomach", "Thigh", "Hip", "Earlobe", "Your pick"],
  },
};

/** Tease timer: [challenge, seconds]. */
export const TIMER = {
  flirty: [
    ["Hold eye contact without laughing", 30], ["Slow dance, no music", 60], ["Kiss for 10 seconds straight", 10],
    ["Give a shoulder rub", 60], ["Whisper three things you love about them", 30], ["Kiss their neck", 20],
    ["Hug from behind and don't let go", 30], ["Trace a heart on their back", 15], ["Compliment them nonstop", 30],
    ["Hold hands and stare: first to look away loses", 30], ["Forehead kiss, then cheek kiss, then lips", 15],
    ["Play with their hair", 45], ["Sit in their lap", 60], ["Kiss every fingertip", 30],
  ],
  steamy: [
    ["Kiss their neck slowly", 30], ["Massage their back, shirt off", 90], ["Kiss everywhere except the lips", 45],
    ["Whisper what you want to do later", 20], ["Sit on their lap and don't move", 60], ["Make out like it's the first time", 60],
    ["Take off one piece of their clothing", 30], ["Kiss along their collarbone", 30], ["Eyes closed: guess where they kiss you", 60],
    ["Touch anywhere but where they want", 60], ["Full-body massage", 120], ["Tell them your favorite thing about their body", 20],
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
  ],
  steamy: [
    ["Lights on", "Lights off"], ["Fast", "Slow"], ["Morning", "Night"], ["Lead", "Follow"], ["Bedroom", "Somewhere new"],
    ["Teasing", "Straight to it"], ["Quiet", "Loud"], ["Lingerie", "Nothing at all"], ["Blindfold", "Eyes open"],
    ["Massage oil", "Whipped cream"], ["Neck", "Ears"], ["Shower", "Bath"], ["Dirty talk", "Silent stares"],
    ["Spicy text", "Spicy photo"], ["In charge", "Taken care of"], ["Ice cube", "Feather"],
    ["Undress them", "Watch them undress"], ["Quickie", "All night"], ["Satin sheets", "Cozy blanket"],
    ["Strip tease", "Slow dance"], ["Silk tie", "Handcuffs"], ["Before dinner", "After dinner"], ["Biting", "Kissing"],
    ["Their scent", "Their voice"],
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
  ],
};

/** Photo dares, answered with a photo. */
export const DARES = {
  flirty: [
    "Your best kissy face", "Your lips, up close", "Something you're wearing that I'd like", "A wink at the camera",
    "Your bedroom eyes", "The outfit for our next date", "Your collarbone", "Biting your lip", "You in something of mine",
    "Your best \"come here\" look", "Blow me a kiss", "Your hand where you want mine",
  ],
  steamy: [
    "Your favorite underwear", "A peek of your shoulder, nothing more", "Something you want me to take off",
    "Your back, in the mirror", "Where you want to be kissed tonight", "Your \"you'd better come home\" look",
    "Fresh out of the shower (towel on)", "What you're wearing to bed tonight", "Lips, a little messy", "Your best tease",
    "Your favorite part of you", "Your thighs",
  ],
};
