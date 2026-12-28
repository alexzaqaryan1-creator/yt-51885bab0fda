export const PERSONALITY_TYPES = ['cheerful', 'grumpy', 'elderly', 'student', 'tourist', 'worker', 'parent'];

const WEIGHTS = [0.18, 0.14, 0.18, 0.16, 0.08, 0.16, 0.1];

export const TRAITS = {
  cheerful: { chatty: 1.3, patience: 1.4, sensitivity: 0.8, tip: 0.1, label: { hy: 'Ուրախ ուղևոր', en: 'Cheerful passenger' } },
  grumpy: { chatty: 1.1, patience: 0.6, sensitivity: 1.3, tip: 0.01, label: { hy: 'Դժգոհ ուղևոր', en: 'Grumpy passenger' } },
  elderly: { chatty: 1.2, patience: 1.0, sensitivity: 1.5, tip: 0.05, label: { hy: 'Տարեց ուղևոր', en: 'Elderly passenger' } },
  student: { chatty: 0.8, patience: 0.8, sensitivity: 0.8, tip: 0.02, label: { hy: 'Ուսանող', en: 'Student' } },
  tourist: { chatty: 1.0, patience: 1.3, sensitivity: 0.9, tip: 0.14, label: { hy: 'Զբոսաշրջիկ', en: 'Tourist' } },
  worker: { chatty: 0.9, patience: 0.9, sensitivity: 0.7, tip: 0.04, label: { hy: 'Բանվոր', en: 'Worker' } },
  parent: { chatty: 0.9, patience: 1.0, sensitivity: 1.4, tip: 0.05, label: { hy: 'Ծնող երեխայի հետ', en: 'Parent with a child' } }
};

export function personalityFor(seed) {
  let x = ((seed >>> 0) * 2654435761) >>> 0;
  x ^= x >>> 15;
  const u = (x >>> 0) / 4294967296;
  let acc = 0;
  for (let i = 0; i < PERSONALITY_TYPES.length; i++) {
    acc += WEIGHTS[i];
    if (u < acc) {
      return PERSONALITY_TYPES[i];
    }
  }
  return PERSONALITY_TYPES[0];
}

const HY = {
  cheerful: {
    greet: ['Բարև ձեզ, վարորդ ջան!', 'Բարի օր ձեզ!', 'Օրը բարի, վարպետ ջան', 'Բարև, բարև, ինչ լավ եղանակ ա'],
    thanks: ['Շնորհակալ եմ, լավ քշեցիք!', 'Ապրեք, վարորդ ջան, հաճելի էր', 'Մերսի, բարի աշխատանք!', 'Էսպիսի վարորդ վաղուց չէի տեսել, ապրեք'],
    rough: ['Էս անգամ ներում եմ, բայց կամաց, էլի', 'Լավ, ոչինչ, բայց մի քիչ մեղմ'],
    late: ['Մի քիչ ուշանում ենք, բայց ոչինչ', 'Լավ, էլի կհասնենք, մի նեղվեք'],
    smalltalk: ['Երևանը գարնանը ամենասիրունն ա', 'Երեկոյան Հանրապետության հրապարակ եմ գնում, երգող շատրվանները նայելու', 'Էսօր Արարատը ոնց ա երևում, տեսա՞ք', 'Վերնիսաժ եմ գնում, ընկերոջս նվեր պիտի առնեմ', 'Կասկադի վրայից ամբողջ քաղաքը երևում ա, սիրում եմ էնտեղ']
  },
  grumpy: {
    greet: ['Հը՛մ', 'Էլի ուշացավ ավտոբուսը', 'Վերջապես եկավ'],
    thanks: ['Լավ, իջնում եմ', 'Վերջապես հասանք', 'Հը՛մ, լավ'],
    rough: ['Էս ի՞նչ քշել ա, ամբողջ ճանապարհը ցնցվեցինք', 'Ես էս ավտոբուսով էլ չեմ նստի', 'Բողոք եմ գրելու, իմացեք'],
    late: ['Քսան րոպե կանգառում սպասում էի!', 'Էս ի՞նչ ժամացույցով եք աշխատում', 'Գործից ուշանում եմ, էլի, էս ի՞նչ ա'],
    smalltalk: ['Գները էլի բարձրացել են…', 'Էս խցանումները վերջ չունեն', 'Առաջ ավելի լավ էր, ասում եմ ձեզ', 'Էս ճանապարհը երբ պիտի վերանորոգեն, չգիտեմ'],
    rain: ['Էս անձրևն էլ էր պակաս', 'Թրջվեցի մինչև ոսկորներս', 'Ամեն անգամ անձրևին ավտոբուսն ուշանում ա'],
    snow: ['Էլի ձյուն, էլի խցանում', 'Էս սառույցին ո՞վ ա աղ լցնելու', 'Ձմեռը չեմ սիրում, վերջ'],
    fog: ['Էս մառախուղից ոչինչ չի երևում, կամաց քշեք', 'Մառախուղ ա, մենք էլ՝ ինչպես միշտ, ուշանում ենք'],
    night: ['Էս ժամին արդեն պետք ա տանը լինեի', 'Գիշերը ավտոբուս չես գտնի, մի հատ էս ա մնացել']
  },
  elderly: {
    greet: ['Բարև, որդի ջան', 'Աստված պահի, տղա ջան', 'Բարի օր, բալա ջան'],
    thanks: ['Ապրես, բալա ջան, Աստված պահի', 'Շնորհակալ եմ, որդի, կամաց քշեցիր, ապրես', 'Աստված քեզ պահի, լավ տղա ես'],
    rough: ['Վա՜յ, ծնկներս… կամաց, բալա ջան', 'Որդի ջան, տարիքավոր մարդիկ կան, կամաց', 'Ա՜յ տղա, ոնց ես քշում…'],
    late: ['Շուկա էի ուզում հասնել, մինչև փակվի', 'Թոռանս դպրոցից պիտի վերցնեմ, ուշացա', 'Էսքան սպասեցի, ոտքերս ցավեցին'],
    smalltalk: ['Մեր ժամանակ տրոլեյբուսներն ամեն տեղ էին գնում', 'Էս փողոցներով առաջ տրամվայ էր գնում', 'Շուկայից եմ գալիս, ձմեռվա համար պահածո պիտի սարքեմ', 'Թոռս արտասահմանից ա գալիս, տունը պիտի մաքրեմ', 'Ջահել, տեղ կտա՞ս նստեմ']
  },
  student: {
    greet: ['Բարև', 'Բարև ձեզ'],
    thanks: ['Մերսի', 'Շնորհակալություն, բարի օր', 'Մերսի, վարորդ ջան'],
    rough: ['Սուրճս թափվեց…', 'Ուֆ, հեռախոսս ընկավ', 'Վա՜յ, կոնսպեկտներս…'],
    late: ['Դասից ուշանում եմ, էլի…', 'Քննությունից ուշանում եմ…', 'Դասախոսը ներս չի թողնի'],
    smalltalk: ['Էսօր քննություն ունեմ, ոչինչ չեմ սովորել', 'Կասկադում վաղը համերգ կա, գալու ե՞ս', 'Գրադարանում եմ նստելու մինչև երեկո', 'Էս ամառ սարեր եմ ուզում գնալ, Արագած']
  },
  tourist: {
    greet: ['Բարև… ճի՞շտ եմ ասում', 'Hello… բարև ձեզ!'],
    thanks: ['Thank you… շնորհակալություն!', 'Շնորհակալություն, շատ բարի եք', 'Merci, շատ գեղեցիկ քաղաք ա'],
    rough: ['Wow… ինչ ճանապարհներ…', 'Ոնց որ ատրակցիոնում լինեի'],
    late: ['Թանգարանը չի՞ փակվի, ինչ եք կարծում', 'Էքսկուրսիայից ուշանում եմ'],
    smalltalk: ['Ձեր քաղաքը վարդագույն ա, շատ սիրուն ա', 'Արարատն իսկապես էդքան մո՞տ ա', 'Վաղը Գառնի ու Գեղարդ եմ ուզում գնալ', 'Մատենադարանը պետք ա տեսնել, ասում են', 'Էստեղ ամեն տեղ ծիրան ա, սիրում եմ']
  },
  worker: {
    greet: ['Բարև, ախպեր', 'Ողջույն, վարպետ', 'Բարև, վարպետ ջան'],
    thanks: ['Ապրես, ախպեր, լավ քշեցիր', 'Բարի աշխատանք, վարպետ', 'Մերսի, ախպեր ջան'],
    rough: ['Ախպեր, քար չենք տանում, էլի', 'Վարպետ ջան, մեղմ', 'Ախպեր, էդքան կտրուկ մի արգելակի'],
    late: ['Հերթափոխից ուշանում եմ, ախպեր', 'Շինհրապարակ եմ գնում, պետը կբարկանա', 'Էսօր էլի ուշանում ենք, ախպեր'],
    smalltalk: ['Էս ճանապարհը նորից են փորում…', 'Էսօր ֆուտբոլ կա, մերոնք են խաղում', 'Ամբողջ օրը կանգնած եմ, գոնե մի քիչ նստեմ', 'Էս շենքը մենք ենք սարքել, տեսնո՞ւմ ես']
  },
  parent: {
    greet: ['Բարև ձեզ, երեխայի հետ եմ, կամաց կքշե՞ք', 'Բարև, բալես, վարորդ քեռուն բարևի'],
    thanks: ['Շնորհակալ եմ, երեխան նույնիսկ քնեց', 'Ապրեք, շատ զգույշ էիք քշում', 'Բալես, ասա՝ շնորհակալություն'],
    rough: ['Երեխա եմ գրկել, մի քիչ զգույշ, խնդրում եմ', 'Վա՜յ, բալես վախեցավ', 'Կամաց, էլի, երեխան լաց ա լինում'],
    late: ['Մանկապարտեզից ուշանում ենք', 'Բժշկի մոտ ենք գնում, հերթից կմնանք'],
    smalltalk: ['Կենդանաբանական այգի ենք գնում', 'Տե՛ս, բալես, ավտոբուսը ինչ մեծ ա', 'Բալես առաջին անգամ ա ավտոբուս նստում', 'Մանկական երկաթուղի ենք գնում, Հրազդանի կիրճ']
  },
  any: {
    rain: ['Էս ի՞նչ անձրև ա', 'Հովանոցս տանը մնաց', 'Գոնե ավտոբուսում չոր ա', 'Անձրևից հետո Երևանն ավելի գեղեցիկ ա', 'Վարորդ ջան, ջրափոսերով կամաց, մարդկանց չթրջեք'],
    snow: ['Վա՜յ, ձյուն ա գալիս', 'Ճանապարհը սառած ա, զգույշ, վարորդ ջան', 'Ձյուն ա, Նոր տարվա տրամադրություն ա', 'Էս ցրտին գոնե ավտոբուսը տաք ա'],
    fog: ['Էս մառախուղից ոչինչ չի երևում', 'Զգույշ, վարորդ ջան, ոչինչ չի երևում', 'Ոնց որ ամպերի մեջ լինենք'],
    night: ['Ուշ ա, լավ ա գոնե ավտոբուսը կա', 'Վերջին ավտոբուսն ա՞', 'Գիշերով Երևանը շատ սիրուն ա'],
    crowded: ['Մի քիչ առաջ անցեք, էլի, տեղ կա', 'Ոնց որ սարդինաների տուփ լինենք', 'Վարորդ ջան, էլ տեղ չկա', 'Ետևում տեղ կա, անցեք, էլի'],
    question: ['Վարորդ ջան, հաջորդ կանգառը որն ա՞', 'Կասկադին մոտ կկանգնե՞ք', 'Շուկային մոտ կանգառ կա՞', 'Էս ավտոբուսը կենտրոնով ա գնում, չէ՞'],
    tip: ['Վարորդ ջան, մանրը պետք չի', 'Վերցրեք, վարորդ ջան, լավ եք քշում', 'Սա էլ ձեզ, լավ վարորդ եք']
  }
};

const EN = {
  cheerful: {
    greet: ['Hello, driver!', 'Good day to you!', 'Morning, boss', 'Hello, hello, what lovely weather'],
    thanks: ['Thank you, lovely driving!', 'Thanks, driver, that was nice', 'Merci, have a good shift!', 'Haven\'t had a driver like you in ages, thank you'],
    rough: ['I\'ll forgive you this time, but gently, please', 'Okay, no harm done, but a bit smoother'],
    late: ['We\'re a bit late, but never mind', 'We\'ll get there, don\'t worry'],
    smalltalk: ['Yerevan is at its prettiest in spring', 'I\'m going to Republic Square tonight to see the singing fountains', 'Did you see how clear Ararat is today?', 'I\'m off to the Vernissage, I need a present for a friend', 'You can see the whole city from the top of the Cascade, I love it there']
  },
  grumpy: {
    greet: ['Hmph', 'Late again, this bus', 'Finally it shows up'],
    thanks: ['Fine, I\'m getting off', 'Finally we got here', 'Hmph, okay'],
    rough: ['What kind of driving is this, we were shaken the whole way', 'I\'m never taking this bus again', 'I\'ll be writing a complaint, just so you know'],
    late: ['I waited twenty minutes at that stop!', 'What clock are you working by?', 'I\'m late for work, what is this'],
    smalltalk: ['Prices went up again…', 'These traffic jams never end', 'It was better before, I\'m telling you', 'When will they ever repair this road'],
    rain: ['As if this rain was all we needed', 'Soaked to the bone', 'Every time it rains the bus is late'],
    snow: ['Snow again, traffic jams again', 'Who\'s going to salt this ice, I wonder', 'I can\'t stand winter, that\'s all'],
    fog: ['Can\'t see a thing in this fog, drive slowly', 'Fog, and we\'re late as usual'],
    night: ['I should have been home by now', 'You won\'t find a bus at night, this is the only one left']
  },
  elderly: {
    greet: ['Hello, son', 'God bless you, young man', 'Good day, dear'],
    thanks: ['Thank you, dear, God bless', 'Thank you, son, you drove gently, well done', 'God keep you, you\'re a good lad'],
    rough: ['Oh, my knees… gently, dear', 'Son, there are elderly people on board, slowly', 'Oh my, how are you driving…'],
    late: ['I wanted to reach the market before it closes', 'I have to pick my grandson up from school, I\'m late', 'I waited so long, my legs hurt'],
    smalltalk: ['In my day trolleybuses went everywhere', 'Trams used to run along these streets', 'I\'m coming from the market, I have preserves to make for the winter', 'My grandson is coming from abroad, I need to clean the house', 'Young man, would you give me your seat?']
  },
  student: {
    greet: ['Hi', 'Hello'],
    thanks: ['Thanks', 'Thank you, have a good day', 'Thanks, driver'],
    rough: ['My coffee spilled…', 'Ugh, I dropped my phone', 'Oh no, my notes…'],
    late: ['I\'m late for class…', 'I\'m late for my exam…', 'The lecturer won\'t let me in'],
    smalltalk: ['I have an exam today and I studied nothing', 'There\'s a concert at the Cascade tomorrow, coming?', 'I\'ll be in the library till evening', 'This summer I want to go to the mountains, to Aragats']
  },
  tourist: {
    greet: ['Barev… did I say it right?', 'Hello… barev dzez!'],
    thanks: ['Thank you… shnorhakalutyun!', 'Thank you, you\'re very kind', 'Merci, such a beautiful city'],
    rough: ['Wow… what roads…', 'It felt like a fairground ride'],
    late: ['Do you think the museum will still be open?', 'I\'m late for my tour'],
    smalltalk: ['Your city is pink, it\'s so beautiful', 'Is Ararat really that close?', 'Tomorrow I want to go to Garni and Geghard', 'They say I must see the Matenadaran', 'There are apricots everywhere here, I love it']
  },
  worker: {
    greet: ['Hi, brother', 'Hello, boss', 'Hey, master'],
    thanks: ['Thanks, brother, good driving', 'Have a good shift, boss', 'Merci, brother'],
    rough: ['Brother, we\'re not hauling rocks', 'Easy, boss', 'Brother, don\'t brake so hard'],
    late: ['I\'m late for my shift, brother', 'I\'m heading to the site, the boss will be angry', 'Late again today, brother'],
    smalltalk: ['They\'re digging up this road again…', 'There\'s football tonight, our team is playing', 'I stand all day, at least let me sit a bit', 'We built that building, see it?']
  },
  parent: {
    greet: ['Hello, I have a child with me, will you drive gently?', 'Hi, sweetie, say hello to the driver'],
    thanks: ['Thank you, the baby even fell asleep', 'Thank you, you drove very carefully', 'Sweetie, say thank you'],
    rough: ['I\'m holding a baby, a little care, please', 'Oh, my little one got scared', 'Gently, please, the baby is crying'],
    late: ['We\'re late for kindergarten', 'We\'re going to the doctor, we\'ll lose our turn'],
    smalltalk: ['We\'re going to the zoo', 'Look, sweetie, what a big bus', 'It\'s my little one\'s first bus ride', 'We\'re going to the children\'s railway in the Hrazdan gorge']
  },
  any: {
    rain: ['What rain this is', 'I left my umbrella at home', 'At least it\'s dry on the bus', 'Yerevan looks even prettier after the rain', 'Driver, go slow through the puddles, don\'t splash people'],
    snow: ['Oh, it\'s snowing', 'The road is icy, careful, driver', 'Snow, it feels like New Year', 'In this cold at least the bus is warm'],
    fog: ['You can\'t see a thing in this fog', 'Careful, driver, nothing is visible', 'It\'s like we\'re inside a cloud'],
    night: ['It\'s late, good thing the bus is still running', 'Is this the last bus?', 'Yerevan is so beautiful at night'],
    crowded: ['Move forward a bit, there\'s room', 'We\'re packed like sardines', 'Driver, there\'s no more room', 'There\'s room at the back, move along'],
    question: ['Driver, what\'s the next stop?', 'Do you stop near the Cascade?', 'Is there a stop near the market?', 'This bus goes through the centre, right?'],
    tip: ['Keep the change, driver', 'Take it, driver, you drive well', 'This is for you, you\'re a good driver']
  }
};

const TABLES = { hy: HY, en: EN };

export function personaLines(type, situation, lang = 'hy') {
  const table = TABLES[lang] || HY;
  const own = table[type] && table[type][situation];
  if (own && own.length) {
    return own;
  }
  const shared = table.any[situation];
  if (shared && shared.length) {
    return shared;
  }
  const fallback = HY[type] && HY[type][situation];
  return fallback || HY.any[situation] || [];
}

export function personaLabel(type, lang = 'hy') {
  const traits = TRAITS[type];
  return traits ? traits.label[lang] || traits.label.hy : '';
}

export function rideVerdict(stats) {
  const comfort = typeof stats.comfort === 'number' ? stats.comfort : 1;
  const late = typeof stats.lateSeconds === 'number' ? stats.lateSeconds : 0;
  if (comfort < 0.55) {
    return 'rough';
  }
  if (late > 150) {
    return 'late';
  }
  return 'thanks';
}
