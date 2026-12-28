import { passagesByPage } from "./peter-passages.js";

// The opening folios of the Henry Altemus edition, as digitized by ICDL.
// Coordinates are percentages of the unmodified page image.
export const sampleId = "icdl-pottale_00870012";
const base = "https://www.childrenslibrary.org/library/books/p/pottale_00870012/";
export const sampleBook = {
  id: sampleId,
  title: "The Tale of Peter Rabbit",
  author: "Beatrix Potter",
  source_id: "icdl",
  source_identifier: "pottale_00870012",
  source_name: "International Children’s Digital Library",
  source_url: base + "index.html",
  original_url: base + "book/index.html",
  scan_page_count: 136,
  languages: ["en"],
  contributors: [{ name: "Beatrix Potter", roles: ["Author"] }],
  places: [
    { name: "United States", role: "Publication" },
    { name: "United Kingdom", role: "Origin" },
  ],
  rights: [],
  related: [],
  rights_notice: "Personal reading at ICDL.",
  editions: [
    {
      title: "The Tale of Peter Rabbit",
      publisher: "Henry Altemus Company",
      source_url: base + "index.html",
    },
  ],
};
const passages = {
  13: [
    [
      [20.8, 27.2, 57.2, 27.6],
      "Once upon a time there were four little Rabbits, and their names were Flopsy, Mopsy, Cotton-tail, and Peter.",
      "Жили-были четыре крольчонка. Звали их Флопси, Мопси, Пушистый Хвостик и Питер.",
      "Érase una vez una familia de cuatro conejitos. Se llamaban Pelusa, Pitusa, Colita de Algodón y Pedro.",
    ],
    [
      [20.8, 56.3, 57.2, 11.7],
      "They lived with their Mother in a sand-bank, underneath the root of a very big fir-tree.",
      "Они жили с мамой в песчаной норке под корнем огромной ели.",
      "Vivían con su madre en un terraplén de arena, bajo la raíz de un abeto enorme.",
    ],
  ],
  16: [
    [
      [25, 36.4, 56.8, 19.3],
      "‘Now, my dears,’ said old Mrs. Rabbit one morning, ‘you may go into the fields or down the lane, but don’t go into Mr. McGregor’s garden.’",
      "— Детки мои, — сказала однажды утром мама Крольчиха, — можете пойти в поле или побегать по дорожке, только не ходите в огород мистера Макгрегора.",
      "—Hijitos míos —dijo una mañana la señora Coneja—, podéis ir al campo o por el camino, pero no entréis en el huerto del señor McGregor.",
    ],
  ],
  20: [
    [
      [28.4, 41.5, 56, 11.7],
      "Your Father had an accident there; he was put in a pie by Mrs. McGregor.",
      "С вашим папой там приключилась беда. Миссис Макгрегор запекла его в пироге.",
      "Allí le ocurrió una desgracia a vuestro padre. La señora McGregor lo metió en un pastel.",
    ],
  ],
  24: [
    [
      [26.3, 39.5, 57, 12.4],
      "Now run along, and don’t get into mischief. I am going out.’",
      "А теперь бегите и не шалите. Я ухожу.",
      "Ahora salid a jugar y no hagáis travesuras. Voy a salir.",
    ],
  ],
};
const rtl = {
  13: [
    [
      "كان يا ما كان أربعة أرانب صغيرة، أسماؤها فلوبسي وموبسي وذيل القطن وبيتر.",
      "روزی روزگاری چهار بچه‌خرگوش بودند به نام‌های فلاپسی، ماپسی، دم‌پنبه‌ای و پیتر.",
    ],
    [
      "كانت تعيش مع أمها في جرف رملي تحت جذر شجرة تنوب ضخمة.",
      "آن‌ها با مادرشان در تپه‌ای شنی، زیر ریشهٔ درخت نراد بسیار بزرگی زندگی می‌کردند.",
    ],
  ],
  16: [
    [
      "قالت الأم ذات صباح: «يا صغاري، يمكنكم الذهاب إلى الحقول أو السير في الدرب، لكن لا تدخلوا حديقة السيد ماكغريغور.",
      "یک روز صبح خانم خرگوش گفت: «عزیزانم، می‌توانید به مزرعه یا کوچه بروید، اما به باغ آقای مک‌گرگور نروید.",
    ],
  ],
  20: [
    [
      "لقد أصاب أباكم مكروه هناك، فقد وضعته السيدة ماكغريغور في فطيرة.",
      "آنجا بلایی سر پدرتان آمد. خانم مک‌گرگور او را توی پای گذاشت.",
    ],
  ],
  24: [
    [
      "والآن انطلقوا ولا تثيروا المتاعب. سأخرج».",
      "حالا بروید بازی کنید و شیطنت نکنید. من دارم بیرون می‌روم.»",
    ],
  ],
};
export function sampleReading(page, target) {
  const aligned = passagesByPage[page];
  if (aligned && ["ru", "en"].includes(target)) {
    const fragments = aligned.map((f) => ({
      ...f,
      translation: target === "en" ? f.original : f.translation,
    }));
    return {
      language: "en",
      fragments,
      original: fragments.map((f) => f.original).join(" "),
      translation: fragments.map((f) => f.translation).join(" "),
    };
  }
  if (page >= 25 && page <= 130 && page % 4 !== 0)
    return { language: "en", original: "", translation: "", fragments: [] };
  if ([2, 4, 5, 7, 8, 10, 11, 12, 14, 15, 17, 18, 19, 22, 23].includes(page))
    return { language: "en", original: "", translation: "", fragments: [] };
  if (!["en", "es", "ru", "ar", "fa"].includes(target) || !passages[page]) return null;
  const index = { en: 1, ru: 2, es: 3 }[target];
  const fragments = passages[page].map((row, i) => ({
    rect: row[0],
    original: row[1],
    translation: row[index] ?? rtl[page][i][target === "ar" ? 0 : 1],
  }));
  return {
    language: "en",
    fragments,
    original: fragments.map((f) => f.original).join("\n\n"),
    translation: fragments.map((f) => f.translation).join("\n\n"),
  };
}
