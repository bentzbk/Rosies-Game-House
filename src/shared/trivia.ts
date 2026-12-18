/**
 * Time-out trivia for Tidy the Closet. Each question has three answers; the first is the right
 * one and the gate shuffles them. Add more freely: ids must be unique and stay stable.
 */
export interface TriviaQuestion { id: string; q: string; answers: [string, string, string] }

export const TRIVIA: TriviaQuestion[] = [
  { id: 'doggy', q: 'In doggy style, where is the bottom?', answers: ['On all fours, getting fucked from behind', 'Flat on his back with his legs up', 'Standing on the bed, facing the wall'] },
  { id: 'reverse-cowboy', q: "In reverse cowboy, the bottom rides his top's cock while facing...", answers: ["The top's feet", "The top's face", 'The ceiling'] },
  { id: '69', q: 'What does "69" mean?', answers: ["Sucking each other's cocks at the same time", 'Fucking for 69 minutes straight', 'A position for three guys'] },
  { id: 'spooning', q: 'What is spooning?', answers: ['Both on your sides, the top fucking him from behind', 'Both standing, face to face', 'Feeding each other dessert in bed'] },
  { id: 'piledriver', q: 'In the piledriver, the bottom is...', answers: ['On his upper back, ass in the air, legs over his head', "Sitting in the top's lap", 'Lying on his stomach, legs together'] },
  { id: 'cowboy', q: "In cowboy, who's on top?", answers: ["The bottom, riding the top's cock face to face", 'The top, kneeling behind him', 'Nobody, both are standing'] },
  { id: 'prone-bone', q: 'In "prone bone", the bottom is...', answers: ['Flat on his stomach, getting fucked from behind', 'On his back with his legs on the top\'s shoulders', 'Kneeling upright'] },
  { id: 'lotus', q: 'What is the lotus?', answers: ["The top sits cross-legged, the bottom sits on his cock facing him", 'Both lying head to toe', 'A yoga class you do before sex'] },
  { id: 'flip-flop', q: 'What is a "flip-flop"?', answers: ['Taking turns: each guy tops and then bottoms', 'Fucking in the shower', 'A beach shoe you keep on in bed'] },
  { id: 'pillow-princess', q: 'What is a "pillow princess"?', answers: ['Someone who lies back and receives without giving back', 'A guy who needs five pillows to sleep', 'The top who does all the work'] },
  { id: 'power-bottom', q: 'What is a "power bottom"?', answers: ['A bottom who takes charge and sets the pace', 'A top who never stops', 'A guy who only watches'] },
  { id: 'versatile', q: 'What does "vers" (versatile) mean?', answers: ['He both tops and bottoms', 'He only tops', 'He only bottoms'] },
  { id: 'edging', q: 'What is edging?', answers: ['Getting right to the edge of coming, then stopping, over and over', 'Fucking on the edge of the bed', 'Shaving your pubes into a neat line'] },
  { id: 'rimming', q: 'What is rimming?', answers: ["Licking your partner's ass", 'Polishing hubcaps', 'Walking along the edge of the bed'] },
  { id: 'frotting', q: 'What is frotting?', answers: ['Rubbing cocks together, no penetration', 'Ironing your shirts', 'A Dutch pastry'] },
  { id: 'docking', q: 'What is docking?', answers: ["Pulling one guy's foreskin over the other's cock head", 'Parking a boat', 'Charging your phone in bed'] },
  { id: 'prostate', q: 'Where is the prostate?', answers: ['A few centimeters inside the ass, toward the belly', 'Behind the knee', 'Outside, just under the balls'] },
  { id: 'snowballing', q: 'What is snowballing?', answers: ['Passing cum from mouth to mouth after a blowjob', 'A ski trip', 'A pyramid scheme'] },
  { id: 'bareback', q: 'What does "bareback" mean?', answers: ['Anal sex without a condom', 'Riding a horse with no saddle', 'Going shirtless at the gym'] },
  { id: 'fisting', q: 'What is fisting?', answers: ["Putting a whole hand inside your partner's ass", 'A boxing workout', 'A very firm handshake'] },
  { id: 'taint', q: 'Where is the taint?', answers: ['The skin between the balls and the ass', 'A stain on the sheets', 'Behind the ear'] },
  { id: 'prep', q: 'What is PrEP?', answers: ['A pill (or shot) that protects against HIV', 'A pre-workout drink', 'Meal prep for the week'] },
];

/** Kids mode (?kids=1) questions: friendly animal / house trivia in Hebrew, nothing rude. */
export const KIDS_TRIVIA: TriviaQuestion[] = [
  { id: 'kids-dog-sound', q: 'איזה קול עושה כלב?', answers: ['הב הב!', 'מיאו!', 'מווו!'] },
  { id: 'kids-rabbit-food', q: 'מה ארנבים אוהבים לאכול?', answers: ['גזר', 'פיצה', 'גלידה'] },
  { id: 'kids-turtle', q: 'מה הצב נושא על הגב?', answers: ['שריון', 'תיק גב', 'כובע'] },
  { id: 'kids-legs', q: 'כמה רגליים יש לכלב?', answers: ['ארבע', 'שתיים', 'שש'] },
  { id: 'kids-sun', q: 'באיזה צבע השמש בשמיים?', answers: ['צהוב', 'סגול', 'ירוק'] },
  { id: 'kids-closet', q: 'איפה שמים חולצות כשמסדרים?', answers: ['בארון', 'במקרר', 'מתחת למיטה'] },
  { id: 'kids-rain', q: 'מה נופל מהעננים כשיש גשם?', answers: ['טיפות מים', 'בננות', 'גרביים'] },
  { id: 'kids-cat', q: 'איזה קול עושה חתול?', answers: ['מיאו!', 'הב הב!', 'גע גע!'] },
  { id: 'kids-duck', q: 'איזה קול עושה ברווז?', answers: ['גע גע!', 'שאגה!', 'מההה!'] },
  { id: 'kids-apple', q: 'באיזה צבע יכול להיות תפוח?', answers: ['אדום', 'כחול', 'שחור'] },
  { id: 'kids-moon', q: 'מה רואים בשמיים בלילה?', answers: ['את הירח', 'את השמש', 'עפיפון קשת'] },
  { id: 'kids-bone', q: 'איזה פינוק רוזי הכלבה אוהבת?', answers: ['עצם', 'נעל', 'גרב'] },
];
