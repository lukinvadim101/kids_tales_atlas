// Reviewed readings belong to one specific scan. Never match on page number alone.
const bicycle = {
  ru: `Вылетает из ворот
и уносится вперед.
Кто? Куда?
Пропал и след, —
укатил велосипед!

Он вперед летит, летит,
он в рожок трубит, трубит,
два блестящих колеса
и стальная полоса,`,
  en: `Out through the gate it flies,
and away it goes!
Who? Where to?
Gone without a trace —
the bicycle has sped away!

On it flies, on it flies,
tooting its horn, toot, toot!
Two gleaming wheels
and a strip of steel,`,
  es: `Sale volando por el portón
y se aleja a toda velocidad.
¿Quién? ¿Adónde?
¡Ni rastro queda ya!
¡La bicicleta se va!

Vuela que vuela,
toca la bocina, ¡pi, pi!
Dos ruedas relucientes
y una tira de acero,`,
};

// 金太郎 (1948), page 5. Read the seven columns from right to left.
const kintaro = {
  ja: `ハッケヨイ
ハッケヨイ
しょうぶ　あったり
たぬきはえらいぞ
きつねにかったぞ
あかいかきのみ
ほうびにやるぞ`,
  ru: `Ну-ка, давай!
Ну-ка, давай!
Поединок окончен!
Молодец, тануки!
Ты победил лису!
Вот тебе в награду
красная хурма!`,
  en: `Come on, come on!
Come on, come on!
The match is over!
Well done, Tanuki!
You beat the fox!
Here’s a red persimmon
for your prize!`,
  es: `¡Vamos, vamos!
¡Vamos, vamos!
¡Se acabó el combate!
¡Muy bien, Tanuki!
¡Le ganaste al zorro!
Aquí tienes un caqui rojo
de premio.`,
};

const readings = new Map([
  ["https://www.childrenslibrary.org/library/books/_/___kint_00350005/book/images/___kint_00350005-0005-thumb20.jpg", {source:"ja", text:kintaro}],
  ["https://www.togdazine.ru/images/gallery/339/1170/abee9914750282354e4d7d8c4a8f51bf.jpg", {source:"ru", text:bicycle}],
]);

export function reviewedReading(url, from) {
  const reading = readings.get(url);
  return reading?.source === from ? reading?.text : undefined;
}

export const titles = {
  "icdl-___kint_00350005": {
    ru: {title:"Кинтаро", author:""},
    en: {title:"Kintarō", author:""},
    es: {title:"Kintarō", author:""},
  },
  "togda-2275": {
    en: {title:"The Bicycle", author:"Tatiana Tess"},
    es: {title:"La bicicleta", author:"Tatiana Tess"},
  },
  "icdl-pottale_00870012": {
    ru: {title:"Сказка о кролике Питере", author:"Беатрис Поттер"},
    es: {title:"El cuento de Perico el conejo", author:"Beatrix Potter"},
  },
};
