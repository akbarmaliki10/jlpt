export type FuriganaSegment =
  | { type: "text"; text: string }
  | { type: "ruby"; base: string; reading: string };

interface FuriganaRule {
  kanji: string;
  reading: string;
  followedBy?: RegExp;
}

const KANJI_CHAR_RE = /[\u4e00-\u9faf々]/;

/**
 * Context-sensitive rules checked first (when a kanji changes reading depending on
 * its following okurigana, e.g., 来る/来ません/来ない, 着く/着る, 話では/話す).
 */
const CONTEXT_RULES: readonly FuriganaRule[] = [
  { kanji: "来", reading: "こ", followedBy: /^(?:ない|られ|させ|なけ|なく)/ },
  { kanji: "来", reading: "き", followedBy: /^(?:ませ|て)/ },
  { kanji: "来", reading: "く", followedBy: /^(?:る|れ)/ },
  { kanji: "着", reading: "つ", followedBy: /^(?:く|い|き|け|か)/ },
  { kanji: "着", reading: "き", followedBy: /^(?:る|て|た|ま|な)/ },
  { kanji: "話", reading: "はなし", followedBy: /^(?:では|を|が|は|に)/ },
  { kanji: "話", reading: "はな", followedBy: /^(?:す|せ|し|さ|そ)/ },
];

/**
 * Longest-match kanji reading dictionary covering all JLPT N4 grammar lessons,
 * explanations, examples, and exam questions.
 */
const DICTIONARY: Record<string, string> = {
  // 4+ character compounds
  一生懸命: "いっしょうけんめい",
  天気予報: "てんきよほう",

  // 3-character compounds
  日本語: "にほんご",
  図書館: "としょかん",
  北海道: "ほっかいどう",
  日曜日: "にちようび",
  自転車: "じてんしゃ",
  受身形: "うけみけい",
  使役形: "しえきけい",

  // 2-character compounds
  一人: "ひとり",
  一度: "いちど",
  一番: "いちばん",
  上手: "じょうず",
  予約: "よやく",
  二階: "にかい",
  五冊: "ごさつ",
  京都: "きょうと",
  今日: "きょう",
  会社: "かいしゃ",
  会議: "かいぎ",
  健康: "けんこう",
  元気: "げんき",
  先生: "せんせい",
  全部: "ぜんぶ",
  公園: "こうえん",
  写真: "しゃしん",
  勉強: "べんきょう",
  十回: "じゅっかい",
  友達: "ともだち",
  合格: "ごうかく",
  大事: "だいじ",
  子供: "こども",
  学生: "がくせい",
  家族: "かぞく",
  宿題: "しゅくだい",
  復習: "ふくしゅう",
  散歩: "さんぽ",
  料理: "りょうり",
  新聞: "しんぶん",
  旅行: "りょこう",
  日本: "にほん",
  明日: "あした",
  映画: "えいが",
  時間: "じかん",
  有名: "ゆうめい",
  来月: "らいげつ",
  来週: "らいしゅう",
  歴史: "れきし",
  毎日: "まいにち",
  準備: "じゅんび",
  漢字: "かんじ",
  田中: "たなか",
  留学: "りゅうがく",
  病気: "びょうき",
  空港: "くうこう",
  約束: "やくそく",
  練習: "れんしゅう",
  自分: "じぶん",
  試験: "しけん",
  資料: "しりょう",
  遅刻: "ちこく",
  部屋: "へや",
  野菜: "やさい",
  電話: "でんわ",
  電車: "でんしゃ",
  頑張: "がんば",
  風邪: "かぜ",

  // Single kanji (verbs/adjectives/nouns with okurigana left outside <ruby>)
  中: "なか",
  人: "ひと",
  今: "いま",
  休: "やす",
  何: "なに",
  作: "つく",
  使: "つか",
  借: "か",
  兄: "あに",
  入: "はい",
  冷: "つめ",
  出: "で",
  前: "まえ",
  取: "と",
  合: "あ",
  声: "こえ",
  大: "おお",
  妹: "いもうと",
  安: "やす",
  客: "きゃく",
  家: "いえ",
  寒: "さむ",
  寝: "ね",
  帰: "かえ",
  店: "みせ",
  弟: "おとうと",
  彼: "かれ",
  後: "うし",
  忘: "わす",
  忙: "いそが",
  思: "おも",
  持: "も",
  撮: "と",
  教: "おし",
  新: "あたら",
  早: "はや",
  時: "とき",
  晴: "は",
  暑: "あつ",
  暇: "ひま",
  暖: "あたた",
  暗: "くら",
  書: "か",
  服: "ふく",
  朝: "あさ",
  本: "ほん",
  止: "と",
  母: "はは",
  歩: "ある",
  治: "なお",
  泣: "な",
  消: "け",
  点: "てん",
  物: "もの",
  痛: "いた",
  私: "わたし",
  秋: "あき",
  空: "そら",
  窓: "まど",
  終: "お",
  置: "お",
  聞: "き",
  脱: "ぬ",
  落: "お",
  行: "い",
  見: "み",
  覚: "おぼ",
  読: "よ",
  買: "か",
  貸: "か",
  赤: "あか",
  起: "お",
  足: "あし",
  踏: "ふ",
  迎: "むか",
  送: "おく",
  道: "みち",
  金: "かね",
  開: "あ",
  降: "ふ",
  雨: "あめ",
  静: "しず",
  頭: "あたま",
  食: "た",
  飲: "の",
  駅: "えき",
  高: "たか",
};

const SORTED_DICT_KEYS = Object.keys(DICTIONARY).sort(
  (a, b) => b.length - a.length
);

const EXPLICIT_RUBY_RE = /^\{([^{}|]+)\|([^{}|]+)\}/;

/**
 * Splits a string into plain text and `<ruby>` segments so every kanji has
 * accurate hiragana directly above only the kanji characters (okurigana stays plain).
 * Also supports explicit `{漢字|かんじ}` overrides if present.
 */
export function annotateFurigana(text: string): FuriganaSegment[] {
  const segments: FuriganaSegment[] = [];
  let textBuf = "";

  const flushText = () => {
    if (textBuf) {
      segments.push({ type: "text", text: textBuf });
      textBuf = "";
    }
  };

  let i = 0;
  while (i < text.length) {
    const ch = text[i];

    // Optional explicit `{base|reading}` syntax
    if (ch === "{") {
      const match = EXPLICIT_RUBY_RE.exec(text.slice(i));
      if (match) {
        flushText();
        segments.push({ type: "ruby", base: match[1], reading: match[2] });
        i += match[0].length;
        continue;
      }
    }

    if (!KANJI_CHAR_RE.test(ch)) {
      textBuf += ch;
      i += 1;
      continue;
    }

    const slice = text.slice(i);
    let matched: { base: string; reading: string } | null = null;

    // 1. Check longest dictionary matches (>= 2 chars) first so compounds like 来月/来週/使役形 win over single kanji
    for (const key of SORTED_DICT_KEYS) {
      if (key.length < 2) break;
      if (slice.startsWith(key)) {
        matched = { base: key, reading: DICTIONARY[key] };
        break;
      }
    }

    // 2. Check context-sensitive single-kanji rules (e.g. 来る/来ない/来ません, 着く/着る, 話では/話す)
    if (!matched) {
      for (const rule of CONTEXT_RULES) {
        if (slice.startsWith(rule.kanji)) {
          const after = slice.slice(rule.kanji.length);
          if (!rule.followedBy || rule.followedBy.test(after)) {
            matched = { base: rule.kanji, reading: rule.reading };
            break;
          }
        }
      }
    }

    // 3. Fallback to single-kanji dictionary entries
    if (!matched && DICTIONARY[ch]) {
      matched = { base: ch, reading: DICTIONARY[ch] };
    }

    if (matched) {
      flushText();
      segments.push({ type: "ruby", base: matched.base, reading: matched.reading });
      i += matched.base.length;
    } else {
      textBuf += ch;
      i += 1;
    }
  }

  flushText();
  return segments;
}

/** Converts annotated segments into pure reading text (replacing each kanji base with its furigana). */
export function toKanaReading(text: string): string {
  return annotateFurigana(text)
    .map((seg) => (seg.type === "ruby" ? seg.reading : seg.text))
    .join("");
}

/** Returns any kanji characters that were not annotated with furigana. */
export function findUnannotatedKanji(text: string): string[] {
  const missing: string[] = [];
  for (const seg of annotateFurigana(text)) {
    if (seg.type === "text") {
      for (const ch of seg.text) {
        if (KANJI_CHAR_RE.test(ch)) missing.push(ch);
      }
    }
  }
  return missing;
}
