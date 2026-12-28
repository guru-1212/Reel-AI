export const LAST_DOOR = `TITLE: THE LAST DOOR
GENRE: HORROR / THRILLER

SCENE 1:
A man named Rahul walks slowly through a dark corridor.
The camera follows him from behind.
Low horror music plays.

SCENE 2:
Rahul hears a strange noise.
He stops and looks towards a closed door.
The camera moves to a medium close-up.
Rahul says: "Who is there?"

SCENE 3:
The door slowly opens by itself.
A shadow appears behind the door.
The camera slowly zooms in.
A suspense sound effect plays.

SCENE 4:
Rahul steps backwards in fear.
The corridor light flickers and goes out.

SCENE 5:
The screen fades to black.
Display the title: THE LAST DOOR.
Play a final sound effect.
`;

export interface Sample {
  name: string;
  /** One line that says what it is about. */
  about: string;
  text: string;
}
/** Ready scripts: one script is one video. Written by the rules in public/skill/SKILL.md. */
export const SAMPLES: Sample[] = [
  { name: "Horror", about: "One man, one door, and something behind it.", text: `TITLE: THE LAST DOOR
GENRE: HORROR

SCENE 1:
A man named Rahul walks slowly through a dark corridor.
The camera follows Rahul.
Narrator (low, slow and ominous): "Every night, one door in this house opened by itself."

SCENE 2:
A strange noise is heard.
Rahul stops.
Rahul looks scared.
Rahul says in a frightened whisper: "<gasp> Who is there?"

SCENE 3:
The door opens slowly.
A shadow appears behind the door.
The camera zooms in.
Rahul says, voice shaking: "No... <short pause> you died last year."

SCENE 4:
Rahul steps back.
The light flickers.
The light goes out.
Rahul says, screaming in panic: "Stay AWAY from me!"

SCENE 5:
The screen fades to black.
Display the title: THE LAST DOOR.
Play a suspense sound.
` },
  { name: "Emotional", about: "A father, a daughter, and five silent years.", text: `TITLE: COMING HOME
GENRE: EMOTIONAL

SCENE 1:
An old man named Ramesh sits in the living room.
Ramesh looks sad.
The camera moves closer to Ramesh.
Ramesh says, tired and heavy-hearted: "<sigh> Five years... and not one letter."

SCENE 2:
There is a knock on the door.
Ramesh stands up.
His daughter Meera walks into the living room.
Meera says softly, close to tears: "Papa... I am home."

SCENE 3:
Ramesh stands in the living room.
Ramesh cries.
Ramesh says, his voice breaking: "I kept your chair. <sob> Every single day."

SCENE 4:
Meera hugs Ramesh.
Meera says, crying and smiling: "I will never leave again."

SCENE 5:
Display the title: COMING HOME.
` },
  { name: "Comedy", about: "The shortest diet in history.", text: `TITLE: THE DIET
GENRE: COMEDY

SCENE 1:
A man named Arjun stands in the kitchen.
Arjun looks happy.
Arjun says, very proud of himself: "From today, NO sweets. Only salad."

SCENE 2:
A woman named Priya walks into the kitchen.
Priya says, sweet and innocent: "I made your favourite gulab jamun."
Arjun looks surprised.

SCENE 3:
Arjun looks at Priya.
Arjun says, weak and desperate: "<whimper> How many?"
Priya says, playful and teasing: "Twelve. Still warm."

SCENE 4:
Arjun stands in the kitchen.
Arjun says, suddenly cheerful: "My diet starts tomorrow!"
Priya laughs.
Arjun dances.

SCENE 5:
Display the title: THE DIET.
` },
  { name: "Romance", about: "He missed the last bus. Or did he?", text: `TITLE: THE LAST BUS
GENRE: ROMANCE

SCENE 1:
A man named Rohan stands on the street in the rain at night.
Rohan looks sad.
The camera moves closer to Rohan.
Narrator (soft and wistful): "Rohan missed the last bus. Or so he thought."

SCENE 2:
A woman named Isha walks on the street in the rain at night.
Isha looks at Rohan.
Isha says, surprised and out of breath: "<gasp> You are still here?"

SCENE 3:
Rohan stands on the street in the rain at night.
Rohan says quietly, with a small smile: "I told you I would wait."
Isha looks happy.
Isha says, teasing him: "<chuckle> The bus left an hour ago."

SCENE 4:
Isha stands on the street in the rain at night.
Rohan says tenderly, almost whispering: "I was never waiting for the bus."
Isha hugs Rohan.

SCENE 5:
Display the title: THE LAST BUS.
` },
  { name: "Thriller", about: "A call from his own number.", text: `TITLE: UNKNOWN NUMBER
GENRE: THRILLER

SCENE 1:
A man named Kabir sits in the bedroom at night.
A phone rings.
Kabir says, sleepy and annoyed: "Hello? Who is this?"

SCENE 2:
Kabir stands up in the bedroom.
Kabir looks confused.
Kabir says, slowly and unsure: "This call... <short pause> is from my OWN number."

SCENE 3:
Kabir looks towards the door of the bedroom.
There is a knock on the door.
Narrator (cold and quiet, almost whispering): "Do not open it. That is not your wife."

SCENE 4:
A woman named Tara walks into the bedroom.
Kabir steps back.
Tara says, calm and far too quiet: "Who told you, Kabir?"
The light goes out.

SCENE 5:
Display the title: UNKNOWN NUMBER.
Play a suspense sound.
` },
  { name: "Motivation", about: "For everyone who wakes up at five.", text: `TITLE: FIVE AM
GENRE: ACTION

SCENE 1:
A man named Vikram sits in the gym.
Vikram looks sad.
Narrator (deep, calm and serious): "Nobody claps for you at five in the morning."

SCENE 2:
Vikram stands up in the gym.
The camera shows Vikram from a low angle.
Narrator (slowly getting stronger): "Nobody sees the days you wanted to quit."

SCENE 3:
Vikram runs in the gym.
Narrator (intense and driving): "But YOU see them. And you came back."

SCENE 4:
Vikram stops in the gym.
Vikram folds his arms.
The camera moves closer to Vikram.
Vikram says, out of breath but determined: "<heavy breath> One more."

SCENE 5:
Display the title: FIVE AM.
` },
  { name: "Mystery", about: "The teacher nobody remembers.", text: `TITLE: ROOM NINE
GENRE: MYSTERY

SCENE 1:
A girl named Diya walks slowly in the school.
The light flickers.
Narrator (quiet and secretive): "Room nine had been empty for twenty years."

SCENE 2:
An old woman named Kamala stands in the school.
Diya looks at Kamala.
Kamala says, gentle and slow: "You are late for class, my child."

SCENE 3:
Diya looks confused.
Diya says, polite but nervous: "Sorry... are you a new teacher?"
Kamala shakes her head.

SCENE 4:
Kamala looks at Diya.
Kamala says, warm, then suddenly cold: "New? <chuckle> I taught your grandmother."
Diya looks scared.
Diya steps back.

SCENE 5:
Display the title: ROOM NINE.
` },
  { name: "News", about: "A rainy evening bulletin.", text: `TITLE: Heavy rain in the city
GENRE: NEWS

SCENE 1:
A woman named Anita sits in the news studio.
Anita says, clear and serious: "Good evening. Heavy rain has stopped the city tonight."
Anita says, calm but urgent: "Please stay at home. Keep away from flooded roads."

SCENE 2:
Anita sits in the news studio.
Anita says, steady and reassuring: "Rescue teams have reached every area."
Anita says, warmer, with a small smile: "Stay safe. We are with you all night."
` },
];
