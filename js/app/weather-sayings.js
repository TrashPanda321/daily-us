// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The weather line's sayings (weather.js weatherWords), by weather: "together" (both phones in the same town),
// "apart" (both of you have it, in different places), and for storms, snow and rain "them" / "you" (only one side has it).
// {n} is your partner's name, {d} how many degrees. The name is never followed by "'s" (a nickname like "Babe! <3" reads badly).
// One is picked a day, the same on both phones and the widget; each season's sayings join in during that season.

export const SAYINGS = {
  storm: {
    together: [
      "Let it storm. I've got you", "Thunder outside, your arms inside", "Stormy skies, safe in each other's arms", "Every storm is better with you",
      "Lightning out there, sparks in here", "Hold me till the storm passes", "Your heartbeat louder than the thunder", "Storm outside, safe with you. Always",
    ],
    apart: [
      "Same storm, same heart, two places", "Thunder in both places. Wish I could hold you", "Storms for both of you. Stay safe, my love",
      "Lightning on both sides. Missing your arms", "The storm can't keep my heart from you", "Same storm, thinking of you through it",
      "Wishing I could be your shelter right now", "Every thunderclap, I think of you",
    ],
    them: [
      "Storms headed toward {n}. Be their safe place", "Thunder where {n} is. Send all your love", "{n} has storms. Wish you were there to hold them",
      "Lightning near {n}. Tell them you're with them", "Stormy skies for {n}. Be their calm", "{n} has storms today. Your love is their shelter",
      "{n} might need a \"thinking of you\" right now", "Send {n} a little calm through the storm",
    ],
    you: [
      "Storms where you are. {n} is holding you in their heart", "Thunder on your side. {n} wishes they were there", "You've got the storms. {n} is your calm",
      "Stormy for you. Let {n} know you're safe, love", "Lightning near you. {n} is with you in heart", "Storms your way. Wrapped in love from {n}",
      "{n} is sending calm your way", "Hold on, love. {n} is with you",
    ],
  },
  snow: {
    together: [
      "Snow outside, warm in your arms", "Let it snow. We'll keep each other warm", "Snowflakes and slow kisses", "Snow day, cuddle day",
      "A snowy day made for two", "Snow falling, falling for you", "Snowed in with my favorite person", "First snow, first kiss of the day",
    ],
    apart: [
      "Same snow, same love, two places", "Snowing in both places. Wish I could warm you", "Snowflakes for both of you, kisses on the way",
      "Snow for both of you. Missing our cuddles", "Every flake says I miss you", "Same snow, sending you warmth", "Cold snow, warm thoughts of you",
      "Snowflakes falling, love still traveling to you",
    ],
    them: [
      "Snow headed toward {n}. Send a warm kiss", "Snowing where {n} is. Be their warmth", "{n} has snow. Wish you could keep them warm",
      "Flakes falling for {n}. Send them your love", "Snowy day for {n}. A love note keeps them warm", "{n} has snow today. Your love is their blanket",
      "A warm hello would melt the day for {n}", "Send {n} a cozy snowy kiss",
    ],
    you: [
      "Snow where you are. {n} is sending warmth", "Snowy for you. {n} wishes they could warm you", "You've got the snow. Love from {n} keeps you warm",
      "Snowflakes for you, kisses from {n}", "Bundle up, love. {n} is thinking of you", "Snow your way. Wrapped in love from {n}",
      "Warm thoughts from {n}, all day", "Snowy you, loving {n}",
    ],
  },
  rain: {
    together: [
      "Rainy day, cuddle day", "Rain outside, kisses inside", "Let it rain. I'm right here with you", "Raindrops and slow kisses",
      "Rain on the roof, you in my arms", "A rainy day made for us", "Dancing in the rain with you", "Rain on the window, you on my mind and in my arms",
    ],
    apart: [
      "Same rain, same love, two places", "Raining in both places. Wish I could cuddle you", "Rain for both of you. Missing your arms",
      "Every raindrop says I miss you", "Rain on both sides. Sending you a kiss", "Same rain, thinking of you", "Rain here, rain there, love everywhere",
      "Listening to the rain, wishing you were here",
    ],
    them: [
      "Rain headed toward {n}. Be their sunshine", "Raining where {n} is. Send all your love", "{n} has rain. A love note will brighten it",
      "Gray skies for {n}. Be their light", "Rainy day for {n}. Wish you were there to cuddle", "{n} has rain today. Send them a kiss",
      "Brighten a rainy day for {n}", "Send {n} a little rainy-day love",
    ],
    you: [
      "Rain where you are. {n} is your sunshine", "Rainy for you. {n} wishes they could cuddle you", "You've got the rain. {n} is sending sunshine",
      "Gray skies for you. Love from {n} is your light", "Rain on your side. {n} is thinking of you", "Raindrops for you, kisses from {n}",
      "{n} is your umbrella today", "Raindrops can't wash away love from {n}",
    ],
  },
  hot: {
    together: [
      "Hot day, even hotter with you", "Heat wave, and you're still my favorite warmth", "Too hot out. Not too hot for kisses", "Sunshine and you. Perfect",
      "Hot out, cool drinks and you", "Summer heat, summer love", "Hot day, cold drinks, warm kisses", "Sun-kissed and kissed by you",
    ],
    apart: [
      "Hot in both places. Still miss your warmth most", "Heat wave on both sides, love you even more", "Same heat, same love, two places",
      "Hot for both of you. Stay cool, my love", "Scorcher for both of you. Thinking of you", "Hot both places. Sending you a cool kiss",
      "Hot both places, but you're the heat I miss", "Summer heat, missing my summer love",
    ],
  },
  cold: {
    together: [
      "Cold out. Warm in your arms", "Chilly day, cuddle day", "Freezing outside, falling for you inside", "Cold out. Keep me warm?",
      "Blankets, cocoa and you", "Brr. Come here, love", "Cold hands, warm heart, you", "Sweater weather with my sweetheart",
    ],
    apart: [
      "Cold in both places. Wish I could warm you", "Freezing for both of you. Missing our cuddles", "Same cold, same love, two places",
      "Chilly for both of you. Sending a warm hug", "Cold both places, warm heart for you", "Brr for both of you. Wrapped in love anyway",
      "Cold out, but my heart is warm for you", "Sweater weather, missing my sweetheart",
    ],
  },
  warmer: [
    "It's {d}° warmer where {n} is. Still miss them", "{n} is {d}° warmer, and still the warmest thing in your life", "{d}° warmer by {n}. Wish you were there",
    "{n} has it {d}° warmer. Send a kiss", "Warmer by {d}° where {n} is. Your heart's there too", "{n} is {d}° warmer today, and miles closer in your heart",
    "{n} is {d}° warmer. Wish you were in that sunshine with them", "{d}° warmer by {n}. Save me some sunshine",
  ],
  cooler: [
    "It's {d}° cooler where {n} is. Send a warm hug", "{n} is {d}° cooler. Keep them warm with love", "{d}° cooler by {n}. Wish you could warm them",
    "{n} has it {d}° cooler. Send your warmth", "Cooler by {d}° where {n} is. Your love keeps them warm", "{n} is {d}° cooler today. Send a cozy note",
    "{n} is {d}° cooler. Send them a hug to warm up", "{d}° cooler by {n}. Wrap them in love",
  ],
  fog: {
    together: [
      "Foggy out, but I only see you", "Fog outside, cozy inside", "Can't see far. Don't need to, you're here", "Misty skies, close hearts",
      "Lost in the fog, found in you", "Soft gray skies, soft kisses",
    ],
    apart: [
      "Foggy in both places. You're still clear in my heart", "Same fog, same love, two places", "Fog on both sides. Can't wait to see you",
      "Foggy for both of you. Drive safe, my love", "Fog can't hide how much I miss you", "Foggy here and there, clear love for you",
    ],
  },
  wind: {
    together: [
      "Windy out. Hold on to me", "Breezy day, warm hugs", "Wind outside, cozy inside", "Let the wind blow. I've got you",
      "Windswept hair, wrapped in your arms", "Breeze outside, butterflies inside",
    ],
    apart: [
      "Windy in both places. Sending a kiss on the breeze", "Same wind, carrying my love to you", "Breezy for both of you. Wish I could hold you",
      "Windy both sides. Hold on, love", "The wind is carrying my love to you", "Breezy both places, hugs on the way",
    ],
  },
  sun: {
    together: [
      "Sunshine, and you're my favorite part", "Sunny day, made for us", "Blue skies and you", "Sunny out. Walk hand in hand?",
      "A beautiful day with my love", "The sun's out, and so is my smile for you", "Sunshine looks good on you", "Bright skies, brighter with you",
    ],
    apart: [
      "Same sun, same love, two places", "Sunshine for both of you. You're still my brightest", "Blue skies for both of you. Wish you were here",
      "Sunny on both sides. Sending you warmth", "Same sun shining on both of us", "Sunny both places. Missing your smile",
      "Same sunshine kissing both of us", "The sun is shining on the one I love",
    ],
  },
  night: {
    together: [
      "Clear night. Stars and you", "Look up together. Make a wish", "Stars out tonight, and I've got mine", "A starry night with my love",
      "Counting stars with you", "Moonlight looks good on us",
    ],
    apart: [
      "Same moon, same love, tonight", "Stars out in both places. I'm under them with you", "Look up: we're under the same stars",
      "Clear night for both of you. Wishing on you", "Goodnight from under the same sky", "The moon sees us both tonight",
    ],
  },
  calm: {
    together: [
      "Together under the same sky", "Any weather is good weather with you", "Same sky, same roof, same heart", "Cozy skies for us",
      "Cloudy or not, you're my sunshine", "A good day to be together", "Every day is a good day with you", "Cloudy skies, sunny hearts",
    ],
    apart: [
      "Same sky, same love", "Under the same sky, missing you", "Same sky, miles apart, close at heart", "Matching weather, matching hearts",
      "Same forecast, same feelings", "Same sky, thinking of you", "Miles apart, same sky, same love", "Close at heart, under the same sky",
    ],
  },
};

/** Each season's sayings, and the weathers they join. */
export const SEASONS = {
  winter: {
    kinds: ["sun", "night", "calm", "cold", "snow"],
    together: ["Winter nights are made for cuddling", "Cozy season with my favorite person", "Holiday lights and you", "Cold weather, warm love"],
    apart: ["Winter miles, warm heart", "Cozy season, missing my cozy person", "Same winter sky, same love", "Counting the days to winter cuddles"],
  },
  spring: {
    kinds: ["sun", "night", "calm", "rain"],
    together: ["Spring is in the air, and so is love", "Blooming like us", "Spring showers, spring flowers, spring kisses", "New season, same love, more of it"],
    apart: ["Spring blooms, missing you", "Same spring sky, growing love", "Flowers blooming here, love blooming for you", "Spring breeze, sending you a kiss"],
  },
  summer: {
    kinds: ["sun", "night", "calm"],
    together: ["Summer nights with you", "Long days, longer kisses", "Sunshine and you, my summer", "Summer love, every day"],
    apart: ["Summer sky, missing my summer love", "Long days, missing you longer", "Same summer sun on both of us", "Summer nights, wishing you were here"],
  },
  fall: {
    kinds: ["sun", "night", "calm", "rain"],
    together: ["Falling for you, all over again", "Cozy sweaters and you", "Leaves falling, falling for you", "Fall nights, warm cuddles"],
    apart: ["Falling for you from miles away", "Same fall sky, same love", "Leaves falling, missing you", "Cozy season, wishing you were here"],
  },
};

/** The season of a day ("YYYY-MM-DD"), by month: winter Dec–Feb, spring Mar–May, summer Jun–Aug, fall Sep–Nov. */
export const seasonOf = (day) => ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "fall", "fall", "fall", "winter"][Number(day.slice(5, 7)) - 1];
