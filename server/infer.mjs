const online = process.env.ATLAS_ONLINE === "1";

export async function infer(messages, fields, schema) {
  if (online) throw Error("Эта функция недоступна в онлайн-режиме.");
  return runOllama(messages, fields, schema);
}

export async function runOllama(messages, fields, schema, model = "qwen3.5:4b") {
  const properties = Object.fromEntries(fields.map(key => [key, {type: "string"}]));
  let response;
  try {
    response = await fetch("http://127.0.0.1:11434/api/chat", {
      method: "POST", signal: AbortSignal.timeout(240000),
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({model, messages, think: false, stream: false,
        format: schema || {type: "object", properties, required: fields},
        options: {temperature: 0, num_predict: 4096, num_ctx: 8192}})
    });
  } catch {
    throw Error("Нет ответа от локальной модели. Проверьте, что Ollama запущена, и повторите.");
  }
  if (response.status === 404 && model === "qwen3.5:4b") throw Error("Установите локальную модель командой ollama pull qwen3.5:4b.");
  if (!response.ok) throw Error("Ollama не смогла обработать страницу. Проверьте локальную модель и повторите.");
  const reply = await response.json();
  try {
    const result = JSON.parse(reply.message.content);
    if (reply.done_reason === "length" || fields.some(key => typeof result[key] !== "string")) throw Error();
    return result;
  } catch { throw Error("Модель вернула неполный результат. Повторите обработку."); }
}
