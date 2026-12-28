const supported = ["ru", "en", "es"];
let saved;
try { saved = localStorage.getItem("catalog.language"); } catch {}
export const locale = supported.includes(saved) ? saved : "ru";

// Russian UI text is also the fallback in the HTML. Values are English and Spanish.
const messages = {
  "Kids' Tales Atlas · Сказки для чтения вслух": ["Kids' Tales Atlas · Stories to read aloud", "Kids' Tales Atlas · Cuentos para leer en voz alta"],
  "Распознавание и перевод": ["OCR and translation", "OCR y traducción"],
  "Перевести": ["Translate", "Traducir"],
  "Перевод": ["Translation", "Traducción"],
  "Сервис перевода": ["Translation service", "Servicio de traducción"],
  "Распознанный текст": ["Recognized text", "Texto reconocido"],
  "Только распознавание": ["OCR only", "Solo OCR"],
  "Распознать страницу": ["Recognize page", "Reconocer página"],
  "Распознать и перевести": ["Recognize and translate", "Reconocer y traducir"],
  "Перевести текст": ["Translate text", "Traducir texto"],
  "Загружаем скан…": ["Loading scan…", "Cargando imagen…"],
  "Распознаём текст…": ["Recognizing text…", "Reconociendo texto…"],
  "Переводим текст…": ["Translating text…", "Traduciendo texto…"],
  "Не удалось распознать страницу.": ["OCR failed. Check the original language and retry.", "No se pudo reconocer la página. Revisa el idioma original e inténtalo de nuevo."],
  "Сервис недоступен. Повторите попытку.": ["Service unavailable. Please try again.", "Servicio no disponible. Inténtalo de nuevo."],
  "Читать вслух": ["Read aloud", "Leer en voz alta"],
  "Голос": ["Voice", "Voz"],
  "Медленно": ["Slow", "Lento"],
  "Спокойно": ["Gentle", "Pausado"],
  "Обычно": ["Normal", "Normal"],
  "Остановить": ["Stop", "Detener"],
  "Голос для этого языка недоступен на устройстве.": ["No voice is available for this language on this device.", "No hay una voz disponible para este idioma en este dispositivo."],
  "Название": ["Title", "Título"],
  "Автор": ["Author", "Autor"],
  "Иллюстрации": ["Illustrations", "Ilustraciones"],
  "Издательство": ["Publisher", "Editorial"],
  "Год издания": ["Published", "Año de publicación"],
  "Страна издания": ["Published in", "País de publicación"],
  "Страниц": ["Pages", "Páginas"],
  "Библиотека": ["Library", "Biblioteca"],
  "Предоставлено": ["Contributed by", "Aportado por"],
  "Поиск": ["Search", "Buscar"],
  "Название или автор": ["Title or author", "Título o autor"],
  "Тогда × МИРА": ["Togda × MIRA", "Togda × MIRA"],
  "Открыть на сайте библиотеки": ["Open on the library website", "Abrir en la biblioteca"],
  "Не удалось сохранить закладку.": ["Could not save bookmark.", "No se pudo guardar el marcador."],
  "Навигация": ["Navigation", "Navegación"],
  "Закладки": ["Bookmarks", "Marcadores"],
  "Язык интерфейса": ["Interface language", "Idioma de la interfaz"],
  "Глобус книг": ["Book globe", "Globo de los libros"],
  "Детские книги со всего мира.": ["Children’s books from around the world.", "Libros infantiles de todo el mundo."],
  "Отдалить глобус": ["Zoom out", "Alejar"],
  "Приблизить глобус": ["Zoom in", "Acercar"],
  "Все коллекции": ["All collections", "Todas las colecciones"],
  "Коллекции": ["Collections", "Colecciones"],
  "Каталог": ["Catalog", "Catálogo"],
  "Книги «Тогда»": ["Togda books", "Libros de Togda"],
  "Библиотека детских книг": ["Children’s library", "Biblioteca infantil"],
  "Страна": ["Country", "País"],
  "Все страны": ["All countries", "Todos los países"],
  "Язык": ["Language", "Idioma"],
  "Все языки": ["All languages", "Todos los idiomas"],
  "Жанр": ["Genre", "Género"],
  "Подколлекции": ["Subcollections", "Subcolecciones"],
  "Все подколлекции": ["All subcollections", "Todas las subcolecciones"],
  "Годы издания": ["Publication years", "Años de publicación"],
  "С какого года": ["From year", "Desde el año"],
  "По какой год": ["Through year", "Hasta el año"],
  "Случайная история": ["Random story", "Cuento al azar"],
  "Загружаем книги…": ["Loading books…", "Cargando libros…"],
  "Страницы каталога": ["Catalog pages", "Páginas del catálogo"],
  "Предыдущая страница": ["Previous page", "Página anterior"],
  "Следующая страница": ["Next page", "Página siguiente"],
  "Попробовать ещё раз": ["Try again", "Volver a intentar"],
  "Вернуться в каталог": ["Back to catalog", "Volver al catálogo"],
  "Страницы книги": ["Book pages", "Páginas del libro"],
  "Повторить": ["Retry", "Reintentar"],
  "Миниатюры страниц": ["Page thumbnails", "Miniaturas de páginas"],
  "Слушать": ["Listen", "Escuchar"],
  "Скорость чтения": ["Reading speed", "Velocidad de lectura"],
  "Скрыть миниатюры": ["Hide thumbnails", "Ocultar miniaturas"],
  "Показать миниатюры": ["Show thumbnails", "Mostrar miniaturas"],
  "Режим чтения": ["Reading mode", "Modo de lectura"],
  "Оригинал": ["Original", "Original"],
  "С переводом": ["With translation", "Con traducción"],
  "Язык оригинала": ["Original language", "Idioma original"],
  "Язык перевода": ["Translation language", "Idioma de traducción"],
  "Добавить закладку": ["Add bookmark", "Añadir marcador"],
  "Настройки чтения": ["Reading settings", "Ajustes de lectura"],
  "О книге": ["About the book", "Sobre el libro"],
  "На весь экран": ["Full screen", "Pantalla completa"],
  "Масштаб": ["Zoom", "Zoom"],
  "Размер текста": ["Text size", "Tamaño del texto"],
  "Озвучивание через Google Переводчик · онлайн": ["Read aloud with Google Translate · online", "Lectura en voz alta con el Traductor de Google · en línea"],
  "Громкость": ["Volume", "Volumen"],
  "Повторить фрагмент": ["Replay passage", "Repetir fragmento"],
  "Закрыть сведения": ["Close details", "Cerrar detalles"],
  " · стр. ": [" · p. ", " · pág. "],
  "Пока нет закладок.": ["No bookmarks yet.", "Aún no hay marcadores."],
  "Найдено книг: ": ["Books found: ", "Libros encontrados: "],
  "По этим условиям книг не найдено.": ["No books match these filters.", "No hay libros que coincidan con estos filtros."],
  "Тогда": ["Togda", "Togda"],
  " мин": [" min", " min"],
  "Страница ": ["Page ", "Página "],
  " из ": [" of ", " de "],
  "Открываем книгу…": ["Opening book…", "Abriendo el libro…"],
  "Книга не найдена.": ["Book not found.", "No se encontró el libro."],
  "Каталог недоступен.": ["Catalog unavailable.", "El catálogo no está disponible."],
  "Автоматически": ["Automatic", "Automático"],
  "На этой странице нет печатного текста.": ["There is no printed text on this page.", "Esta página no contiene texto impreso."],
  "Готовим страницу…": ["Preparing page…", "Preparando la página…"],
  "Ищем слово на скане…": ["Looking for the word on the scan…", "Buscando la palabra en la imagen…"],
  "Слово выделено на скане.": ["Word highlighted on the scan.", "Palabra resaltada en la imagen."],
  "Точное совпадение не найдено.": ["No exact match found.", "No se encontró una coincidencia exacta."],
  "Обработать страницы этой книги? В зависимости от языка и настроек сканы могут отправляться в OCR.space, а текст — в MyMemory. Продолжайте только для разрешённых материалов.": ["Process pages from this book? Depending on language and settings, scans may be sent to OCR.space and text to MyMemory. Continue only if you have permission to share this material.", "¿Procesar páginas de este libro? Según el idioma y la configuración, las imágenes pueden enviarse a OCR.space y el texto a MyMemory. Continúa solo si tienes permiso para compartir este material."],
  "Онлайн-обработка отменена.": ["Online processing canceled.", "Se canceló el procesamiento en línea."],
  "Страница недоступна.": ["Page unavailable.", "Página no disponible."],
  "Текст перевода": ["Translation text", "Texto traducido"],
  "Сохранить": ["Save", "Guardar"],
  "Отмена": ["Cancel", "Cancelar"],
  "Прочитать абзац": ["Read paragraph aloud", "Leer párrafo en voz alta"],
  "Закрыть": ["Close", "Cerrar"],
  "Исправить перевод": ["Edit translation", "Corregir traducción"],
  "Найти слово": ["Find word", "Buscar palabra"],
  "Чтобы прослушать всю страницу, нажмите «Слушать».": ["Select Listen to hear the entire page.", "Pulsa Escuchar para oír toda la página."],
  "Пауза": ["Pause", "Pausa"],
  "Удалить закладку": ["Remove bookmark", "Eliminar marcador"],
  ", страница ": [", page ", ", página "],
  "Конец книги или следующая страница недоступна.": ["End of book or next page unavailable.", "Fin del libro o página siguiente no disponible."],
  "Открываем страницу…": ["Opening page…", "Abriendo la página…"],
  "Не удалось загрузить скан из библиотеки.": ["Could not load the scan from the library.", "No se pudo cargar la imagen de la biblioteca."],
  "Соседняя страница ": ["Facing page ", "Página contigua "],
  "Выйти из полного экрана": ["Exit full screen", "Salir de pantalla completa"],
  "Закладка сохранена": ["Bookmark saved", "Marcador guardado"],
  "Закладка удалена": ["Bookmark removed", "Marcador eliminado"],
  "Продолжить": ["Resume", "Continuar"],
  "Не удалось загрузить озвучивание. Проверьте подключение и попробуйте ещё раз.": ["Could not load audio. Check your connection and try again.", "No se pudo cargar el audio. Comprueba tu conexión y vuelve a intentarlo."],
  "Запись каталога": ["Catalog entry", "Ficha del catálogo"],
  "Открыть оригинал": ["Open original", "Abrir original"],
  "Интерактивный глобус. Вращайте мышью или стрелками, меняйте масштаб клавишами плюс и минус. Нажмите Enter для выбора страны в центре.": ["Interactive globe. Drag or use arrow keys to rotate. Use plus and minus to zoom. Press Enter to explore the centered country.", "Globo interactivo. Arrastra o usa las flechas para girar. Usa más y menos para cambiar el zoom. Pulsa Intro para explorar el país del centro."],
  "Нужен скан JPEG или PNG.": ["A JPEG or PNG scan is required.", "Se requiere una imagen JPEG o PNG."],
  "OCR.space не распознал страницу. Проверьте ключ, язык и лимит.": ["OCR.space could not read the page. Check the key, language and quota.", "OCR.space no pudo leer la página. Comprueba la clave, el idioma y la cuota."],
  "MyMemory — лимит перевода исчерпан.": ["MyMemory translation quota reached.", "Se agotó la cuota de traducción de MyMemory."],
  "MyMemory не вернул перевод. Проверьте языковую пару.": ["MyMemory returned no translation. Check the language pair.", "MyMemory no devolvió una traducción. Comprueba el par de idiomas."],
  " не отвечает. Проверьте подключение и повторите.": [" is unavailable. Check your connection and retry.", " no responde. Comprueba tu conexión y vuelve a intentarlo."],
  " — лимит запросов исчерпан.": [" request limit reached.", " ha agotado la cuota de solicitudes."],
  " — ошибка HTTP ": [" — HTTP error ", " — error HTTP "],
  " — неверный формат ответа.": [" returned an invalid response.", " devolvió una respuesta inválida."],
  "Не удалось загрузить скан из библиотеки. Повторите попытку.": ["Could not load the scan from the library. Try again.", "No se pudo cargar la imagen de la biblioteca. Vuelve a intentarlo."],
  "Не удалось определить язык. Выберите его вручную.": ["Language detection failed. Select it manually.", "No se detectó el idioma. Selecciónalo manualmente."],
  "Недопустимая страница или язык.": ["Invalid page or language.", "Página o idioma no válido."],
  "Страница не найдена.": ["Page not found.", "No se encontró la página."],
  "Подтвердите онлайн-обработку.": ["Confirm online processing.", "Confirma el procesamiento en línea."],
  "Модель вернула пустой перевод. Повторите попытку.": ["The model returned an empty translation. Try again.", "La traducción está vacía. Vuelve a intentarlo."],
  "Недопустимый выбор слова.": ["Invalid word selection.", "Selección de palabra no válida."],
  "Слово не найдено.": ["Word not found.", "No se encontró la palabra."],
  "Нет координат слов.": ["Word positions unavailable.", "No se dispone de las posiciones de las palabras."],
  "Не удалось сверить все фрагменты с оригиналом. Повторите перевод.": ["Some passages could not be matched. Retry translation.", "No se pudieron alinear todos los fragmentos. Repite la traducción."],
  "Слишком длинная правка.": ["Edit too long.", "La corrección es demasiado larga."],
  "Неверный формат правки.": ["Invalid edit format.", "Formato de corrección no válido."],
  "Введите текст фрагмента.": ["Enter the passage text.", "Introduce el texto del fragmento."],
  "Текст изменился. Откройте страницу заново.": ["The text changed. Reopen the page.", "El texto cambió. Vuelve a abrir la página."],
  "Нет ответа от локальной модели. Проверьте, что Ollama запущена, и повторите.": ["No response from the local model. Check that Ollama is running and retry.", "El modelo local no responde. Comprueba que Ollama esté en ejecución y vuelve a intentarlo."],
  "Установите локальную модель командой ollama pull qwen3.5:4b.": ["Install the local model with ollama pull qwen3.5:4b.", "Instala el modelo local con ollama pull qwen3.5:4b."],
  "Ollama не смогла обработать страницу. Проверьте локальную модель и повторите.": ["Ollama could not process the page. Check the local model and retry.", "Ollama no pudo procesar la página. Comprueba el modelo local y vuelve a intentarlo."],
  "Модель вернула неполный результат. Повторите обработку.": ["Incomplete model response. Try again.", "La respuesta del modelo está incompleta. Vuelve a intentarlo."],
  "Проверьте установку Tesseract и выполните node scripts/setup-scan-ocr.mjs.": ["Check Tesseract and run node scripts/setup-scan-ocr.mjs.", "Comprueba la instalación de Tesseract y ejecuta node scripts/setup-scan-ocr.mjs."],
  "Не удалось измерить страницу.": ["Could not determine page size.", "No se pudo determinar el tamaño de la página."],
  "Не удалось выполнить запрос. Повторите попытку.": ["Request failed. Try again.", "No se pudo completar la solicitud. Vuelve a intentarlo."],
};
export function t(text) {
  return locale === "ru" ? text : messages[text]?.[locale === "en" ? 0 : 1] ?? text;
}

export function requestError(message) {
  if (Object.hasOwn(messages, message)) return t(message);
  const service = /^(OCR\.space|MyMemory)( .+?)(\d{3})?$/.exec(message);
  if (service && Object.hasOwn(messages, service[2])) return service[1] + t(service[2]) + (service[3] || "");
  return t("Не удалось выполнить запрос. Повторите попытку.");
}

export function setupLanguage() {
  document.documentElement.lang = locale;
  const picker = document.querySelector("#interface-language");
  const reader = document.querySelector("#reader-language");
  reader?.replaceChildren(...Array.from(picker.options, option => option.cloneNode(true)));
  for (const select of [picker, reader].filter(Boolean)) {
    select.value = locale;
    select.onchange = () => {
      try { localStorage.setItem("catalog.language", select.value); } catch {}
      location.reload();
    };
  }
  // Run once before any catalog records or book passages are inserted.
  const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const key = node.data.trim();
    if (Object.hasOwn(messages, key)) node.data = node.data.replace(key, t(key));
  }
  for (const attr of ["aria-label", "title", "placeholder"]) {
    for (const el of document.querySelectorAll("[" + attr + "]"))
      el.setAttribute(attr, t(el.getAttribute(attr)));
  }
}
