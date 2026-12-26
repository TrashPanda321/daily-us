// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The naughty games' cards (naughty.js, rounds.js), in two heats: flirty and steamy. Suggestive, never graphic.
// Rounds keep the numbers of what they picked, so new cards only ever go at the end of a list.

export const HEATS = [["flirty", "Flirty", "😘"], ["steamy", "Steamy", "🔥"]];
export const heatName = (h) => HEATS.find(([k]) => k === h)?.[1] || "";

/** Spin the dice: an action and a spot. */
export const DICE = {
  flirty: {
    acts: ["Kiss", "Nibble", "Give butterfly kisses to", "Blow softly on", "Trace a finger on", "Massage", "Nuzzle", "Kiss slowly", "Peck",
      "Brush your lips across", "Stroke", "Rub your nose on"],
    spots: ["their lips", "their neck", "their ear", "their cheek", "their hand", "their shoulder", "their forehead", "their wrist", "their nose",
      "their knee", "their back", "their fingers"],
  },
  steamy: {
    acts: ["Kiss", "Lick", "Gently bite", "Massage", "Caress", "Breathe on", "Tease", "Kiss slowly", "Kiss hungrily", "Drag your lips across",
      "Blow on", "Nibble"],
    spots: ["their neck", "their collarbone", "their lower back", "their stomach", "their inner thigh", "their hip", "their earlobe",
      "their inner wrist", "their ribs", "their shoulder blades", "their chest", "anywhere you like"],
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
    // more (Dec 26)
    ["Kiss each other's cheeks, back and forth", 20], ["Give them a hand massage", 45], ["Whisper a secret into their ear", 20], ["Feed them something sweet", 30],
    ["Slow dance to a song in your head", 60], ["Butterfly kisses on their cheek", 15], ["Rest your head on their chest and listen", 45], ["Kiss their knuckles one by one", 20],
    ["Stare at their lips: no kissing", 20], ["Trace their smile with a fingertip", 15], ["Spoon them and breathe together", 60], ["Rub their shoulders", 60],
    ["Compliment them: no repeats", 45], ["Kiss them, pull away, repeat", 30], ["Hold their face and kiss their forehead", 15], ["Hug as tight as you can", 20],
    ["Draw a word on their back: they guess it", 45], ["Kiss from their wrist up their arm", 30], ["Play with their fingers", 30], ["Nuzzle into their neck", 20],
    ["Lie face to face, noses touching", 45], ["Give them a foot rub", 90], ["Kiss the tip of their nose, then their lips", 10], ["Hold them from behind and sway", 45],
    ["Tell them your favorite memory of them", 45], ["Run your fingers through their hair", 45],
  ],
  steamy: [
    ["Kiss their neck slowly", 30], ["Massage their back, shirt off", 90], ["Kiss everywhere except the lips", 45],
    ["Whisper what you want to do later", 20], ["Sit on their lap: they can't touch you", 60], ["Make out like it's the first time", 60],
    ["Take off one piece of their clothing", 30], ["Kiss along their collarbone", 30], ["Eyes closed: guess where they kiss you", 60],
    ["Touch them anywhere but where they want it", 60], ["Full-body massage", 120], ["Tell them your favorite thing about their body", 20],
    ["Kiss from the wrist up to the shoulder", 30], ["Hands behind your back while they kiss you", 45],
    // more (Dec 26)
    ["Kiss their stomach slowly", 30], ["Undo their buttons with one hand", 30], ["Kiss them without using your hands", 45], ["Trace a line down their back with your lips", 30],
    ["Sit on their lap facing them", 60], ["Breathe on their neck: no kissing", 20], ["Massage their thighs", 60], ["Blindfold them and kiss somewhere new", 45],
    ["Kiss them up against the wall", 30], ["Whisper exactly what you want tonight", 30], ["Take off one piece of your clothing, slowly", 30], ["Run an ice cube along their neck", 20],
    ["Kiss their inner wrist, then their inner elbow", 20], ["Give them a slow lap dance", 90], ["Hands only: explore over the clothes", 60], ["Kiss behind their ear", 20],
    ["Let them do whatever they want to you", 60], ["Lie still while they kiss you everywhere", 60], ["Nibble their earlobe", 15], ["Kiss down their spine", 30],
    ["Pull them close by the waist and don't let go", 30], ["Unbutton and unzip, but don't take anything off", 30], ["Make out with no hands", 45],
    ["Kiss their collarbone and shoulders", 30], ["Massage oil into their back", 90], ["Get as close as you can without kissing", 30],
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
    // more (Dec 26)
    ["First kiss of the day?", "Before coffee", "After coffee"], ["Hold my hand…", "Under the table", "Out in the open"], ["Best spot to cuddle?", "On the couch", "In bed"],
    ["Leave me love notes…", "On the mirror", "In my pocket"], ["Kiss me…", "In the rain", "Under the stars"], ["I'd wear your…", "Hoodie", "T-shirt"],
    ["Flirt with me in…", "A text", "A voice note"], ["Date idea?", "Picnic for two", "Candlelit dinner"], ["Wake up to…", "Me watching you", "A kiss on the nose"],
    ["Which kisses?", "Butterfly kisses", "Eskimo kisses"], ["Back rub or foot rub?", "Back rub", "Foot rub"], ["Slow dance to…", "A love song", "No music at all"],
    ["Cuddle while we…", "Watch a movie", "Listen to the rain"], ["Call me…", "Babe", "Gorgeous"], ["Kiss me on the…", "Cheek", "Hand"],
    ["In bed at night?", "Pillow talk", "Quiet cuddles"], ["After a fight?", "Kiss and make up", "Hug it out"], ["Steal a kiss…", "In the kitchen", "In the car"],
    ["Best way to say hi?", "A long hug", "A long kiss"], ["What makes you blush more?", "A compliment", "A look"], ["Lazy morning in bed?", "Cuddling", "Talking"],
    ["Play with my…", "Hair", "Hands"], ["You'd rather I…", "Sing to you", "Dance with you"], ["Game night for two?", "Truth or dare", "Twenty questions"],
    ["Sit…", "On my lap", "Next to me"], ["The way I look at you you like best?", "Across the room", "Up close"], ["Bath with…", "Bubbles", "Candles"],
    ["Dress up for me in…", "Something red", "Something black"], ["Across the room?", "Wink", "Smile"], ["Kiss me while I'm…", "Cooking", "Getting ready"],
    ["Fall asleep…", "Spooning", "Face to face"], ["Best kiss?", "A quick peck", "A long, breathless one"], ["Love letter or love song?", "Love letter", "Love song"],
    ["Hold me…", "Tight", "Gently"], ["Good morning text?", "Good morning, gorgeous", "Thinking of you"], ["Tickle spot?", "Ribs", "Feet"],
    ["Dress for our date:", "Cozy and casual", "Dressed to impress"], ["Kiss my…", "Knuckles", "Shoulder"], ["Cuddle under…", "A blanket fort", "The stars"],
    ["I love it when you…", "Laugh at my jokes", "Look at me like that"], ["Surprise date:", "Planned by me", "Planned by you"], ["Hug from…", "Behind", "The front"],
    ["Flirt in public?", "All the time", "Just a little"], ["Share…", "A milkshake", "A blanket"], ["Best place for a kiss?", "The beach", "A rooftop"], ["First?", "Cuddle", "Make out"],
    ["When you miss me?", "Call me", "Send a photo"], ["Couples treat?", "A massage", "A bath"], ["Fall asleep…", "On my chest", "Holding hands"],
    ["Forehead kiss or nose kiss?", "Forehead", "Nose"], ["Whisper me…", "Sweet things", "Naughty things"], ["Dance with me…", "At a wedding", "In the rain"],
    ["At the movies we sit…", "In the back row", "In the middle"], ["Breakfast…", "In bed", "Kissing in the kitchen"], ["Put your hand on my…", "Back", "Thigh"],
    ["Flirty truth or flirty dare?", "Truth", "Dare"], ["Weekend plan?", "Never leave bed", "An adventure together"], ["Kiss goodbye…", "At the door", "In the car"],
    ["My best feature?", "My eyes", "My lips"], ["Cuddling:", "Your head on my chest", "My head on yours"], ["Flirt with me using…", "Compliments", "Teasing"],
    ["Matching…", "Pajamas", "Underwear"], ["I love how you smell…", "Fresh from the shower", "At the end of the day"], ["Whisper in my ear…", "I love you", "Come here"],
    ["Tonight:", "Romantic", "Playful"], ["Kiss me…", "Slowly", "Again and again"], ["A love bite?", "Somewhere no one sees", "Wherever you want"],
    ["Hold hands while…", "Driving", "Walking"], ["Best night in?", "Wine and a movie", "Bath and bed"], ["Look at me…", "Over your glass", "Over your shoulder"],
    ["Rainy night?", "Cuddle and listen", "Kiss by the window"], ["Hug me…", "Until I let go", "Until you let go"], ["Write me…", "A poem", "A list of what you love about me"],
    ["Fall asleep to…", "My heartbeat", "My voice"], ["Morning cuddles?", "Five more minutes", "All morning"], ["A kiss where?", "Where everyone can see", "Where only I can see"],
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
    // more (Dec 26)
    ["Who leads?", "You lead", "I lead"], ["Kiss me on the…", "Back of my neck", "Inside of my thigh"], ["Tonight starts…", "In the shower", "On the couch"],
    ["Undress me…", "Slowly", "Fast"], ["Your hands go…", "Everywhere", "Exactly where I say"], ["Talk to me…", "Sweet", "Dirty"], ["Blindfold who?", "Me", "You"],
    ["In the morning?", "Wake me up with it", "Let me sleep in first"], ["Clothes:", "Leave something on", "All of it off"], ["Light it with…", "Candles", "Just the moon"],
    ["Soundtrack?", "Slow music", "No music"], ["Where?", "The bed", "Anywhere but the bed"], ["How should I start?", "A kiss on your neck", "A whisper in your ear"],
    ["Make me…", "Beg a little", "Wait"], ["Massage first?", "Yes, take your time", "Skip it"], ["My hands go on your…", "Hips", "Hair"], ["Whose shirt comes off first?", "Mine", "Yours"],
    ["Pin my hands?", "Yes", "Let them roam"], ["Tonight is all about…", "You", "Me"], ["Eye contact?", "The whole time", "Eyes closed"], ["Hotel night or home?", "Hotel", "Home"],
    ["Teasing texts during the day?", "All day long", "Just one, at the right time"], ["In front of a mirror?", "Yes", "No"], ["Kiss my…", "Stomach", "Lower back"],
    ["Warm or cold?", "Warm oil", "An ice cube"], ["How loud?", "Let me hear you", "Keep it our secret"], ["Rough or gentle?", "A little rough", "All gentle"],
    ["Role play?", "Strangers at a bar", "Just us"], ["In the car?", "Yes", "Wait till we're home"], ["Lingerie color?", "Black", "Red"],
    ["Scratch or squeeze?", "Scratch my back", "Squeeze my hips"], ["Slow build or surprise?", "Slow build all day", "Surprise me"], ["Dessert…", "Before", "After"],
    ["Kisses go…", "Up", "Down"], ["My hair:", "Pull it a little", "Run your fingers through it"], ["What you want:", "Whisper it", "Show it"], ["After, we…", "Take a bath", "Stay in bed"],
    ["Bite my…", "Lip", "Shoulder"], ["On top?", "You", "Me"], ["Take your time or hurry?", "Take your time", "Hurry up"], ["Wake me in the night?", "Yes please", "Only if it's worth it"],
    ["Spicy photo:", "Just a tease", "Make me blush"], ["Tie…", "My wrists", "Your wrists"], ["Lights:", "Candlelight", "Pitch dark"],
    ["Most fun spot?", "The shower", "The kitchen counter"], ["Feather or fingertips?", "Feather", "Fingertips"], ["Who undresses first?", "You", "Me"],
    ["Tell me…", "What you're going to do", "Nothing, just do it"], ["Weekend:", "All day in bed", "Sneak away somewhere"], ["Kiss my neck…", "Softly", "With a little teeth"],
    ["You watch me…", "Shower", "Get undressed"], ["Tease me…", "Over dinner", "Under the table"], ["I wear…", "Your shirt", "Nothing"],
    ["Tonight we try…", "Our favorite", "Something new"], ["Should I beg?", "Yes", "No, I'll take charge"], ["Make me wait…", "A minute", "All night"],
    ["Afterwards:", "Shower together", "Fall asleep tangled up"], ["Your weak spot?", "Neck", "Ears"], ["Tonight's mood:", "Romantic", "Wild"],
    ["Touch me…", "Over the clothes first", "Skin right away"], ["Dare me to…", "Do a strip tease", "Give a lap dance"], ["Rules?", "Count to ten", "No rules"],
    ["Kissing in…", "An elevator", "A pool"], ["Hold my…", "Hips", "Face"], ["Massage my…", "Shoulders", "Thighs"], ["Noise:", "Music on", "Hear everything"],
    ["Best time?", "Lazy Sunday morning", "Friday night"], ["Who calls the shots?", "We take turns", "One of us, all night"], ["Strip…", "Poker", "Tease"],
    ["Honey or chocolate?", "Honey", "Chocolate"], ["Breathe on…", "My neck", "My ear"], ["Wake me with…", "Kisses down your body", "A whisper in your ear"],
    ["Leave a mark?", "Yes, somewhere hidden", "No marks"], ["Round two:", "Right away", "After a nap"], ["My best feature?", "My hands", "My mouth"],
    ["End the night…", "Tangled up", "Spooning"],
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
    // more (Dec 26)
    "I've practiced a kiss in the mirror before.", "I think about our first kiss a lot.", "I love when you call me by a pet name.",
    "I've sent you a text and then stared at my phone waiting.", "I get a little jealous when someone flirts with you.", "I like holding hands in public.",
    "I want to be kissed more in the morning.", "Your hugs fix my bad days.", "I've saved a photo of you just to look at it.", "I like it when you wear something I picked.",
    "I'd rather slow dance than go to a club.", "I've pretended to be asleep just to stay cuddled up.", "You look best first thing in the morning.", "I love the way you say my name.",
    "I flirt with you more than you notice.", "I've thought about our next kiss today.", "I'd let you win just to see you smile.", "I like when you text me goodnight.",
    "I'd wear matching pajamas with you.", "A kiss on the forehead melts me.", "I like being picked up and carried.", "I've smiled at my phone in public because of you.",
    "I get butterflies when you hold my waist.", "I like it when you play with my fingers.", "I'd take a bubble bath with you tonight.", "Your voice on the phone makes me miss you more.",
    "I like it when you call me cute.", "I love falling asleep on your chest.", "I've worn your clothes when you weren't home.", "I'd kiss you in the rain without thinking twice.",
    "I want more random kisses during the day.", "I like it when you're a little jealous.", "I'd choose cuddles over sleep.", "I've already imagined our next date.",
    "I love when you look at me from across the room.", "I like being the big spoon.", "I want a love note from you this week.", "I get shy when you stare at me.",
    "I like it when you open the door for me.", "I've dressed up just to see your reaction.", "I want to be kissed on the neck more often.", "I'd rather get a hug than a gift.",
    "I love the way you kiss me goodbye.", "You're the best kisser I've ever had.", "I'd skip dessert for a kiss.", "I like when you whisper in my ear.", "I want to cuddle right now.",
    "I love it when you hold my face when you kiss me.", "I get excited when I hear you come home.", "Your laugh makes me want to kiss you.",
    "I'd go on a date with you every night if I could.", "I've doodled your name with hearts around it.", "I like flirting with you over text.", "I want to give you a massage tonight.",
    "I'd rather spend a lazy day in bed with you than go anywhere.", "I love your hand on my knee while you drive.", "I like being teased a little.",
    "I still get nervous when you look at me a certain way.", "I want to recreate our first date.", "I like kissing you when you least expect it.",
    "I'd watch the sunrise with you from bed.", "I like it when you steal food off my plate.", "I think about you right before I fall asleep.",
    "I'd wear something cute just for you tomorrow.", "I like slow kisses better than fast ones.", "I want you to hold me tighter.", "I love how you smell.",
    "I'd let you kiss me anywhere right now.", "I like waking up next to you more than anything.", "I'd blush if you complimented me in front of friends.", "I love our inside jokes.",
    "I want you to flirt with me more.", "I like it when you kiss my hand.", "I've replayed one of our kisses in my head today.", "I'd let you pick my outfit tomorrow.",
    "Hearing \"I love you\" from you still gets me.",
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
    // more (Dec 26)
    "I've had a dream about you that I never told you.", "I like it when you make the first move.", "I've thought about you at a very bad time.", "I'd let you blindfold me.",
    "I want to try a new place in the house.", "I like it slow at first.", "I like it when you take control.", "I like being in control.", "I'd say yes to a shower together right now.",
    "Your sleepy voice turns me on.", "I've worn something hoping you'd take it off.", "I like when you kiss me where no one can see.", "I want you to tell me what you want more often.",
    "I like the lights low.", "I'd try role play with you.", "I like being teased until I can't take it.", "I've wanted you in the middle of a movie.",
    "I like it when you pull me close by the waist.", "I like it a little rough.", "I like it gentle and slow.", "I'd try something new this week.", "I've imagined us somewhere risky.",
    "I like hearing you.", "I like it when you whisper what you want.", "I'd love a whole weekend in bed with you.", "I'm a morning person when it comes to you.",
    "Late at night is my favorite time with you.", "Your hands on my hips drive me crazy.", "I've gotten distracted thinking about last night.",
    "I'd send you a spicy text in the middle of the day.", "I like it when you undress me.", "I like watching you undress.", "I'd try ice cubes.",
    "I want a massage that turns into more tonight.", "Kisses on my inner thigh drive me crazy.", "I like when you bite my lip.", "I want you to be a little bossy tonight.",
    "I have a fantasy about you I haven't told you.", "I'd let you pick what I wear to bed.", "I like it when you're playfully possessive.", "I want more spontaneous moments.",
    "I like a long buildup.", "I like keeping eye contact.", "I'd try it in front of a mirror.", "I like sleeping with nothing on.", "I like it when you make me wait.",
    "I'd let you tie my hands.", "I love getting a spicy photo from you.", "I've saved a spicy photo of you.", "I'm thinking about you that way right now.",
    "I like when you kiss down my back.", "I want to wake you up in a fun way.", "I like it when you're the loud one.", "I'd sneak away with you at a party.", "I like being told I'm sexy.",
    "I'd let you plan our night, no questions asked.", "Hotel nights beat nights at home.", "I like it when you take my hand and lead me to the bedroom.", "I want to try a new position.",
    "I like candles in the bedroom.", "I've thought about you in the shower this week.", "I love neck kisses from behind.", "I like when you run your fingers through my hair.",
    "I'd play strip poker with you.", "I like when you surprise me at night.", "A quickie now and then is a yes.", "Taking our time is the best.",
    "I like when you tell me what you're going to do.", "I'd let you give me a lap dance.", "I'd give you a lap dance.", "Round two is always a good idea.",
    "Tonight sounds like a good idea.", "I like a little dirty talk.", "I'd try a feather and a blindfold.", "Your smell drives me crazy.", "I want you more than you know.",
  ],
};

/** Photo dares, answered with a photo. */
export const DARES = {
  flirty: [
    "Your best kissy face", "Your lips, up close", "Something you're wearing that I'd like", "A wink at the camera",
    "Your bedroom eyes", "The outfit for our next date", "Your collarbone", "Biting your lip", "You in something of mine",
    "Your best \"come here\" look", "Blow me a kiss", "Your hand where you want mine",
    "Show me where you want my hand",
    // more (Dec 26)
    "Your cutest smile", "Your best pout", "You in bed, all cozy", "Your messy morning hair", "What you're wearing right now", "Your eyes, up close", "Your best flirty look",
    "A heart drawn somewhere on you", "Your favorite outfit", "Your lips, fresh lip balm", "You in something red", "Your shy smile", "Your neck", "A kiss for the camera",
    "You under the covers", "Your hand on your heart", "Your best \"I miss you\" face", "One shoulder, off the shirt", "Your legs crossed", "Your feet in fuzzy socks",
    "Your best over-the-shoulder look", "You in the mirror", "You, ready for a date", "Your sleepy face", "Your hair down", "Something that reminds you of me", "Your silliest kissy face",
    "Your best smolder",
  ],
  steamy: [
    "Your favorite underwear", "A peek of your shoulder, nothing more", "Something you want me to take off",
    "Your back, in the mirror", "Where you want to be kissed tonight", "Your \"you'd better come home\" look",
    "Fresh out of the shower (towel on)", "What you're wearing to bed tonight", "Lips, a little messy", "Your best tease",
    "Your favorite part of you", "Your thighs",
    "The part of you you like best", "Your best teasing look",
    // more (Dec 26)
    "Your lips, biting them", "Your collarbone, up close", "Your back, no shirt", "Something lacy", "A strap slipping off your shoulder", "Your hips", "Your stomach",
    "Your legs in the sheets", "You behind a steamy mirror", "Your \"come to bed\" look", "Your hand on your thigh", "Something you'd only wear for me", "Your lower back",
    "You wrapped in just a sheet", "Your neck, head tilted back", "Your most seductive look", "What you want me to unwrap later", "Your lips, right after a kiss",
    "Your silhouette in low light", "Unbuttoned, nothing more", "You in my shirt", "Your favorite curve", "Your bare shoulders", "A peek of what's underneath", "Your skin by candlelight",
    "Your fingers on your lips", "Your back, arched", "The view from your side of the bed",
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
