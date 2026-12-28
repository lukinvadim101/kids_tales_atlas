import { GooglePlayer, googleVoice } from "./google-speech.js";

export class GoogleSpeechService {
  constructor(player = new GooglePlayer()) {
    this.player = player;
    this.state = "stopped";
  }
  voices() { return [googleVoice]; }
  stop() { this.state = "stopped"; this.player.stop(); }
  pause() {
    if (this.state !== "playing") return;
    this.state = "paused";
    this.player.pause();
    this.emit("Paused");
  }
  resume() {
    if (this.state !== "paused") return;
    this.state = "playing";
    this.player.resume();
    this.emit("Reading");
  }
  play(book, { language, speed, start = 0, end = book.sentences.length }, report) {
    this.stop();
    let sentence = book.sentences[start];
    if (!sentence) return;
    let progress = sentence.start / book.text.length;
    this.emit = status => report({ state: this.state, status, sentence, mode: sentence.mode, progress });
    function* passages() {
      for (let index = start; index < end; index++)
        yield { index, text: book.sentences[index].text };
    }
    this.state = "playing";
    this.emit("Loading Google audio…");
    this.player.play(passages(), { language, speed,
      onStart: index => {
        sentence = book.sentences[index];
        progress = sentence.start / book.text.length;
        this.emit("Reading");
      },
      onEnd: () => {
        this.state = "stopped";
        progress = sentence.end / book.text.length;
        this.emit("Finished");
      },
      onError: message => { this.state = "stopped"; this.emit(message); }
    });
  }
}
