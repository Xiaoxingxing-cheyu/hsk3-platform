#!/usr/bin/env node
/**
 * Build the new Lesson 1 content from the owner's textbook/workbook pictures.
 * Output: supabase/seed/lessons/new-hsk1-lesson-01.json
 *
 * Content counts: preview 80 tasks (incl. 6 intro, 18 stroke, 13 pinyin),
 * review 70 tasks (incl. 10 dictation cards) and exam 10 tasks.
 * All text is tri-lingual (ru/en/zh) so both links share the same content.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = resolve(ROOT, 'supabase', 'seed', 'lessons', 'new-hsk1-lesson-01.json')
const LETTERS = 'ABCDEFGH'

const q = (ru, en, zh, extra = {}) => ({ ru, en, zh, ...extra })
const ex = (ru, en, zh) => ({ ru, en, zh })

/* -------------------------------------------------------------------------- */
/* Source vocabulary                                                          */
/* -------------------------------------------------------------------------- */

const words = [
  {
    hanzi: '你好', pinyin: 'nǐ hǎo', ru: 'привет, здравствуйте', en: 'hello',
    syllables: [
      { hanzi: '你', text: 'nǐ', initial: 'n', final: 'i', tone: 3 },
      { hanzi: '好', text: 'hǎo', initial: 'h', final: 'ao', tone: 3 },
    ],
  },
  {
    hanzi: '王老师', pinyin: 'Wáng lǎoshī', ru: 'учитель Ван', en: 'Ms. Wang (Teacher Wang)',
    syllables: [
      { hanzi: '王', text: 'wáng', initial: 'w', final: 'ang', tone: 2 },
      { hanzi: '老', text: 'lǎo', initial: 'l', final: 'ao', tone: 3 },
      { hanzi: '师', text: 'shī', initial: 'sh', final: 'i', tone: 1 },
    ],
  },
  {
    hanzi: '大家', pinyin: 'dàjiā', ru: 'все', en: 'everyone',
    syllables: [
      { hanzi: '大', text: 'dà', initial: 'd', final: 'a', tone: 4 },
      { hanzi: '家', text: 'jiā', initial: 'j', final: 'ia', tone: 1 },
    ],
  },
  {
    hanzi: '好', pinyin: 'hǎo', ru: 'хороший; хорошо', en: 'good; fine',
    syllables: [{ hanzi: '好', text: 'hǎo', initial: 'h', final: 'ao', tone: 3 }],
  },
  {
    hanzi: '学生', pinyin: 'xuésheng', ru: 'ученик, студент', en: 'student',
    syllables: [
      { hanzi: '学', text: 'xué', initial: 'x', final: 'üe', tone: 2 },
      { hanzi: '生', text: 'sheng', initial: 'sh', final: 'eng', tone: 5 },
    ],
  },
  {
    hanzi: '们', pinyin: 'men', ru: 'суффикс множественного числа', en: 'plural suffix',
    syllables: [{ hanzi: '们', text: 'men', initial: 'm', final: 'en', tone: 5 }],
  },
  {
    hanzi: '老师', pinyin: 'lǎoshī', ru: 'учитель, преподаватель', en: 'teacher',
    syllables: [
      { hanzi: '老', text: 'lǎo', initial: 'l', final: 'ao', tone: 3 },
      { hanzi: '师', text: 'shī', initial: 'sh', final: 'i', tone: 1 },
    ],
  },
  {
    hanzi: '您', pinyin: 'nín', ru: 'Вы (вежливо)', en: 'you (polite)',
    syllables: [{ hanzi: '您', text: 'nín', initial: 'n', final: 'in', tone: 2 }],
  },
  {
    hanzi: '你们', pinyin: 'nǐmen', ru: 'вы (мн. ч.)', en: 'you (plural)',
    syllables: [
      { hanzi: '你', text: 'nǐ', initial: 'n', final: 'i', tone: 3 },
      { hanzi: '们', text: 'men', initial: 'm', final: 'en', tone: 5 },
    ],
  },
  {
    hanzi: '谢谢', pinyin: 'xièxie', ru: 'спасибо', en: 'thank you',
    syllables: [
      { hanzi: '谢', text: 'xiè', initial: 'x', final: 'ie', tone: 4 },
      { hanzi: '谢', text: 'xie', initial: 'x', final: 'ie', tone: 5 },
    ],
  },
  {
    hanzi: '不客气', pinyin: 'bú kèqi', ru: 'пожалуйста, не за что', en: "you're welcome",
    syllables: [
      { hanzi: '不', text: 'bú', initial: 'b', final: 'u', tone: 2 },
      { hanzi: '客', text: 'kè', initial: 'k', final: 'e', tone: 4 },
      { hanzi: '气', text: 'qi', initial: 'q', final: 'i', tone: 5 },
    ],
  },
  {
    hanzi: '同学', pinyin: 'tóngxué', ru: 'одноклассник', en: 'classmate',
    syllables: [
      { hanzi: '同', text: 'tóng', initial: 't', final: 'ong', tone: 2 },
      { hanzi: '学', text: 'xué', initial: 'x', final: 'üe', tone: 2 },
    ],
  },
  {
    hanzi: '再见', pinyin: 'zàijiàn', ru: 'до свидания', en: 'goodbye',
    syllables: [
      { hanzi: '再', text: 'zài', initial: 'z', final: 'ai', tone: 4 },
      { hanzi: '见', text: 'jiàn', initial: 'j', final: 'ian', tone: 4 },
    ],
  },
]
const word = (hanzi) => words.find((w) => w.hanzi === hanzi)

/* Workbook page 1–3 picture words, used for listening/speaking/dictation. */
const wbWords = [
  { hanzi: '茶', pinyin: 'chá', ru: 'чай', en: 'tea' },
  { hanzi: '狗', pinyin: 'gǒu', ru: 'собака', en: 'dog' },
  { hanzi: '猫', pinyin: 'māo', ru: 'кошка', en: 'cat' },
  { hanzi: '菜', pinyin: 'cài', ru: 'овощи', en: 'vegetables' },
  { hanzi: '杯子', pinyin: 'bēizi', ru: 'чашка', en: 'cup' },
  { hanzi: '鸡蛋', pinyin: 'jīdàn', ru: 'яйца', en: 'eggs' },
  { hanzi: '口', pinyin: 'kǒu', ru: 'рот', en: 'mouth' },
  { hanzi: '饭', pinyin: 'fàn', ru: 'еда, рис', en: 'meal, cooked rice' },
  { hanzi: '喝', pinyin: 'hē', ru: 'пить', en: 'to drink' },
  { hanzi: '二', pinyin: 'èr', ru: 'два', en: 'two' },
  { hanzi: '朋友', pinyin: 'péngyou', ru: 'друг', en: 'friend' },
  { hanzi: '面包', pinyin: 'miànbāo', ru: 'хлеб', en: 'bread' },
  { hanzi: '妹妹', pinyin: 'mèimei', ru: 'младшая сестра', en: 'younger sister' },
  { hanzi: '房间', pinyin: 'fángjiān', ru: 'комната', en: 'room' },
  { hanzi: '白天', pinyin: 'báitiān', ru: 'день, дневное время', en: 'daytime' },
  { hanzi: '饭店', pinyin: 'fàndiàn', ru: 'ресторан', en: 'restaurant' },
  { hanzi: '电脑', pinyin: 'diànnǎo', ru: 'компьютер', en: 'computer' },
]
const wb = (hanzi) => wbWords.find((w) => w.hanzi === hanzi)

/* -------------------------------------------------------------------------- */
/* Builders                                                                   */
/* -------------------------------------------------------------------------- */

const introCard = (prompt) => ({
  type: 'intro', points: 0, prompt, options: [], media: {}, answer: {}, explanation: {},
})
const studyCard = (type, prompt) => ({
  type, points: 0, prompt, options: [], media: {}, answer: {}, explanation: {},
})

function speechEx(item, instructionZh = '请大声朗读。') {
  return {
    type: 'speech',
    points: 10,
    prompt: q('Произнесите вслух.', 'Say it aloud.', instructionZh, {
      skill: 'speaking',
      say: item.hanzi,
      pinyin: item.pinyin,
      translation: q(item.ru, item.en, item.hanzi),
    }),
    options: [],
    media: {},
    answer: { target: item.hanzi, min_similarity: item.hanzi.length > 2 ? 0.7 : 0.8 },
    explanation: q(item.pinyin, item.pinyin, item.pinyin),
  }
}

function listeningEx(target, pool, serial) {
  const others = pool.filter((w) => w.hanzi !== target.hanzi)
  const selected = []
  let cursor = (serial * 3 + 1) % others.length
  while (selected.length < 3) {
    const candidate = others[cursor % others.length]
    if (!selected.some((w) => w.hanzi === candidate.hanzi)) selected.push(candidate)
    cursor += 1
  }
  const correctPos = (serial + 1) % 4
  const arranged = []
  let otherCursor = 0
  for (let i = 0; i < 4; i += 1) {
    arranged.push(i === correctPos ? target : selected[otherCursor++])
  }
  const options = arranged.map((item, i) => ({
    id: LETTERS[i].toLowerCase(),
    text: item.hanzi,
    pinyin: item.pinyin,
  }))
  return {
    type: 'choice',
    points: 10,
    prompt: q('Прослушайте запись и выберите слово.', 'Listen and choose the word you hear.', '听录音，选择听到的词语。', {
      skill: 'listening',
      option_format: 'hanzi',
    }),
    options,
    media: { audio_text: target.hanzi, audio_lang: 'zh-CN' },
    answer: { correct_option_id: LETTERS[correctPos].toLowerCase() },
    explanation: q(
      `Звучит ${target.hanzi} (${target.pinyin}) — ${target.ru}.`,
      `You hear ${target.hanzi} (${target.pinyin}) — ${target.en}.`,
      `听到的是「${target.hanzi}」（${target.pinyin}）。`,
    ),
  }
}

function meaningChoice(target, targetRu, targetEn, optionsLocalized, correctIndex, explanation) {
  return {
    type: 'choice',
    points: 10,
    prompt: q(`Что означает ${target}?`, `What does ${target} mean?`, `「${target}」是什么意思？`, {
      skill: 'meaning',
      option_format: 'text',
    }),
    options: optionsLocalized.map(([ru, en], i) => ({
      id: LETTERS[i].toLowerCase(), text_ru: ru, text_en: en,
    })),
    media: {},
    answer: { correct_option_id: LETTERS[correctIndex].toLowerCase() },
    explanation: q(
      `${target} — ${targetRu}.`,
      `${target} — ${targetEn}.`,
      explanation?.zh ?? `${target} — ${targetRu}.`,
    ),
  }
}

const toneNames = ['', 'первый', 'второй', 'третий', 'четвёртый', 'нейтральный']
const toneNamesEn = ['', 'first', 'second', 'third', 'fourth', 'neutral']
const toneNamesZh = ['', '第一声', '第二声', '第三声', '第四声', '轻声']

function toneEx({ bare, audio, correct, sample, wordChar }) {
  return {
    type: 'tone',
    points: 10,
    prompt: q(`Послушайте и определите тон слога ${bare}.`, `Listen and choose the tone of ${bare}.`, `听录音，选出「${bare}」的声调。`, {
      skill: 'tone',
    }),
    options: [],
    media: { audio_text: audio, audio_lang: 'zh-CN' },
    answer: { tone: correct },
    explanation: q(
      `Звучит ${sample} (${wordChar}) — ${toneNames[correct]} тон.`,
      `You hear ${sample} (${wordChar}) — ${toneNamesEn[correct]} tone.`,
      `听到的是 ${sample}（${wordChar}）——${toneNamesZh[correct]}。`,
    ),
  }
}

function initialInput({ finalMarked, initial, audio, sample, wordChar }) {
  return {
    type: 'input',
    points: 10,
    prompt: q(`Прослушайте и напишите начальный согласный (声母): ___ ${finalMarked}`, `Listen and write the initial (声母): ___ ${finalMarked}`, `听录音，写出声母：___ ${finalMarked}`, {
      skill: 'listening',
      input_mode: 'pinyin',
    }),
    options: [],
    media: { audio_text: audio, audio_lang: 'zh-CN' },
    answer: { accepted: [initial] },
    explanation: q(
      `Звучит ${sample} (${wordChar}): начальный согласный «${initial}».`,
      `You hear ${sample} (${wordChar}): the initial is “${initial}”.`,
      `听到的是 ${sample}（${wordChar}），声母是 ${initial}。`,
    ),
  }
}

function finalInput({ initialGiven, final, audio, sample, wordChar }) {
  return {
    type: 'input',
    points: 10,
    prompt: q(`Прослушайте и напишите конечный гласный (韵母): ${initialGiven} ___`, `Listen and write the final (韵母): ${initialGiven} ___`, `听录音，写出韵母：${initialGiven} ___`, {
      skill: 'listening',
      input_mode: 'pinyin',
    }),
    options: [],
    media: { audio_text: audio, audio_lang: 'zh-CN' },
    answer: { accepted: [final] },
    explanation: q(
      `Звучит ${sample} (${wordChar}): конечный гласный «${final}».`,
      `You hear ${sample} (${wordChar}): the final is “${final}”.`,
      `听到的是 ${sample}（${wordChar}），韵母是 ${final}。`,
    ),
  }
}

function pinyinInputForWord(item) {
  return {
    type: 'input',
    points: 10,
    prompt: q(`Напишите пиньинь иероглифа ${item.hanzi}.`, `Write the pinyin for ${item.hanzi}.`, `写出「${item.hanzi}」的拼音。`, {
      skill: 'pinyin',
      input_mode: 'pinyin',
    }),
    options: [],
    media: {},
    answer: { accepted: [item.pinyin] },
    explanation: q(
      `${item.hanzi} — ${item.pinyin} (${item.ru}).`,
      `${item.hanzi} — ${item.pinyin} (${item.en}).`,
      `${item.hanzi} — ${item.pinyin}。`,
    ),
  }
}

/* -------------------------------------------------------------------------- */
/* PREVIEW — 80 tasks                                                         */
/* -------------------------------------------------------------------------- */

const preview = []

preview.push(introCard(q('Цели урока.', 'Lesson objectives.', '本课目标。', {
  note: q(
    'Научиться здороваться, благодарить и прощаться; понимать вежливое обращение 您 и правильно использовать 们.',
    'Learn to greet, thank and say goodbye; understand the polite pronoun 您 and the plural suffix 们.',
    '能听懂并使用礼貌用语打招呼、致谢、告别；了解中文交际礼仪，能听懂并使用敬称「您」。',
  ),
})))

for (const w of words) {
  preview.push(studyCard('pinyin', q(
    `Пиньинь: ${w.hanzi} (${w.pinyin}). Разберите каждый слог.`,
    `Pinyin: ${w.hanzi} (${w.pinyin}). Break down each syllable.`,
    `拼音组成：${w.hanzi}（${w.pinyin}）——声母 + 韵母 + 声调。`,
    {
      skill: 'pinyin',
      hanzi: w.hanzi,
      pinyin: w.pinyin,
      syllables: w.syllables,
      ...(w.syllables.some((syllable) => syllable.final?.includes('üe'))
        ? {
            note: q(
              'В пиньине после x, q, j буква u читается как ü: xue = x + üe.',
              'After x, q, j the letter u sounds like ü: xue = x + üe.',
              'x、q、j 后面的 u 实际读 ü，例如 xue = x + üe。',
            ),
          }
        : {}),
    },
  )))
}

const strokeChars = [
  ['你', 'nǐ', 'ты', 'you'],
  ['好', 'hǎo', 'хороший; хорошо', 'good; fine'],
  ['王', 'wáng', 'фамилия Ван', 'surname Wang'],
  ['老', 'lǎo', 'старый; уважаемый', 'old; respected'],
  ['师', 'shī', 'учитель (в 老师)', 'teacher (in 老师)'],
  ['大', 'dà', 'большой', 'big'],
  ['家', 'jiā', 'дом; семья', 'home; family'],
  ['学', 'xué', 'учиться', 'to study'],
  ['生', 'shēng', 'жизнь; ученик', 'life; pupil'],
  ['们', 'men', 'суффикс множественного числа', 'plural suffix'],
  ['您', 'nín', 'Вы (вежливо)', 'you (polite)'],
  ['谢', 'xiè', 'благодарить', 'to thank'],
  ['不', 'bù', 'не', 'not'],
  ['客', 'kè', 'гость', 'guest'],
  ['气', 'qì', 'воздух; настроение', 'air; manner'],
  ['同', 'tóng', 'одинаковый; вместе', 'same; together'],
  ['再', 'zài', 'снова; ещё', 'again'],
  ['见', 'jiàn', 'видеть', 'to see'],
]
for (const [char, pinyin, ru, en] of strokeChars) {
  preview.push(studyCard('stroke', q(
    `Порядок черт: ${char} (${pinyin}). Посмотрите анимацию и произнесите.`,
    `Stroke order: ${char} (${pinyin}). Watch the animation and say it aloud.`,
    `汉字书写顺序：${char}（${pinyin}）——看一看、写一写、读一读。`,
    { skill: 'writing', char, pinyin, meanings: q(ru, en, char) },
  )))
}

const dialogue = (title, context, turns) => introCard(q(
  'Прочитайте диалог вслух.',
  'Read the dialogue aloud.',
  '朗读对话。',
  {
    skill: 'reading',
    dialogue: {
      title: q(title.ru, title.en, title.zh),
      context: q(context.ru, context.en, context.zh),
      turns,
    },
  },
))

const turn = (speaker, speaker_pinyin, hanzi, pinyin, ru, en) => ({ speaker, speaker_pinyin, hanzi, pinyin, ru, en })

preview.push(dialogue(
  { ru: 'Текст 1', en: 'Text 1', zh: '课文 1' },
  {
    ru: 'Первый день в офисе. Ван Ифэй приветствует AI-помощницу Сяоюй.',
    en: 'On the first day at the office, Wang Yifei greets AI assistant Xiaoyu.',
    zh: '开学第一天，在办公室里，王一飞和AI助教小语打招呼。',
  },
  [
    turn('王老师', 'Wáng lǎoshī', 'AI小语，你好！', 'Ài Xiǎoyǔ, nǐ hǎo!', 'Привет, Ай Сяоюй!', 'Hello, AI Xiaoyu!'),
    turn('小语', 'Xiǎoyǔ', '王老师，你好！', 'Wáng lǎoshī, nǐ hǎo!', 'Здравствуйте, учитель Ван!', 'Hello, Ms. Wang!'),
  ],
))

preview.push(dialogue(
  { ru: 'Текст 2', en: 'Text 2', zh: '课文 2' },
  {
    ru: 'Первый день в классе: студенты учатся приветствовать.',
    en: 'On the first day of school, in class, the students are learning greetings.',
    zh: '开学第一天，课堂上，学生们在学习打招呼用语。',
  },
  [
    turn('王老师', 'Wáng lǎoshī', '大家好！', 'Dàjiā hǎo!', 'Здравствуйте, все!', 'Hello, everyone!'),
    turn('学生们', 'Xuéshengmen', '老师，您好！', 'Lǎoshī, nín hǎo!', 'Здравствуйте, учитель!', 'Hello, teacher!'),
    turn('小语', 'Xiǎoyǔ', '你们好！', 'Nǐmen hǎo!', 'Здравствуйте!', 'Hello, everyone!'),
    turn('学生们', 'Xuéshengmen', '你好，小语！', 'Nǐ hǎo, Xiǎoyǔ!', 'Привет, Сяоюй!', 'Hello, Xiaoyu!'),
  ],
))

preview.push(dialogue(
  { ru: 'Текст 3', en: 'Text 3', zh: '课文 3' },
  {
    ru: 'Учатся благодарить и прощаться.',
    en: 'Students are learning to give thanks and say farewell.',
    zh: '开学第一天，课堂上，学生们学习致谢、告别用语。',
  },
  [
    turn('学生们', 'Xuéshengmen', '谢谢！', 'Xièxie!', 'Спасибо!', 'Thank you!'),
    turn('小语', 'Xiǎoyǔ', '不客气！', 'Bú kèqi!', 'Пожалуйста!', "You're welcome!"),
    turn('王老师', 'Wáng lǎoshī', '同学们，再见！', 'Tóngxuémen, zàijiàn!', 'До свидания, ребята!', 'Goodbye, class!'),
    turn('学生们', 'Xuéshengmen', '老师，再见！', 'Lǎoshī, zàijiàn!', 'До свидания, учитель!', 'Goodbye, teacher!'),
  ],
))

preview.push(introCard(q('Скороговорка.', 'Tongue twister.', '跟读绕口令。', {
  skill: 'reading',
  example: {
    zh: '妈种麻，我放马。马吃麻，妈骂马。',
    pinyin: 'Mā zhòng má, wǒ fàng mǎ. Má chī má, mā mà mǎ.',
    ru: 'Мама сажает лён, я пасу лошадь. Лошадь ест лён, мама ругает лошадь.',
    en: 'Mom plants flax. I tend the horse. The horse eats the flax. Mom scolds the horse.',
  },
})))

preview.push(introCard(q('小语讲堂 · Произношение', "Xiaoyu's classroom · Pronunciation", '小语讲堂 · 语音：汉语音节', {
  skill: 'pinyin',
  note: q(
    'Китайский слог обычно состоит из инициали, финали и тона. Один иероглиф — один слог. Пример: b + a + первый тон = bā (八). Финали er не сочетается с инициалью и образует отдельный слог.',
    'A Chinese syllable usually consists of an initial, a final and a tone. One character is usually one syllable. Example: b + a + first tone = bā (八). The final er never combines with an initial — it is a syllable on its own.',
    '汉语一个汉字通常对应一个音节。音节一般由声母、韵母和声调组成，有时只有韵母和声调。例如：b + a + 第一声 = bā（八）。韵母 er 不和任何声母相拼，单独作为一个音节。',
  ),
})))

/* Workbook pronunciation choices */
preview.push({
  type: 'choice', points: 10,
  prompt: q('Сколько слогов обычно соответствует одному иероглифу?', 'How many syllables does one Chinese character usually correspond to?', '一个汉字通常对应几个音节？', { skill: 'pinyin', option_format: 'text' }),
  options: ['1', '2', '3', '4'].map((text, i) => ({ id: LETTERS[i].toLowerCase(), text })),
  media: {}, answer: { correct_option_id: 'a' },
  explanation: ex('Обычно один иероглиф — один слог.', 'One character usually corresponds to one syllable.', '一个汉字通常对应一个音节。'),
})
preview.push({
  type: 'choice', points: 10,
  prompt: q('Из чего обычно состоит китайский слог?', 'What does a Chinese syllable usually consist of?', '汉语音节一般由什么组成？', { skill: 'pinyin', option_format: 'text' }),
  options: [
    ['инициаль + финаль + тон', 'initial + final + tone'],
    ['инициаль + тон', 'initial + tone'],
    ['финаль + тон', 'final + tone'],
    ['только тон', 'tone only'],
  ].map(([ru, en], i) => ({ id: LETTERS[i].toLowerCase(), text_ru: ru, text_en: en })),
  media: {}, answer: { correct_option_id: 'a' },
  explanation: ex('Слог обычно состоит из инициали, финали и тона.', 'A syllable usually has an initial, a final and a tone.', '音节一般由声母、韵母和声调组成。'),
})
preview.push({
  type: 'choice', points: 10,
  prompt: q('Какой слог получится: b + a + первый тон?', 'Which syllable is b + a + first tone?', '声母 b + 韵母 a + 第一声，是哪个音节？', { skill: 'pinyin', option_format: 'pinyin' }),
  options: ['bā', 'bá', 'bǎ', 'bà'].map((text, i) => ({ id: LETTERS[i].toLowerCase(), text })),
  media: {}, answer: { correct_option_id: 'a' },
  explanation: ex('b + a + первый тон = bā (八).', 'b + a + first tone = bā (八).', 'b + a + 第一声 = bā（八）。'),
})
preview.push({
  type: 'choice', points: 10,
  prompt: q('Какой слог состоит только из финали и тона (без инициали)?', 'Which syllable has only a final and a tone (no initial)?', '哪个音节只有韵母和声调，没有声母？', { skill: 'pinyin', option_format: 'pinyin' }),
  options: ['ā', 'bā', 'hǎo', 'dì'].map((text, i) => ({ id: LETTERS[i].toLowerCase(), text })),
  media: {}, answer: { correct_option_id: 'a' },
  explanation: ex('ā — только финаль a и тон.', 'ā has only the final a and a tone.', 'ā 只有韵母 a 和声调。'),
})

const wbPinyinMatch = (items, promptRu, promptEn, promptZh) => ({
  type: 'match', points: 15,
  prompt: q(promptRu, promptEn, promptZh, { skill: 'reading' }),
  options: [
    ...items.map(([pinyin, hanzi], i) => ({ id: `L${i + 1}`, side: 'left', text: pinyin })),
    ...items.map(([pinyin, hanzi], i) => ({ id: `R${i + 1}`, side: 'right', text: hanzi })),
  ],
  media: {},
  answer: { map: Object.fromEntries(items.map((_, i) => [`L${i + 1}`, `R${i + 1}`])) },
  explanation: ex(
    items.map(([pinyin, hanzi]) => `${hanzi} — ${pinyin}`).join(', '),
    items.map(([pinyin, hanzi]) => `${hanzi} — ${pinyin}`).join(', '),
    items.map(([pinyin, hanzi]) => `${hanzi} — ${pinyin}`).join('，'),
  ),
})
preview.push(wbPinyinMatch(
  [['chá', '茶'], ['gǒu', '狗'], ['māo', '猫'], ['cài', '菜']],
  'Соедините пиньинь и иероглиф.', 'Match the pinyin with the character.', '把拼音和汉字配对。',
))
preview.push(wbPinyinMatch(
  [['bēizi', '杯子'], ['xuésheng', '学生'], ['lǎoshī', '老师'], ['jīdàn', '鸡蛋']],
  'Соедините пиньинь и иероглиф.', 'Match the pinyin with the character.', '把拼音和汉字配对。',
))

preview.push(toneEx({ bare: 'cha', audio: '茶', correct: 2, sample: 'chá', wordChar: '茶' }))
preview.push(toneEx({ bare: 'gou', audio: '狗', correct: 3, sample: 'gǒu', wordChar: '狗' }))
preview.push(toneEx({ bare: 'mao', audio: '猫', correct: 1, sample: 'māo', wordChar: '猫' }))
preview.push(toneEx({ bare: 'cai', audio: '菜', correct: 4, sample: 'cài', wordChar: '菜' }))

for (const item of [wb('茶'), wb('狗'), wb('猫'), wb('菜')]) {
  preview.push(pinyinInputForWord(item))
}

preview.push(meaningChoice('谢谢', 'спасибо', 'thank you', [
  ['спасибо', 'thank you'], ['пожалуйста, не за что', "you're welcome"], ['до свидания', 'goodbye'], ['привет', 'hello'],
], 0, { zh: '「谢谢」是感谢。' }))
preview.push(meaningChoice('不客气', 'не за что; пожалуйста', "you're welcome", [
  ['спасибо', 'thank you'], ['не за что; пожалуйста', "you're welcome"], ['здравствуйте', 'hello'], ['до свидания', 'goodbye'],
], 1, { zh: '「不客气」是回应感谢。' }))
preview.push(meaningChoice('同学', 'одноклассник', 'classmate', [
  ['учитель', 'teacher'], ['ученик', 'student'], ['одноклассник', 'classmate'], ['друг', 'friend'],
], 2, { zh: '「同学」是在同一学校学习的人。' }))
preview.push(meaningChoice('老师', 'учитель, преподаватель', 'teacher', [
  ['ученик', 'student'], ['одноклассник', 'classmate'], ['друг', 'friend'], ['учитель, преподаватель', 'teacher'],
], 3, { zh: '「老师」是教授知识的人。' }))

const previewSpeechItems = [
  word('你好'), word('王老师'), word('大家'), word('学生'), word('老师'),
  { hanzi: '老师，您好', pinyin: 'lǎoshī, nín hǎo', ru: 'Здравствуйте, учитель!', en: 'Hello, teacher!' },
  word('你们'), word('谢谢'), word('不客气'), word('同学'), word('再见'),
  { hanzi: '好，谢谢', pinyin: 'hǎo, xièxie', ru: 'Хорошо, спасибо!', en: 'Okay, thank you!' },
  { hanzi: '同学们好', pinyin: 'tóngxuémen hǎo', ru: 'Здравствуйте, ребята!', en: 'Hello, class!' },
  { hanzi: '大家好', pinyin: 'dàjiā hǎo', ru: 'Здравствуйте, все!', en: 'Hello, everyone!' },
  { hanzi: '同学们，再见', pinyin: 'tóngxuémen, zàijiàn', ru: 'До свидания, ребята!', en: 'Goodbye, class!' },
]
for (const item of previewSpeechItems) preview.push(speechEx(item))

const previewListenPool = [...words, wb('杯子'), wb('鸡蛋'), wb('朋友'), wb('电脑')]
for (const [i, hanzi] of ['你好', '老师', '学生', '大家', '谢谢', '不客气', '同学', '再见', '王老师', '您'].entries()) {
  preview.push(listeningEx(word(hanzi), previewListenPool, i))
}

/* -------------------------------------------------------------------------- */
/* REVIEW — 70 tasks                                                          */
/* -------------------------------------------------------------------------- */

const review = []
for (const item of [
  { hanzi: '你好', pinyin: 'nǐ hǎo', ru: 'привет, здравствуйте', en: 'hello' },
  word('大家'), word('学生'), word('老师'), word('您'), word('你们'), word('谢谢'), word('不客气'), word('同学'), word('再见'),
]) {
  review.push(studyCard('dictation', q(
    `Пропишите по пиньиню на черновике: ${item.pinyin}. Затем нажмите, чтобы проверить.`,
    `Write the characters for ${item.pinyin} on scratch paper, then reveal the answer.`,
    `根据拼音在草稿纸上默写汉字：${item.pinyin}。写好后点击查看正确汉字。`,
    { skill: 'writing', pinyin: item.pinyin, hanzi: item.hanzi, meanings: q(item.ru, item.en, item.hanzi) },
  )))
}

// Speech-recognition targets must contain at least two Han characters: a
// browser language model often returns a homophone or nothing for one
// isolated function character (e.g. 您 → 你, 们 → 门). Single-character
// workbook words are therefore practised inside natural phrases.
const reviewSpeechItems = [
  { hanzi: '喝茶', pinyin: 'hē chá', ru: 'пить чай', en: 'drink tea' },
  { hanzi: '小狗', pinyin: 'xiǎo gǒu', ru: 'маленькая собака, щенок', en: 'puppy' },
  { hanzi: '小猫', pinyin: 'xiǎo māo', ru: 'котёнок', en: 'kitten' },
  { hanzi: '蔬菜', pinyin: 'shūcài', ru: 'овощи', en: 'vegetables' },
  wb('杯子'), wb('鸡蛋'),
  { hanzi: '门口', pinyin: 'ménkǒu', ru: 'вход, дверь', en: 'doorway' },
  { hanzi: '吃饭', pinyin: 'chīfàn', ru: 'есть, обедать', en: 'eat a meal' },
  { hanzi: '好喝', pinyin: 'hǎohē', ru: 'вкусный (о напитке)', en: 'tasty (to drink)' },
  { hanzi: '第二', pinyin: 'dì èr', ru: 'второй', en: 'second' },
  wb('朋友'), wb('面包'), wb('妹妹'), wb('房间'), wb('电脑'),
]
for (const item of reviewSpeechItems) {
  review.push(speechEx(item))
}

for (const [i, hanzi] of ['茶', '狗', '猫', '菜', '杯子', '鸡蛋', '口', '饭', '喝', '电脑'].entries()) {
  review.push(listeningEx(wb(hanzi), wbWords, i + 20))
}

for (const row of [
  { finalMarked: 'à', initial: 'b', audio: '爸', sample: 'bà', wordChar: '爸' },
  { finalMarked: 'ěng', initial: 'd', audio: '等', sample: 'děng', wordChar: '等' },
  { finalMarked: 'án', initial: 'l', audio: '蓝', sample: 'lán', wordChar: '蓝' },
  { finalMarked: 'ù', initial: 'b', audio: '不', sample: 'bù', wordChar: '不' },
  { finalMarked: 'ǎo', initial: 'h', audio: '好', sample: 'hǎo', wordChar: '好' },
  { finalMarked: 'ī', initial: 'sh', audio: '师', sample: 'shī', wordChar: '师' },
]) review.push(initialInput(row))

for (const row of [
  { initialGiven: 't', final: 'ao', audio: '桃', sample: 'táo', wordChar: '桃' },
  { initialGiven: 'h', final: 'an', audio: '汉', sample: 'hàn', wordChar: '汉' },
  { initialGiven: 'm', final: 'a', audio: '妈', sample: 'mā', wordChar: '妈' },
  { initialGiven: 'd', final: 'i', audio: '第', sample: 'dì', wordChar: '第' },
  { initialGiven: 'g', final: 'ou', audio: '狗', sample: 'gǒu', wordChar: '狗' },
  { initialGiven: 'k', final: 'e', audio: '客', sample: 'kè', wordChar: '客' },
]) review.push(finalInput(row))

for (const row of [
  { bare: 'lao', audio: '老', correct: 3, sample: 'lǎo', wordChar: '老' },
  { bare: 'neng', audio: '能', correct: 2, sample: 'néng', wordChar: '能' },
  { bare: 'ge', audio: '个', correct: 4, sample: 'gè', wordChar: '个' },
  { bare: 'ba', audio: '八', correct: 1, sample: 'bā', wordChar: '八' },
  { bare: 'kan', audio: '看', correct: 4, sample: 'kàn', wordChar: '看' },
  { bare: 'gong', audio: '工', correct: 1, sample: 'gōng', wordChar: '工' },
]) review.push(toneEx(row))

for (const hanzi of ['茶', '狗', '猫', '菜', '杯子', '学生', '老师', '鸡蛋']) {
  review.push(pinyinInputForWord(word(hanzi) ?? wb(hanzi)))
}

review.push(meaningChoice('学生', 'ученик, студент', 'student', [
  ['ученик, студент', 'student'], ['учитель', 'teacher'], ['одноклассник', 'classmate'], ['друг', 'friend'],
], 0, { zh: '「学生」是在学校学习的人。' }))
review.push(meaningChoice('大家', 'все', 'everyone', [
  ['все', 'everyone'], ['друг', 'friend'], ['учитель', 'teacher'], ['одноклассник', 'classmate'],
], 0, { zh: '「大家」指所有人。' }))
review.push(meaningChoice('您', 'Вы (вежливо)', 'you (polite)', [
  ['я', 'I'], ['Вы (вежливо)', 'you (polite)'], ['он', 'he'], ['мы', 'we'],
], 1, { zh: '「您」是对尊长或尊敬的人的敬称。' }))
review.push(meaningChoice('再见', 'до свидания', 'goodbye', [
  ['привет', 'hello'], ['спасибо', 'thank you'], ['до свидания', 'goodbye'], ['пожалуйста', 'please'],
], 2, { zh: '「再见」用于告别。' }))

const reviewWordsMatch = [
  ['L1', '你好', 'nǐ hǎo', 'R1', 'привет, здравствуйте', 'hello'],
  ['L2', '老师', 'lǎoshī', 'R2', 'учитель, преподаватель', 'teacher'],
  ['L3', '学生', 'xuésheng', 'R3', 'ученик, студент', 'student'],
  ['L4', '谢谢', 'xièxie', 'R4', 'спасибо', 'thank you'],
  ['L5', '再见', 'zàijiàn', 'R5', 'до свидания', 'goodbye'],
]
review.push({
  type: 'match', points: 15,
  prompt: q('Соедините слова с переводом.', 'Match the words with their meanings.', '把词语和意思配对。', { skill: 'meaning' }),
  options: [
    ...reviewWordsMatch.map(([id, text, pinyin]) => ({ id, side: 'left', text, pinyin })),
    ...reviewWordsMatch.map(([, , , id, ru, en]) => ({ id, side: 'right', text_ru: ru, text_en: en })),
  ],
  media: {},
  answer: { map: Object.fromEntries(reviewWordsMatch.map(([left, , , right]) => [left, right])) },
  explanation: ex(
    reviewWordsMatch.map(([, text, , , ru]) => `${text} — ${ru}`).join('; '),
    reviewWordsMatch.map(([, text, , , , en]) => `${text} — ${en}`).join('; '),
    reviewWordsMatch.map(([, text, , , ru]) => `${text} — ${ru}`).join('；'),
  ),
})
review.push(wbPinyinMatch(
  [['kǒu', '口'], ['fàn', '饭'], ['hē', '喝'], ['èr', '二']],
  'Соедините пиньинь и иероглиф.', 'Match the pinyin with the character.', '把拼音和汉字配对。',
))

review.push({
  type: 'choice', points: 10,
  prompt: q('Какие инициали не сочетаются с финалью e?', 'Which initials do not combine with the final e?', '哪些声母不能和韵母 e 相拼？', { skill: 'pinyin', option_format: 'text' }),
  options: ['b, p, f', 'n, l', 'g, k, h', 'd, t'].map((text, i) => ({ id: LETTERS[i].toLowerCase(), text })),
  media: {}, answer: { correct_option_id: 'a' },
  explanation: ex('По таблице: b, p, f не сочетаются с e.', 'From the table: b, p, f do not combine with e.', '根据教材：b、p、f 不和韵母 e 相拼。'),
})
review.push({
  type: 'choice', points: 10,
  prompt: q('Какие инициали не сочетаются с финалью i?', 'Which initials do not combine with the final i?', '哪些声母不能和韵母 i 相拼？', { skill: 'pinyin', option_format: 'text' }),
  options: ['f, g, k, h', 'b, p, m, f', 'd, t, n, l', 'j, q, x'].map((text, i) => ({ id: LETTERS[i].toLowerCase(), text })),
  media: {}, answer: { correct_option_id: 'a' },
  explanation: ex('По таблице: f, g, k, h не сочетаются с i.', 'From the table: f, g, k, h do not combine with i.', '根据教材：f、g、k、h 不和韵母 i 相拼。'),
})
review.push({
  type: 'choice', points: 10,
  prompt: q('Какая финаль не сочетается ни с одной инициалью?', 'Which final never combines with any initial?', '哪个韵母不和任何声母相拼？', { skill: 'pinyin', option_format: 'text' }),
  options: ['er', 'a', 'an', 'i'].map((text, i) => ({ id: LETTERS[i].toLowerCase(), text })),
  media: {}, answer: { correct_option_id: 'a' },
  explanation: ex('er — самостоятельный слог.', 'er is an independent syllable.', 'er 单独作为一个音节，不和声母相拼。'),
})

/* -------------------------------------------------------------------------- */
/* EXAM — 10 tasks, strictly following workbook “二、听读练”                   */
/* -------------------------------------------------------------------------- */

const exam = []
exam.push(speechEx({ hanzi: '喝茶', pinyin: 'hē chá', ru: 'пить чай', en: 'drink tea' }))
exam.push(speechEx(word('老师')))
exam.push(initialInput({ finalMarked: 'à', initial: 'b', audio: '爸', sample: 'bà', wordChar: '爸' }))
exam.push(initialInput({ finalMarked: 'ěng', initial: 'd', audio: '等', sample: 'děng', wordChar: '等' }))
exam.push(finalInput({ initialGiven: 't', final: 'ao', audio: '桃', sample: 'táo', wordChar: '桃' }))
exam.push(finalInput({ initialGiven: 'g', final: 'ou', audio: '狗', sample: 'gǒu', wordChar: '狗' }))
exam.push(toneEx({ bare: 'lao', audio: '老', correct: 3, sample: 'lǎo', wordChar: '老' }))
exam.push(toneEx({ bare: 'hou', audio: '后', correct: 4, sample: 'hòu', wordChar: '后' }))
exam.push(toneEx({ bare: 'neng', audio: '能', correct: 2, sample: 'néng', wordChar: '能' }))
exam.push({
  type: 'match', points: 20,
  prompt: q('Сопоставьте картинки с подходящими диалогами.', 'Match the pictures with the correct dialogues.', '看图片，选择正确的对话。', { skill: 'reading' }),
  options: [
    { id: 'L1', side: 'left', text_ru: 'Картинка 1', text_en: 'Picture 1', image: '/images/lesson1/wb-dialogue-1.png' },
    { id: 'L2', side: 'left', text_ru: 'Картинка 2', text_en: 'Picture 2', image: '/images/lesson1/wb-dialogue-2.png' },
    { id: 'L3', side: 'left', text_ru: 'Картинка 3', text_en: 'Picture 3', image: '/images/lesson1/wb-dialogue-3.png' },
    { id: 'R1', side: 'right', text: '① A: 你好！ B: 你好！', sub: 'Nǐ hǎo! / Nǐ hǎo!' },
    { id: 'R2', side: 'right', text: '② A: 你好！ B: 你们好！', sub: 'Nǐ hǎo! / Nǐmen hǎo!' },
    { id: 'R3', side: 'right', text: '③ A: 谢谢！ B: 不客气！', sub: 'Xièxie! / Bú kèqi!' },
  ],
  media: {},
  answer: { map: { L1: 'R1', L2: 'R3', L3: 'R2' } },
  explanation: ex(
    'Картинка 1 — ① 你好/你好; картинка 2 — ③ 谢谢/不客气; картинка 3 — ② 你好/你们好.',
    'Picture 1 — ① 你好/你好; picture 2 — ③ 谢谢/不客气; picture 3 — ② 你好/你们好.',
    '图1—①你好/你好；图2—③谢谢/不客气；图3—②你好/你们好。',
  ),
})

/* -------------------------------------------------------------------------- */
/* Assertions and assembly                                                    */
/* -------------------------------------------------------------------------- */

if (preview.length !== 80) throw new Error(`preview must be 80, got ${preview.length}`)
if (review.length !== 70) throw new Error(`review must be 70, got ${review.length}`)
if (exam.length !== 10) throw new Error(`exam must be 10, got ${exam.length}`)
for (const list of [preview, review, exam]) {
  for (const exercise of list) {
    if (exercise.type !== 'speech') continue
    const target = String(exercise.answer?.target ?? exercise.prompt?.say ?? '')
    const hanziCount = (target.match(/[\u3400-\u9fff]/g) || []).length
    if (hanziCount < 2) {
      throw new Error(`speech target too short for stable recognition: "${target}" (${hanziCount} hanzi)`)
    }
  }
}

const lesson1 = {
  ordinal: 1,
  title_en: 'Lesson 1. Hello, AI Xiaoyu!',
  title_ru: 'Урок 1. Привет, Ай Сяоюй!',
  title_zh: '第一课：AI小语，你好！',
  focus_hanzi: '你好',
  summary_en: 'Greetings, thanks and farewells. The polite pronoun 您 and the plural suffix 们.',
  summary_ru: 'Приветствия, благодарность и прощание. Вежливое местоимение 您 и суффикс множественного числа 们.',
  summary_zh: '问候、感谢与告别；敬称「您」和复数后缀「们」。',
  video: {
    status: 'provided_by_teacher',
    note_en: 'The video for this lesson is provided by your teacher.',
    note_ru: 'Видео к этому уроку предоставляет преподаватель.',
  },
  modules: { preview, review, exam },
}

const lesson2 = {
  ordinal: 2,
  title_en: 'Lesson 2',
  title_ru: 'Урок 2',
  title_zh: '第二课',
  focus_hanzi: '',
  summary_en: 'Lesson 2 — content will be added by the teacher.',
  summary_ru: 'Урок 2 — содержание будет добавлено преподавателем.',
  summary_zh: '第二课内容待添加。',
  video: {
    status: 'provided_by_teacher',
    note_en: 'The video for this lesson is provided by your teacher.',
    note_ru: 'Видео к этому уроку предоставляет преподаватель.',
  },
  modules: { preview: [], review: [], exam: [] },
}

const data = {
  schema_version: 1,
  course: {
    code: 'new-hsk1',
    level: 1,
    title_en: 'New HSK Course 1',
    title_ru: 'Новый курс HSK 1',
    title_zh: '新HSK教程 1',
    subtitle_en: 'Lessons 1–2 · Hello, AI Xiaoyu!',
    subtitle_ru: 'Уроки 1–2 · Привет, Ай Сяоюй!',
    subtitle_zh: '第 1–2 课 · AI小语，你好！',
    description_en: 'Introductory course of New HSK 1. Lessons 1–2.',
    description_ru: 'Вводный курс по новому HSK 1. Уроки 1–2.',
    description_zh: '新HSK教程 1 入门课程，第 1–2 课。',
    textbook: 'New HSK Course 1 (新HSK教程 1)',
  },
  lessons: [lesson1, lesson2],
}

mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`Wrote ${OUT}`)
console.log(`counts: preview=${preview.length}, review=${review.length}, exam=${exam.length}, lessons=${data.lessons.length}`)
console.log('preview types:', Object.fromEntries(Object.entries(preview.reduce((a, x) => { a[x.type] = (a[x.type] || 0) + 1; return a }, {}))))
console.log('review types:', Object.fromEntries(Object.entries(review.reduce((a, x) => { a[x.type] = (a[x.type] || 0) + 1; return a }, {}))))
console.log('exam types:', Object.fromEntries(Object.entries(exam.reduce((a, x) => { a[x.type] = (a[x.type] || 0) + 1; return a }, {}))))
