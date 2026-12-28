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

const readings = new Map([
  ["https://www.togdazine.ru/images/gallery/339/1170/abee9914750282354e4d7d8c4a8f51bf.jpg", bicycle],
]);

export function reviewedReading(url, from) {
  return from === "ru" ? readings.get(url) : undefined;
}

export const titles = {
  "togda-2275": {
    en: {title:"The Bicycle", author:"Tatiana Tess"},
    es: {title:"La bicicleta", author:"Tatiana Tess"},
  },
  "icdl-pottale_00870012": {
    ru: {title:"Сказка о кролике Питере", author:"Беатрис Поттер"},
    es: {title:"El cuento de Perico el conejo", author:"Beatrix Potter"},
  },
};
