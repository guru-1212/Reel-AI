/**
 * Word lists the story reader looks for, per language. A pattern matches at the start of a word,
 * so "walk" also finds "walks" and "walking". Order matters: the first match wins.
 */
import type { ActionKind, EffectKind, Expression, Genre, Language, LightId, MoveKind, PlaceId, ShotKind, SoundId, Weather, Body, MusicId } from "./types";

type Table<T extends string> = Partial<Record<T, string>>;
export interface Words {
  place: Table<PlaceId>;
  light: Table<LightId>;
  weather: Table<Exclude<Weather, "none">>;
  action: Table<ActionKind>;
  mood: Table<Exclude<Expression, "neutral">>;
  sound: Table<SoundId>;
  effect: Table<EffectKind>;
  body: Table<Body>;
  /** Verbs of speech, for: Rahul says "…" */
  says: string;
  /** "named", "called" */
  named: string;
  scene: string;
  narrator: string;
  title: string;
  he: string;
  she: string;
  they: string;
  relation: string;
}

export const WORDS: Record<Language, Words> = {
  en: {
    place: {
      news_studio: "news studio|newsroom|news desk|news anchor|breaking news",
      haunted_house: "haunted|abandoned house|old mansion|creepy house|mansion|ruined house",
      dark_corridor: "corridor|hallway|passage|dark hall|tunnel",
      bedroom: "bedroom|her room|his room|my room|on the bed|in bed",
      living_room: "living room|sitting room|sofa|couch|drawing room|at home|the house|his house|her house|their house",
      kitchen: "kitchen|cooking|stove",
      office: "office|meeting room|workplace|boss|cubicle",
      school: "school|classroom|teacher|college|university",
      hospital: "hospital|clinic|doctor|ward|nurse",
      gym: "gym|workout|exercise|dumbbell|training hall",
      forest: "forest|jungle|woods|among the trees",
      park: "park|garden|playground|lawn",
      village: "village|farm|field|hut|countryside",
      city: "city|skyscraper|downtown|market|town square",
      street: "street|road|highway|footpath|sidewalk|bus stop|alley",
    },
    light: {
      horror: "eerie|dim light|flickering|creepy|pitch dark|pitch black",
      moonlight: "moonlight|moonlit|full moon|under the moon",
      night: "night|midnight|dark outside|late evening",
      sunset: "sunset|dusk|evening|golden hour|sunrise|dawn",
      day: "morning|afternoon|sunny|daylight|bright day|noon|daytime",
    },
    weather: {
      rain: "rain|raining|storm|downpour|drizzle",
      fog: "fog|mist|foggy|misty|haze",
      smoke: "smoke|smoky",
      dust: "dust|dusty|sandstorm",
    },
    action: {
      step_back: "steps? back|stepped back|backs? away|backed away|moves? back|stepping back",
      open_door: "opens? the door|opened the door|opening the door|opens? a door|opens? the gate",
      phone: "phone|calls? |called his|called her|on a call",
      handshake: "shakes? hands|shook hands|handshake|shaking hands",
      shake_head: "shakes? (?:his|her|their) head|shook (?:his|her|their) head|refuse",
      hug: "hugs?\\b|hugged|hugging|embrace",
      wave: "wave[sd]?\\b|waving",
      point: "point(?:s|ed|ing)? (?:at|to|towards?)",
      pickup: "picks? up|picked up|picking up|grab|lifts? ",
      run: "runs?\\b|ran\\b|running|rush|chase|escape|flee|sprint",
      fall: "falls?\\b|fell\\b|falling|collapse|faint",
      jump: "jump|leap",
      punch: "punch|fight|hits? |attack|slap|kick",
      sit: "sits?\\b|sat\\b|sitting|seated",
      stand: "stands? up|stood up|gets? up|got up",
      dance: "danc(?:e|es|ing|ed)\\b",
      nod: "nod",
      fold_arms: "folds? (?:his|her|their) arms|crosses (?:his|her|their) arms|crossed arms",
      stop: "stops?\\b|stopped|freezes?\\b|froze|halts?\\b",
      look: "looks?\\b|looked|looking|stares?\\b|stared|watch|sees?\\b|saw\\b|gaze|turns? (?:to|towards)|notice",
      turn: "turns?\\b|turned|turning",
      listen: "listen|hears?\\b|heard",
      walk: "walk|goes\\b|went\\b|enter|comes?\\b|came\\b|arrive|approach|stroll|leaves\\b|left the|step(?:s|ped)? (?:in|out|forward|towards)|return|follow",
      idle: "stands?\\b|stood\\b|standing|wait",
    },
    mood: {
      crying: "cry|cries|cried|weep|tears|sobs?|sobbing",
      laughing: "laugh|giggle|chuckle",
      scared: "fear|afraid|scared|terrified|frighten|panic|horrified|nervous|trembl|scream",
      angry: "angry|angrily|anger|furious|rage|shouts?|shouted|yell|annoyed",
      surprised: "surpris|shocked|astonish|amazed|gasps?|suddenly sees",
      confused: "confus|puzzled|wonder|strange noise|unsure",
      sad: "\\bsad|sorrow|lonely|heartbroken|grief|upset|miss(?:es|ed) (?:him|her)|disappoint",
      happy: "happy|happily|smil|joy|cheerful|glad|delighted|excited|proud|love",
    },
    sound: {
      final_hit: "final sound|final hit|ending sound",
      suspense_sting: "suspense|tension sound|dramatic sound|jump ?scare|sting",
      strange_noise: "strange (?:noise|sound)|weird (?:noise|sound)|noise",
      door_creak: "creak|door(?: slowly)? opens",
      door_close: "slams?|door (?:closes|shuts)",
      knock: "knock",
      whisper: "whisper",
      heartbeat: "heartbeat|heart (?:beats|pounds|races)",
      thunder: "thunder|lightning",
      rain: "rain|downpour|storm",
      wind: "wind|breeze",
      fire: "\\bfire\\b|flames|burning",
      birds: "birds|chirp",
      phone_ring: "phone rings|phone rang|ringing",
      glass: "glass (?:breaks|shatters)|shatter",
      crowd: "crowd|people cheering|applause",
      traffic: "traffic|cars pass|horn",
      bell: "bell",
      magic: "magic|spell|sparkle",
      thud: "thud|crash|bang",
    },
    effect: {
      lights_out: "lights? (?:goes|go|went|going) out|goes out|lights? (?:turns?|switch(?:es)?) off|power cut|blackout",
      flicker: "flicker",
      door_open: "door (?:slowly |suddenly )?(?:opens|opened|creaks open|swings open)|opens? (?:the|a) (?:door|gate)",
      door_close: "door (?:slowly |suddenly )?(?:closes|closed|shuts|slams)",
      fade_out: "fades? to black|fades? out|screen goes (?:black|dark)",
      fade_in: "fades? in\\b",
      lightning: "lightning",
      fire: "\\bfire\\b|flames|burning",
      flash: "flash",
    },
    body: {
      old_man: "old man|grandfather|grandpa|elderly man|uncle",
      old_woman: "old woman|grandmother|grandma|elderly woman",
      girl: "little girl|young girl|\\bgirl\\b|daughter",
      boy: "little boy|young boy|\\bboy\\b|\\bson\\b|\\bchild\\b|\\bkid\\b",
      woman: "\\bwoman\\b|\\blady\\b|mother|\\bmom\\b|sister|wife|aunt|queen|girlfriend|nurse|princess|actress",
      man: "\\bman\\b|father|\\bdad\\b|brother|husband|\\bguy\\b|king|boyfriend|policeman|soldier|prince",
    },
    says: "says?|said|asks?|asked|shouts?|shouted|whispers?|whispered|replies|replied|answers?|answered|yells?|yelled|screams?|screamed|cries|cried|tells|told|exclaims?|exclaimed|mutters?|muttered|adds|added|speaks?",
    named: "named|called|whose name is|name is",
    scene: "scene|chapter|part",
    narrator: "narrator|narration|voice ?over|v\\.?o\\.?",
    title: "title",
    he: "he|him|his",
    she: "she|her|hers",
    they: "they|them|both",
    relation: "sister|brother|mother|father|friend|wife|husband|son|daughter|boss|teacher|neighbour|neighbor|uncle|aunt|grandfather|grandmother|girlfriend|boyfriend|cousin",
  },
  hi: {
    place: {
      news_studio: "समाचार|न्यूज़|न्यूज", haunted_house: "भूतिया|भुतहा|हवेली|खंडहर", dark_corridor: "गलियार|सुरंग", bedroom: "बेडरूम|शयनकक्ष|बिस्तर|कमरे",
      living_room: "बैठक|सोफ|घर", kitchen: "रसोई|किचन", office: "ऑफिस|दफ्तर|कार्यालय", school: "स्कूल|विद्यालय|कक्षा|पाठशाला", hospital: "अस्पताल|हॉस्पिटल",
      gym: "जिम|कसरत|व्यायाम", forest: "जंगल|वन में", park: "पार्क|बगीच|बाग", village: "गाँव|गांव|खेत", city: "शहर|बाज़ार|बाजार", street: "सड़क|गली|रास्त",
    },
    light: { moonlight: "चाँदनी|चांदनी|चाँद|चांद", night: "रात|अंधेर|अँधेर", sunset: "शाम|सूर्यास्त|सुबह-सुबह", day: "सुबह|दिन|दोपहर|धूप" },
    weather: { rain: "बारिश|बरसात|तूफान|तूफ़ान", fog: "कोहर|धुंध", smoke: "धुआँ|धुआं", dust: "धूल" },
    action: {
      step_back: "पीछे हट|पीछे हो", open_door: "दरवाज़ा खोल|दरवाजा खोल", phone: "फ़ोन|फोन", handshake: "हाथ मिला", hug: "गले लग|गले मिल", wave: "हाथ हिला", point: "इशारा",
      pickup: "उठात|उठाय|उठा ल", run: "भाग|दौड़", fall: "गिर", jump: "कूद|उछल", punch: "मार|लड़|मुक्क", sit: "बैठ", stand: "खड़ा हो|खड़ी हो|उठ", dance: "नाच", nod: "सिर हिला",
      stop: "रुक|ठहर", look: "देख|घूर", turn: "मुड़", listen: "सुन", walk: "चल|जात|गया|गई|आत|आया|आई|पहुँच|पहुंच", idle: "खड़",
    },
    mood: { crying: "रो रह|रोत|रोने|आँसू|आंसू", laughing: "हँस|हंस", scared: "डर|घबर|भयभीत|काँप|कांप", angry: "गुस्स|क्रोध|चिल्ल", surprised: "हैरान|चौंक|आश्चर्य", confused: "उलझन|सोच में", sad: "दुखी|उदास|दुःख", happy: "खुश|मुस्कुर|प्रसन्न" },
    sound: { strange_noise: "अजीब आवाज|अजीब आवाज़|आवाज़|आवाज", knock: "दस्तक|खटखट", thunder: "बिजली कड़क|गरज", rain: "बारिश|बरसात", wind: "हवा", birds: "पक्षी|चिड़िय", phone_ring: "फ़ोन बज|फोन बज|घंटी" },
    effect: { lights_out: "बत्ती बुझ|लाइट बंद|लाइट चली|बत्ती गुल", flicker: "टिमटिमा", door_open: "दरवाज़ा (?:धीरे-धीरे |धीरे धीरे |अपने आप )*खुल|दरवाजा (?:धीरे-धीरे |धीरे धीरे |अपने आप )*खुल|दरवाज़ा खोल|दरवाजा खोल", door_close: "दरवाज़ा बंद|दरवाजा बंद", fire: "आग" },
    body: { old_man: "बूढ़ा|दादा|नाना|बुज़ुर्ग", old_woman: "बूढ़ी|दादी|नानी", girl: "लड़की|बेटी|बच्ची", boy: "लड़का|बेटा|बच्चा", woman: "औरत|महिला|माँ|मां|बहन|पत्नी|रानी", man: "आदमी|पिता|भाई|पति|राजा|युवक" },
    says: "कहता है|कहती है|कहते हैं|कहा|बोला|बोली|बोलता है|बोलती है|पूछा|पूछता है|पूछती है|चिल्लाया|चिल्लाई|फुसफुसाया",
    named: "नाम का|नाम की|नामक", scene: "दृश्य|सीन|भाग", narrator: "कथावाचक|सूत्रधार|नैरेटर", title: "शीर्षक",
    he: "वह|वो|उसने|उसे|उसका|उसकी", she: "वह|वो|उसने|उसे", they: "वे|दोनों|उन्होंने", relation: "बहन|भाई|माँ|मां|पिता|दोस्त|पत्नी|पति|बेटा|बेटी",
  },
  mr: {
    place: {
      news_studio: "बातम्या|न्यूज", haunted_house: "झपाटलेल|वाडा|वाड्यात", dark_corridor: "बोळ|कॉरिडॉर|बोगद", bedroom: "बेडरूम|शयनगृह|खोली", living_room: "दिवाणखान|घर", kitchen: "स्वयंपाकघर", office: "ऑफिस|कार्यालय",
      school: "शाळ|वर्ग", hospital: "रुग्णालय|हॉस्पिटल|दवाखान", gym: "जिम|व्यायाम", forest: "जंगल|अरण्य|रान", park: "बाग|उद्यान", village: "गाव|शेत", city: "शहर|बाजार", street: "रस्त|गल्ली",
    },
    light: { moonlight: "चांदण|चंद्र", night: "रात्र|अंधार", sunset: "संध्याकाळ|सूर्यास्त", day: "सकाळ|दिवस|दुपार|ऊन" },
    weather: { rain: "पाऊस|पावस|वादळ", fog: "धुक", smoke: "धूर", dust: "धूळ" },
    action: {
      step_back: "मागे सर|मागे हट", open_door: "दरवाजा उघडत|दार उघडत", phone: "फोन", handshake: "हस्तांदोलन|हात मिळव", hug: "मिठी", wave: "हात हलव", point: "बोट दाखव", pickup: "उचल", run: "धाव|पळ", fall: "पड", jump: "उडी",
      punch: "मार|लढ", sit: "बस", stand: "उभा राह|उभी राह|उठ", dance: "नाच", nod: "मान हलव", stop: "थांब", look: "पाह|बघ", turn: "वळ", listen: "ऐक", walk: "चाल|जात|गेल|येत|आल|पोहोच", idle: "उभ",
    },
    mood: { crying: "रडत|रडू|अश्रू", laughing: "हस", scared: "घाबर|भीत|भिती", angry: "राग|चिड|ओरड", surprised: "आश्चर्य|दचक", confused: "गोंधळ", sad: "दुःखी|दुखी|उदास", happy: "आनंद|खूश" },
    sound: { strange_noise: "विचित्र आवाज|आवाज", knock: "टकटक", thunder: "वीज|गडगड", rain: "पाऊस", wind: "वार", birds: "पक्षी", phone_ring: "फोन वाज|घंटा" },
    effect: { lights_out: "दिवा विझ|लाईट गेल|लाईट जात", flicker: "लुकलुक|मिणमिण", door_open: "(?:दरवाजा|दार) (?:हळूहळू |हळू हळू |आपोआप )*उघड", door_close: "(?:दरवाजा|दार) बंद", fire: "आग" },
    body: { old_man: "म्हातारा|आजोबा", old_woman: "म्हातारी|आजी", girl: "मुलगी", boy: "मुलगा", woman: "बाई|स्त्री|आई|बहीण|पत्नी|राणी|महिला", man: "माणूस|वडील|भाऊ|नवरा|राजा|पुरुष" },
    says: "म्हणतो|म्हणते|म्हणाला|म्हणाली|विचारतो|विचारते|विचारले|ओरडला|ओरडली|बोलला|बोलली",
    named: "नावाचा|नावाची", scene: "दृश्य|सीन|भाग", narrator: "निवेदक|सूत्रधार", title: "शीर्षक",
    he: "तो|त्याने|त्याला|त्याचा", she: "ती|तिने|तिला|तिचा", they: "ते|दोघे|त्यांनी", relation: "बहीण|भाऊ|आई|वडील|मित्र|मैत्रीण|पत्नी|नवरा",
  },
  te: {
    place: {
      news_studio: "వార్తల|న్యూస్", haunted_house: "దెయ్యాల|భూతాల|పాడుబడిన|కోట", dark_corridor: "కారిడార్|సొరంగ|నడవ", bedroom: "పడకగది|బెడ్‌రూమ్|గదిలో", living_room: "హాల్|ఇంట్లో|ఇంటి|ఇల్లు", kitchen: "వంటగది|వంటింట్లో",
      office: "ఆఫీస్|ఆఫీసు|కార్యాలయ", school: "పాఠశాల|స్కూల్|బడి|తరగతి", hospital: "ఆసుపత్రి|హాస్పిటల్|ఆస్పత్రి", gym: "జిమ్|వ్యాయామ", forest: "అడవి", park: "పార్క్|తోట", village: "ఊరు|ఊరి|గ్రామ|పల్లె|పొలం", city: "నగర|పట్టణ|సిటీ|బజారు", street: "రోడ్డు|వీధి|దారి",
    },
    light: { moonlight: "వెన్నెల|చంద్ర", night: "రాత్రి|చీకటి", sunset: "సాయంత్ర|సూర్యాస్తమయ", day: "ఉదయ|పగలు|మధ్యాహ్న|ఎండ" },
    weather: { rain: "వర్ష|వాన|తుఫాను", fog: "పొగమంచు", smoke: "పొగ", dust: "దుమ్ము" },
    action: {
      step_back: "వెనక్కి", open_door: "తలుపు తెరిచ|తలుపు తీస|తలుపు తీశ", phone: "ఫోన్", handshake: "కరచాలన|చేయి కలిప", hug: "కౌగిలి", wave: "చేయి ఊప", point: "చూపిస్త", pickup: "తీసుకు|ఎత్త", run: "పరుగ|పరిగ|పారిపో", fall: "పడిపో|కింద పడ", jump: "దూక|గెంత",
      punch: "కొట్ట|కొడ|పోరా", sit: "కూర్చు|కూర్చొ", stand: "లేచ|నిలబడ", dance: "నృత్య|డాన్స్|నాట్య", nod: "తల ఊప", stop: "ఆగ", look: "చూస|చూశ|చూడ", turn: "తిరిగ|తిరుగ", listen: "విన|వింట", walk: "నడ|వెళ|వెళ్|వస్త|వచ్చ|చేరు", idle: "నిలబడ|నిల్చు",
    },
    mood: { crying: "ఏడ|కన్నీ", laughing: "నవ్వ|నవ్వు", scared: "భయ|వణ", angry: "కోప|అరిచ|అరుస", surprised: "ఆశ్చర్య|షాక్", confused: "అయోమయ|గందరగోళ", sad: "బాధ|విచార|దుఃఖ", happy: "సంతోష|ఆనంద" },
    sound: { strange_noise: "వింత శబ్ద|శబ్ద", knock: "తలుపు తట్ట", thunder: "ఉరుమ|పిడుగు", rain: "వర్ష|వాన", wind: "గాలి", birds: "పక్షు", phone_ring: "ఫోన్ మోగ|గంట" },
    effect: { lights_out: "లైట్ ఆరి|దీపం ఆరి|కరెంట్ పో|లైట్లు ఆరి", flicker: "మిణుకు", door_open: "తలుపు (?:నెమ్మదిగా |మెల్లగా |దానంతట అదే |తనంతట తానే )*(?:తెరుచు|తెరిచ|తీస|తీశ)", door_close: "తలుపు మూ", fire: "మంట|నిప్పు" },
    body: { old_man: "ముసలాయన|ముసలి వాడు|తాత|వృద్ధుడు", old_woman: "ముసలమ్మ|ముసలావిడ|అమ్మమ్మ|నానమ్మ|వృద్ధురాలు", girl: "అమ్మాయి|పాప|కూతురు", boy: "అబ్బాయి|బాబు|కొడుకు|పిల్లవాడు", woman: "మహిళ|స్త్రీ|అమ్మ|అక్క|చెల్లి|భార్య|రాణి|ఆవిడ", man: "మనిషి|వ్యక్తి|నాన్న|అన్న|తమ్ముడు|భర్త|రాజు|యువకుడు" },
    says: "అన్నాడు|అన్నది|అంది|అంటాడు|అంటుంది|చెప్పాడు|చెప్పింది|అడిగాడు|అడిగింది|అరిచాడు|అరిచింది",
    named: "అనే|పేరు గల", scene: "సన్నివేశం|సీన్|దృశ్యం|భాగం", narrator: "వ్యాఖ్యాత|కథకుడు", title: "శీర్షిక",
    he: "అతను|అతడు|అతనికి|అతని|వాడు", she: "ఆమె|ఆమెకు|ఆవిడ", they: "వాళ్ళు|వాళ్లు|వారు|ఇద్దరూ", relation: "అక్క|చెల్లి|అన్న|తమ్ముడు|అమ్మ|నాన్న|స్నేహితుడు|స్నేహితురాలు|భార్య|భర్త",
  },
  ta: {
    place: {
      news_studio: "செய்தி|நியூஸ்", haunted_house: "பேய் வீடு|பேய் வீட்ட|பாழடைந்த|பங்களா", dark_corridor: "தாழ்வார|நடைபாதை|சுரங்க", bedroom: "படுக்கையறை|அறையில்", living_room: "வரவேற்பறை|வீட்டில்|வீட்டு|வீடு", kitchen: "சமையலறை|சமையல்",
      office: "அலுவலக|ஆபீஸ்", school: "பள்ளி|வகுப்ப", hospital: "மருத்துவமனை|ஆஸ்பத்திரி", gym: "ஜிம்|உடற்பயிற்சி", forest: "காடு|காட்ட|வனத்த", park: "பூங்கா|தோட்ட", village: "கிராம|வயல்", city: "நகர|சந்தை", street: "சாலை|தெரு|ரோடு",
    },
    light: { moonlight: "நிலவொளி|நிலா|நிலவு", night: "இரவு|இருட்ட|இருள்", sunset: "மாலை|சூரிய அஸ்தமன", day: "காலை|பகல்|மதிய|வெயில்" },
    weather: { rain: "மழை|புயல்", fog: "மூடுபனி|பனிமூட்ட", smoke: "புகை", dust: "தூசி" },
    action: {
      step_back: "பின்வாங்க|பின்னால்", open_door: "கதவைத் திற|கதவை திற", phone: "போன்|தொலைபேசி", handshake: "கை குலுக்க|கைகுலுக்க", hug: "கட்டிப்பிடி|அணை", wave: "கையசை|கை அசை", point: "சுட்டிக்காட்ட", pickup: "எடுக்க|எடுத்த|தூக்க", run: "ஓடு|ஓடி|ஓட", fall: "விழு|விழ", jump: "குதி",
      punch: "அடி|சண்டை|தாக்க", sit: "உட்கார்|அமர்", stand: "எழுந்", dance: "நடன|ஆடு", nod: "தலையசை|தலை அசை", stop: "நிறுத்த|நிற்க|நின்ற", look: "பார்", turn: "திரும்ப|திரும்பி", listen: "கேட்க|கேட்ட", walk: "நட|செல்|சென்ற|வருகி|வந்த|போகி|போன", idle: "நிற்",
    },
    mood: { crying: "அழு|அழ|கண்ணீர்", laughing: "சிரி", scared: "பய|நடுங்", angry: "கோப|கத்த", surprised: "ஆச்சரிய|அதிர்ச்சி|திடுக்", confused: "குழப்ப", sad: "சோக|வருத்த", happy: "மகிழ்ச்சி|சந்தோஷ|மகிழ்" },
    sound: { strange_noise: "விசித்திரமான சத்த|சத்த|ஒலி", knock: "கதவைத் தட்ட|கதவை தட்ட", thunder: "இடி|மின்னல்", rain: "மழை", wind: "காற்று", birds: "பறவை", phone_ring: "போன் ஒலி|மணி" },
    effect: { lights_out: "விளக்கு அணை|லைட் அணை|மின்சாரம் போ", flicker: "மினுமினு|மின்னி", door_open: "கதவு (?:மெதுவாக |தானாக |தானாகவே )*திற|கதவை(?:த்)? திற", door_close: "கதவு மூட", fire: "நெருப்பு|தீப்பி" },
    body: { old_man: "முதியவர்|தாத்தா|வயதான மனிதர்", old_woman: "பாட்டி|மூதாட்டி", girl: "சிறுமி|மகள்|பெண் குழந்தை", boy: "சிறுவன்|மகன்|பையன்", woman: "பெண்|அம்மா|அக்கா|தங்கை|மனைவி|ராணி", man: "மனிதன்|ஆண்|அப்பா|அண்ணன்|தம்பி|கணவன்|ராஜா|இளைஞன்" },
    says: "சொன்னான்|சொன்னாள்|சொல்கிறான்|சொல்கிறாள்|கேட்டான்|கேட்டாள்|கேட்கிறான்|கேட்கிறாள்|என்றான்|என்றாள்|கத்தினான்|கத்தினாள்",
    named: "என்ற|எனும்", scene: "காட்சி|பகுதி", narrator: "கதைசொல்லி|வர்ணனையாளர்", title: "தலைப்பு",
    he: "அவன்|அவர்|அவனுக்கு|அவனது", she: "அவள்|அவளுக்கு|அவளது", they: "அவர்கள்|இருவரும்", relation: "அக்கா|தங்கை|அண்ணன்|தம்பி|அம்மா|அப்பா|நண்பன்|தோழி|மனைவி|கணவன்",
  },
};

/** Camera directions are written in English in most scripts, whatever the story's language. */
export const CAMERA_WORDS = "camera|shot|close-?up|zoom|angle|కెమెరా|कैमरा|कॅमेरा|கேமரா";
export const SHOT_WORDS: [ShotKind, RegExp][] = [
  ["over_shoulder", /over[- ]the[- ]shoulder/i],
  ["medium_close", /medium close/i],
  ["close", /close-?up|closeup|close shot|tight/i],
  ["behind", /from behind|behind (?:him|her|them)|back view/i],
  ["low", /low[- ]angle|from below/i],
  ["high", /high[- ]angle|from above|bird'?s? ?eye|overhead/i],
  ["wide", /wide|establishing|long shot|whole (?:room|place)/i],
  ["medium", /medium|mid shot/i],
];
export const MOVE_WORDS: [MoveKind, RegExp][] = [
  ["follow", /follow|track(?:s|ing)/i],
  ["pull_out", /zooms? out|pulls? (?:out|back)|dolly out/i],
  ["push_in", /zoom|dolly|push(?:es)? in|moves? (?:in|closer)|moves? to a (?:medium )?close/i],
  ["shake", /shak(?:e|es|ing|y)/i],
  ["pan", /\bpans?\b|panning/i],
  ["tilt", /tilt/i],
  ["orbit", /orbit|circles?|rotates?|around (?:him|her|them)/i],
  ["handheld", /hand-?held/i],
];

export const GENRE_WORDS: [Genre, RegExp][] = [
  ["news", /breaking news|news anchor|headline|reporter|समाचार|వార్త|செய்தி|बातम्या/i],
  ["horror", /horror|ghost|haunted|demon|creepy|corpse|भूत|दెయ్యం|దెయ్య|பேய்|झपाटले/i],
  ["thriller", /thriller|murder|killer|kidnap|chase|stalker/i],
  ["mystery", /mystery|detective|clue|secret|missing|रहस्य|రహస్య|மர்ம/i],
  ["comedy", /comedy|funny|joke|laugh|मज़ेदार|हास्य|హాస్య|நகைச்சுவை/i],
  ["romance", /romance|love|kiss|marry|प्यार|प्रेम|ప్రేమ|காதல்/i],
  ["fantasy", /fantasy|magic|dragon|wizard|kingdom|fairy|जादू|మాయ|மந்திர/i],
  ["action", /action|fight|explosion|battle|लड़ाई|పోరాట|சண்டை/i],
  ["adventure", /adventure|treasure|journey|explore|quest/i],
  ["emotional", /emotional|tears|crying|goodbye|died|death|आँसू|కన్నీ|கண்ணீர்/i],
];

export const MUSIC_FOR: Record<Genre, MusicId> = {
  horror: "horror", thriller: "suspense", comedy: "happy", emotional: "emotional", action: "action", mystery: "mystery", fantasy: "fantasy",
  romance: "romance", adventure: "adventure", drama: "drama", news: "news",
};

/** Common Indian first names, to choose a man or a woman when the story doesn't say. */
export const MEN = "rahul raj ravi arjun amit vijay suresh ramesh rohit karan vikram aditya sanjay ajay anil sunil manoj krishna rama ram shyam kiran sai mahesh ganesh prakash deepak rakesh nikhil varun akash rohan aryan kabir dev om hari gopal mohan sohan john david tom jack sam alex max ben peter".split(" ");
export const WOMEN = "priya anjali meera sita gita radha pooja neha kavya divya sneha asha lakshmi swathi swati riya ananya aisha nisha rani sunita kavita maya tara lata deepa rekha shreya isha diya mary anna sara sarah emma lily rose lucy jane kate".split(" ");
