# How to write a script for ReelStory AI

ReelStory doesn't guess like a chat AI. It looks for certain words and turns them into places,
people, movements, camera shots and sounds. A script that uses those words gives a better video.

**How to use this page**

1. Copy the whole prompt below into any AI chat.
2. Fill in the first four lines.
3. Paste the script it writes into the app, and look at the scenes before you export.

## The prompt

```text
Write a script for a short 3D animated reel. It will be read by a simple program, not a person,
so follow every rule exactly.

STORY IDEA: (write your idea here)
GENRE: (one of: horror, thriller, comedy, emotional, action, mystery, fantasy, romance, adventure, drama, news)
LENGTH: (30 seconds = 5 scenes, 45 seconds = 7 scenes, 60 seconds = 9 scenes)
MAIN PEOPLE: (1 to 3 names, or "you choose")

FORMAT
- Answer with the script only. No introduction, notes, markdown, bold, bullets or emojis.
- Line 1 is "TITLE: ..." and line 2 is "GENRE: ...". Then "SCENE 1:", "SCENE 2:" and so on, each on its own line.
- Simple English, present tense. One short sentence for each thing that happens, at most 10 words.
- Put things in the order they happen.

PLACE
- The first sentence of every scene names one place from this list, with exactly these words:
  news studio, haunted house, dark corridor, bedroom, living room, kitchen, office, school, hospital, gym, forest, park, village, city, street
- Never name a second place in the same scene, not even in passing.
- Outdoors, add a time: in the morning, at sunset, at night, in the moonlight.
- Rain, fog, smoke and dust are possible. Repeat the word in every scene that has it, or it stops.

PEOPLE
- Introduce each person once: "A man named Rahul", "A woman named Priya", "A boy named Aryan", "A girl named Diya", "An old man named Ramesh", "An old woman named Kamala".
- Use one-word first names in English letters, always spelled the same way. No two names may be alike.
- At most 3 people in the story and 2 in a scene. Use the name in every sentence, not "he" or "she".

MOVEMENTS (use only these; put the name first)
Rahul stands. | Rahul walks. | Rahul walks slowly. | Rahul walks towards Priya. | Rahul runs. | Rahul stops. | Rahul steps back. | Rahul turns around. | Rahul looks at Priya. | Rahul looks towards the door. | Rahul listens. | Rahul sits. | Rahul stands up. | Rahul jumps. | Rahul falls. | Rahul dances. | Rahul waves. | Rahul points at Priya. | Rahul nods. | Rahul shakes his head. | Rahul folds his arms. | Rahul hugs Priya. | Rahul shakes hands with Priya. | Rahul punches Priya. | Rahul opens the door.
- One movement in each sentence, two or three in each scene.
- Don't write anything else as a movement: no driving, eating, drinking, swimming, exercises, animals, cars, or things held in the hand. The program can't show them. Let a person or the narrator say it instead.
- Doors exist only indoors, and not in the news studio. Nobody can sit in the dark corridor.

FEELINGS (a sentence of its own, before the person speaks)
Rahul looks happy. | Rahul looks sad. | Rahul looks angry. | Rahul looks scared. | Rahul looks surprised. | Rahul looks confused. | Rahul laughs. | Rahul cries.

SPEECH
- Always like this, on its own line: Rahul says: "I am home."
- At most 12 words for each line, and one or two lines in each scene.
- For a voice over the picture: Narrator: "Nobody had opened that door for years."
- Numbers and short forms are written as words.
- About 45 spoken words for 30 seconds, 70 for 45 seconds, 90 for 60 seconds.

CAMERA (at most one in each scene, straight after the sentence it films)
The camera shows a wide shot. | The camera shows a close-up of Rahul. | The camera shows Rahul from a low angle. | The camera shows Rahul from behind. | The camera follows Rahul. | The camera moves closer to Rahul. | The camera zooms out. | The camera shakes. | The camera circles around Rahul.
- Use the words "camera", "shot", "title" and "music" only for these directions, nowhere else.

SOUND AND EFFECTS (a sentence of its own, only where it helps the story)
There is a knock on the door. | The door opens slowly. | The door slams. | The light flickers. | The light goes out. | Thunder is heard. | A phone rings. | A heartbeat is heard. | A strange noise is heard. | The wind blows. | Birds are heard. | A bell is heard. | Glass breaks. | A shadow appears behind the door. | Play a suspense sound. | The screen fades to black.
- The program chooses the background music from the genre.

STORY
- Scene 1 must make people curious in the first 3 seconds: a question, a surprise or a problem.
- Every scene changes something. No scene only describes.
- Put a twist or a strong feeling in the scene before the last.
- The last scene contains only: Display the title: THE TITLE.
- For news: every scene is in the news studio, one person named as the anchor speaks, two lines for each scene.

EXAMPLE
TITLE: THE LAST BUS
GENRE: ROMANCE

SCENE 1:
A man named Rohan stands on the street in the rain at night.
Rohan looks sad.
The camera moves closer to Rohan.
Narrator: "Rohan missed the last bus. Or so he thought."

SCENE 2:
A woman named Isha walks on the street in the rain at night.
Isha looks at Rohan.
Isha says: "You are still here?"
Rohan looks surprised.

SCENE 3:
Rohan stands on the street in the rain at night.
Rohan says: "I told you I would wait."
Isha looks happy.
Isha says: "The bus left an hour ago."

SCENE 4:
Isha stands on the street in the rain at night.
Rohan says: "I was never waiting for the bus."
Isha hugs Rohan.

SCENE 5:
Display the title: THE LAST BUS.

Before you answer, check your script against every rule and correct it.
```

## Check it in the app

- The app marks a scene when it wasn't sure about the place, the speaker or a sentence. Correct it there, or
  change the text and read the scene again.
- If a person appears twice in **People**, the name was spelled in two ways, such as `Priya` and `Priyaa`.
- If someone moves strangely, the sentence probably has a word with another meaning. Use a movement from the list.

## What works best

| Type | How well it fits | Tip |
|---|---|---|
| Horror, mystery, thriller | Best | One person, dark corridor or haunted house, little speech |
| Emotional, romance, drama | Good | Two people, close-ups, one hug or one strong line |
| Comedy | Good | Two people, a surprised face before the last line |
| News | Good | Short sentences, news studio only |
| Motivation in the gym | Partly | Narrator over standing, walking and running. Exercises can't be shown yet |
| Action | Partly | Run, jump, punch and fall only |
| Real people, products, cars, animals | Not possible | |

## Speech in Hindi, Marathi, Telugu or Tamil

Add this line to the prompt, with your language:

```text
LANGUAGE: Write every speech and Narrator line in Telugu, in Telugu letters, inside the quotes. Keep everything else in English, also the names and the word "says".
```

The app then speaks and shows subtitles in that language. The phone needs an offline voice for it, or you can
record the lines yourself. Scripts written fully in one of these languages work too, but less reliably.
