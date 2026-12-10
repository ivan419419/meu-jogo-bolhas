export type EfeitoSom = "tiro" | "estouro" | "queda" | "vitoria" | "derrota" | "troca" | "botao";

export class AudioJogo {
  private contexto: AudioContext | null = null;
  private mudo: boolean;

  constructor(mudoInicial: boolean) {
    this.mudo = mudoInicial;
  }

  get estaMudo(): boolean {
    return this.mudo;
  }

  definirMudo(mudo: boolean): void {
    this.mudo = mudo;
    if (!this.contexto) return;
    if (mudo) void this.contexto.suspend();
    else void this.contexto.resume();
  }

  retomar(): void {
    if (this.mudo) return;
    const contexto = this.garantirContexto();
    if (contexto?.state === "suspended") void contexto.resume();
  }

  tocar(efeito: EfeitoSom): void {
    if (this.mudo) return;
    const contexto = this.garantirContexto();
    if (!contexto) return;
    if (contexto.state === "suspended") void contexto.resume();
    const agora = contexto.currentTime;

    if (efeito === "tiro") {
      this.tom(contexto, "triangle", agora, 0.09, 240, 130, 0.045);
    } else if (efeito === "estouro") {
      this.tom(contexto, "square", agora, 0.12, 540, 180, 0.05);
      this.ruido(contexto, agora, 0.08, 0.045);
    } else if (efeito === "queda") {
      this.tom(contexto, "sine", agora, 0.18, 320, 120, 0.04);
    } else if (efeito === "vitoria") {
      this.tom(contexto, "sine", agora, 0.22, 523.25, 523.25, 0.05);
      this.tom(contexto, "sine", agora + 0.1, 0.22, 659.25, 659.25, 0.05);
      this.tom(contexto, "sine", agora + 0.2, 0.32, 783.99, 783.99, 0.055);
    } else if (efeito === "derrota") {
      this.tom(contexto, "triangle", agora, 0.2, 220, 196, 0.045);
      this.tom(contexto, "triangle", agora + 0.18, 0.32, 196, 147, 0.045);
    } else if (efeito === "troca") {
      this.tom(contexto, "sine", agora, 0.05, 660, 880, 0.03);
    } else {
      this.tom(contexto, "sine", agora, 0.04, 440, 440, 0.025);
    }
  }

  private garantirContexto(): AudioContext | null {
    if (this.contexto) return this.contexto;
    const construtor = window.AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!construtor) return null;
    try {
      this.contexto = new construtor();
    } catch {
      return null;
    }
    return this.contexto;
  }

  private tom(
    contexto: AudioContext,
    tipo: OscillatorType,
    inicio: number,
    duracao: number,
    frequenciaInicial: number,
    frequenciaFinal: number,
    volume: number,
  ): void {
    const oscilador = contexto.createOscillator();
    const ganho = contexto.createGain();
    oscilador.type = tipo;
    oscilador.frequency.setValueAtTime(frequenciaInicial, inicio);
    oscilador.frequency.exponentialRampToValueAtTime(Math.max(1, frequenciaFinal), inicio + duracao);
    ganho.gain.setValueAtTime(Math.max(0.0001, volume), inicio);
    ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + duracao);
    oscilador.connect(ganho);
    ganho.connect(contexto.destination);
    oscilador.start(inicio);
    oscilador.stop(inicio + duracao);
  }

  private ruido(contexto: AudioContext, inicio: number, duracao: number, volume: number): void {
    const amostras = Math.max(1, Math.floor(contexto.sampleRate * duracao));
    const buffer = contexto.createBuffer(1, amostras, contexto.sampleRate);
    const dados = buffer.getChannelData(0);
    for (let i = 0; i < amostras; i += 1) dados[i] = (Math.random() * 2 - 1) * (1 - i / amostras);
    const fonte = contexto.createBufferSource();
    const ganho = contexto.createGain();
    fonte.buffer = buffer;
    ganho.gain.setValueAtTime(Math.max(0.0001, volume), inicio);
    ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + duracao);
    fonte.connect(ganho);
    ganho.connect(contexto.destination);
    fonte.start(inicio);
    fonte.stop(inicio + duracao);
  }
}
