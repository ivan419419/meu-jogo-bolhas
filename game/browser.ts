import { HexGrid, type HexCoord } from "./logica";
import { atirar, encaixar, moverTiro, type Tiro } from "./tiro";
import { resolverEstouro } from "./estouro";
import { criarGeradorDesafio, lerSementeDesafio } from "./desafio";
import { AudioJogo } from "./audio";

import {
  COLUNAS_CAMPANHA,
  LINHAS_TABULEIRO,
  TOTAL_FASES_CAMPANHA,
  criarDesafioCampanha,
  criarTabuleiroCampanha,
  obterConfiguracaoFaseCampanha,
  type CorCampanha,
} from "./campanha";

type CorBolha = CorCampanha;

const CORES: Record<CorBolha, { fill: string; light: string; dark: string; label: string; mark: string }> = {
  coral: { fill: "#ff6478", light: "#ffc1ca", dark: "#b82f4b", label: "coral", mark: "●" },
  azul: { fill: "#53b8ff", light: "#c1e8ff", dark: "#2270c1", label: "azul", mark: "◆" },
  menta: { fill: "#54dfb3", light: "#c2ffeb", dark: "#158d70", label: "menta", mark: "✚" },
  amarelo: { fill: "#ffd45d", light: "#fff2b8", dark: "#bd8120", label: "amarelo", mark: "★" },
  violeta: { fill: "#b18aff", light: "#e1d1ff", dark: "#6840bb", label: "violeta", mark: "⬟" },
};

const COLUNAS = COLUNAS_CAMPANHA;
const LINHAS = LINHAS_TABULEIRO;
const TIROS_INICIAIS = 32;
const VELOCIDADE = 760;
const MIN_ANGULO = -1.22;
const MAX_ANGULO = 1.22;
const canvas = document.querySelector<HTMLCanvasElement>("#gameCanvas")!;
const ctx = canvas.getContext("2d")!;
const scoreValue = document.querySelector<HTMLElement>("#scoreValue")!;
const shotsValue = document.querySelector<HTMLElement>("#shotsValue")!;
const currentName = document.querySelector<HTMLElement>("#currentName")!;
const nextName = document.querySelector<HTMLElement>("#nextName")!;
const currentSwatch = document.querySelector<HTMLElement>("#currentSwatch")!;
const nextSwatch = document.querySelector<HTMLElement>("#nextSwatch")!;
const statusText = document.querySelector<HTMLElement>("#statusText")!;
const swapButton = document.querySelector<HTMLButtonElement>("#swapButton")!;
const restartButton = document.querySelector<HTMLButtonElement>("#restartButton")!;
const challengeLabel = document.querySelector<HTMLElement>("#challengeLabel")!;
const challengeDescription = document.querySelector<HTMLElement>("#challengeDescription")!;
const challengeFeedback = document.querySelector<HTMLElement>("#challengeFeedback")!;
const challengeButton = document.querySelector<HTMLButtonElement>("#challengeButton")!;
const scoreShareButton = document.querySelector<HTMLButtonElement>("#scoreShareButton")!;
const challengeCard = document.querySelector<HTMLElement>("#challengeCard")!;
const campaignButton = document.querySelector<HTMLButtonElement>("#campaignButton")!;
const nextCampaignButton = document.querySelector<HTMLButtonElement>("#nextCampaignButton")!;
const muteButton = document.querySelector<HTMLButtonElement>("#muteButton")!;
const pauseButton = document.querySelector<HTMLButtonElement>("#pauseButton")!;
const pauseOverlay = document.querySelector<HTMLElement>("#pauseOverlay")!;
const resumeButton = document.querySelector<HTMLButtonElement>("#resumeButton")!;
const introHelp = document.querySelector<HTMLElement>("#introHelp")!;

const padraoInicial: CorBolha[][] = [
  ["coral", "coral", "coral", "menta", "menta", "menta", "amarelo", "amarelo", "amarelo"],
  ["coral", "coral", "menta", "menta", "menta", "amarelo", "amarelo", "violeta", "violeta"],
  ["coral", "coral", "coral", "azul", "azul", "azul", "violeta", "violeta", "violeta"],
  ["coral", "coral", "azul", "azul", "azul", "violeta", "violeta", "amarelo", "amarelo"],
  ["azul", "azul", "azul", "coral", "coral", "amarelo", "amarelo", "amarelo", "menta"],
  ["azul", "azul", "coral", "coral", "coral", "amarelo", "menta", "menta", "menta"],
  ["violeta", "violeta", "violeta", "azul", "azul", "coral", "coral", "menta", "menta"],
];

interface Layout {
  width: number;
  height: number;
  radius: number;
  pitchY: number;
  left: number;
  top: number;
  shooter: { x: number; y: number };
  minX: number;
  maxX: number;
  dangerY: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

interface ProgressoCampanha {
  version: 1;
  fase: number;
  tabuleiro: Array<Array<CorBolha | null>>;
  atual: CorBolha;
  proxima: CorBolha;
  sorteios: number;
  tiros: number;
  pontuacao: number;
  resultado: "won" | "lost" | null;
}

const CHAVE_PROGRESSO_CAMPANHA = "bolhas-campanha-v1";
const CHAVE_AUDIO_MUDO = "bolhas-audio-mudo";
const CORES_VALIDAS = new Set<CorBolha>(["coral", "azul", "menta", "amarelo", "violeta"]);
const REDUZIR_MOVIMENTO = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const PLATAFORMA_NATIVA = Boolean(
  (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(),
);

function lerMudo(): boolean {
  try {
    return window.localStorage.getItem(CHAVE_AUDIO_MUDO) === "1";
  } catch {
    return false;
  }
}

function salvarMudo(mudo: boolean): void {
  try {
    window.localStorage.setItem(CHAVE_AUDIO_MUDO, mudo ? "1" : "0");
  } catch {
    // O jogo continua sem persistir a preferência.
  }
}

const audio = new AudioJogo(lerMudo());

function limparProgressoCampanha(): void {
  try {
    window.localStorage.removeItem(CHAVE_PROGRESSO_CAMPANHA);
  } catch {
    // Armazenamento indisponível.
  }
}

function lerProgressoCampanha(): ProgressoCampanha | null {
  try {
    const raw = window.localStorage.getItem(CHAVE_PROGRESSO_CAMPANHA);
    if (!raw || raw.length > 24_000) return null;
    const value = JSON.parse(raw) as Partial<ProgressoCampanha>;
    if (!value || value.version !== 1 || !Number.isInteger(value.fase)) throw new Error("versão/fase inválida");
    const config = obterConfiguracaoFaseCampanha(value.fase!);
    if (!Array.isArray(value.tabuleiro) || value.tabuleiro.length !== LINHAS) throw new Error("tabuleiro inválido");
    const tabuleiro = value.tabuleiro.map((row) => {
      if (!Array.isArray(row) || row.length !== COLUNAS) throw new Error("linha inválida");
      return row.map((cell) => {
        if (cell !== null && !CORES_VALIDAS.has(cell)) throw new Error("cor inválida");
        return cell;
      });
    });
    if (!CORES_VALIDAS.has(value.atual!) || !CORES_VALIDAS.has(value.proxima!)) throw new Error("munição inválida");
    if (!Number.isInteger(value.sorteios) || value.sorteios! < 0 || value.sorteios! > 1_000) throw new Error("sequência inválida");
    if (!Number.isInteger(value.tiros) || value.tiros! < 0 || value.tiros! > config.tiros) throw new Error("disparos inválidos");
    if (!Number.isSafeInteger(value.pontuacao) || value.pontuacao! < 0 || value.pontuacao! > 1_000_000_000) {
      throw new Error("pontuação inválida");
    }
    if (value.resultado !== null && value.resultado !== "won" && value.resultado !== "lost") throw new Error("resultado inválido");
    const vazias = tabuleiro.flat().every((cell) => cell === null);
    if ((value.resultado === "won") !== vazias || (value.resultado === null && value.tiros === 0)) {
      throw new Error("estado de partida incoerente");
    }
    return {
      version: 1,
      fase: value.fase!,
      tabuleiro,
      atual: value.atual!,
      proxima: value.proxima!,
      sorteios: value.sorteios!,
      tiros: value.tiros!,
      pontuacao: value.pontuacao!,
      resultado: value.resultado!,
    };
  } catch {
    try { window.localStorage.removeItem(CHAVE_PROGRESSO_CAMPANHA); } catch { /* armazenamento indisponível */ }
    return null;
  }
}

let grid: HexGrid<CorBolha>;
let layout: Layout;
let current: CorBolha;
let next: CorBolha;
let shotsLeft = TIROS_INICIAIS;
let score = 0;
let activeShot: Tiro<CorBolha> | null = null;
let gameOver: "won" | "lost" | null = null;
let aimPoint = { x: 0, y: 0 };
let pointerInside = false;
let particles: Particle[] = [];
let lastFrame = performance.now();
let notice = "";
let noticeUntil = 0;
let challengeSeed = lerSementeDesafio(new URLSearchParams(window.location.search).get("desafio"));
let progressoPendente = challengeSeed === null ? lerProgressoCampanha() : null;
let gameRandom: () => number = Math.random;
let randomDraws = 0;
let campaignActive = challengeSeed === null && new URLSearchParams(window.location.search).get("campanha") === "1";
let campaignLevel = progressoPendente?.fase ?? 1;
let animationFrameId = 0;
let loopStopped = false;
let introHelpTimer: number | null = null;
let pausado = false;
let occupiedCoords: HexCoord[] = [];
const gameListeners = new AbortController();

function salvarProgressoCampanha(): void {
  if (!campaignActive || challengeSeed !== null) return;
  try {
    const state: ProgressoCampanha = {
      version: 1,
      fase: campaignLevel,
      tabuleiro: grid.toMatrix(),
      atual: current,
      proxima: next,
      sorteios: randomDraws,
      tiros: shotsLeft,
      pontuacao: score,
      resultado: gameOver,
    };
    window.localStorage.setItem(CHAVE_PROGRESSO_CAMPANHA, JSON.stringify(state));
  } catch {
    // Storage pode estar desativado ou sem espaço; a campanha continua nesta sessão.
  }
}

function centroDaCelula(coord: HexCoord): { x: number; y: number } {
  return {
    x: layout.left + layout.radius + coord.col * layout.radius * 2 + (coord.row % 2 ? layout.radius : 0),
    y: layout.top + coord.row * layout.pitchY,
  };
}

function atualizarCelulasOcupadas(): void {
  occupiedCoords = [];
  const matrix = grid.toMatrix();
  for (let row = 0; row < matrix.length; row += 1) {
    for (let col = 0; col < matrix[row].length; col += 1) {
      if (matrix[row][col] !== null) occupiedCoords.push({ row, col });
    }
  }
}

function novasCoresDisponiveis(board = grid): CorBolha[] {
  const presentes = new Set<CorBolha>();
  for (const row of board.toMatrix()) for (const value of row) if (value !== null) presentes.add(value);
  return [...presentes];
}

function escolherCor(board = grid): CorBolha {
  const disponiveis = novasCoresDisponiveis(board);
  randomDraws += 1;
  return disponiveis[Math.floor(gameRandom() * disponiveis.length)] ?? "coral";
}

function codigoDesafio(seed: number): string {
  return seed.toString(36).toUpperCase();
}

function atualizarModoDesafio(): void {
  if (campaignActive) {
    challengeCard.hidden = false;
    challengeFeedback.hidden = true;
    challengeLabel.textContent = `CAMPANHA • FASE ${campaignLevel}/${TOTAL_FASES_CAMPANHA}`;
    challengeDescription.textContent = "Seu progresso fica salvo neste dispositivo.";
    challengeButton.hidden = true;
    return;
  }
  challengeCard.hidden = false;
  challengeFeedback.hidden = false;
  challengeButton.hidden = false;
  if (challengeSeed === null) {
    challengeLabel.textContent = "PARTIDA LIVRE";
    challengeDescription.textContent = "Crie um link para todo mundo jogar a mesma fase.";
    challengeButton.textContent = "Criar desafio";
  } else {
    const desafio = criarDesafioCampanha(challengeSeed);
    challengeLabel.textContent = `DESAFIO ${codigoDesafio(challengeSeed)} • FASE ${desafio.fase}/${TOTAL_FASES_CAMPANHA}`;
    challengeDescription.textContent = "Mesmo tabuleiro e mesma semente para comparar pontuações.";
    challengeButton.textContent = "Compartilhar desafio";
  }
}

function gerarSementeDesafio(): number {
  if (window.crypto?.getRandomValues) {
    const values = new Uint32Array(1);
    window.crypto.getRandomValues(values);
    return values[0] || 1;
  }
  return Math.max(1, Math.floor(Math.random() * 0xffffffff));
}

function urlDoDesafio(seed: number): string {
  const url = new URL(window.location.href);
  url.searchParams.set("desafio", String(seed));
  return url.toString();
}

function atualizarRotaCampanha(ativa: boolean): void {
  const url = new URL(window.location.href);
  if (ativa) url.searchParams.set("campanha", "1");
  else url.searchParams.delete("campanha");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

async function compartilharOuCopiar(titulo: string, texto: string, url: string): Promise<void> {
  try {
    if (PLATAFORMA_NATIVA) {
      const { Share } = await import("@capacitor/share");
      await Share.share({ title: titulo, text: texto, url, dialogTitle: titulo });
      challengeFeedback.textContent = "Pronto para compartilhar.";
      return;
    }
    if (navigator.share) {
      await navigator.share({ title: titulo, text: texto, url });
      challengeFeedback.textContent = "Pronto para compartilhar.";
    } else {
      const conteudo = `${texto}\n${url}`;
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(conteudo);
      } else {
        const campo = document.createElement("textarea");
        campo.value = conteudo;
        campo.setAttribute("readonly", "");
        campo.style.position = "fixed";
        campo.style.opacity = "0";
        document.body.append(campo);
        campo.select();
        const copiado = document.execCommand("copy");
        campo.remove();
        if (!copiado) throw new Error("A cópia não foi autorizada pelo navegador.");
      }
      challengeFeedback.textContent = "Link copiado. Cole na conversa para desafiar alguém.";
    }
  } catch (error) {
    const cancelado = (error instanceof DOMException && error.name === "AbortError") || /cancel/i.test(String(error));
    challengeFeedback.textContent = cancelado
      ? "Compartilhamento cancelado."
      : "Não consegui compartilhar automaticamente. Tente novamente.";
  }
}

async function compartilharDesafio(): Promise<void> {
  if (challengeSeed === null) {
    challengeSeed = gerarSementeDesafio();
    const url = new URL(urlDoDesafio(challengeSeed));
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    iniciarPartida();
  }
  const url = urlDoDesafio(challengeSeed);
  await compartilharOuCopiar("Desafio de Bolhas em Órbita", "Jogue comigo nesta mesma fase:", url);
}

async function compartilharResultado(): Promise<void> {
  if (challengeSeed === null) return;
  const pontos = score.toLocaleString("pt-BR");
  const texto = `Fiz ${pontos} pontos no desafio ${codigoDesafio(challengeSeed)} de Bolhas em Órbita. Consegue superar?`;
  await compartilharOuCopiar("Meu placar no desafio de bolhas", texto, urlDoDesafio(challengeSeed));
}

function atualizarBotaoMudo(): void {
  muteButton.textContent = audio.estaMudo ? "Mudo" : "Som";
  muteButton.setAttribute("aria-pressed", String(audio.estaMudo));
  muteButton.setAttribute("aria-label", audio.estaMudo ? "Ativar som" : "Desativar som");
}

function atualizarBotaoPausa(): void {
  pauseButton.textContent = pausado ? "Continuar" : "Pausar";
  pauseButton.setAttribute("aria-pressed", String(pausado));
  pauseButton.setAttribute("aria-label", pausado ? "Continuar jogo" : "Pausar jogo");
  pauseButton.disabled = Boolean(gameOver);
  pauseOverlay.hidden = !pausado;
}

function alternarMudo(): void {
  audio.definirMudo(!audio.estaMudo);
  salvarMudo(audio.estaMudo);
  if (!audio.estaMudo) audio.retomar();
  atualizarBotaoMudo();
}

function alternarPausa(): void {
  if (gameOver) return;
  pausado = !pausado;
  if (!pausado) {
    lastFrame = performance.now();
    audio.retomar();
  }
  atualizarPainel();
}

function ocultarAjudaInicial(): void {
  if (introHelpTimer !== null) window.clearTimeout(introHelpTimer);
  introHelpTimer = null;
  introHelp.hidden = true;
}

function agendarOcultarAjudaInicial(): void {
  if (introHelp.hidden) return;
  if (introHelpTimer !== null) window.clearTimeout(introHelpTimer);
  // Esconder após o evento atual evita mexer na posição do tabuleiro antes de calcular um toque.
  introHelpTimer = window.setTimeout(ocultarAjudaInicial, 0);
}

function encerrarJogoAnterior(): void {
  if (loopStopped) return;
  loopStopped = true;
  ocultarAjudaInicial();
  if (animationFrameId !== 0) window.cancelAnimationFrame(animationFrameId);
  animationFrameId = 0;
  gameListeners.abort();
  activeShot = null;
  particles = [];
}

function iniciarCampanha(): void {
  if (challengeSeed !== null) return;
  campaignActive = true;
  campaignLevel = progressoPendente?.fase ?? 1;
  atualizarRotaCampanha(true);
  iniciarPartida();
}

function sairDaCampanha(): void {
  campaignActive = false;
  campaignLevel = 1;
  atualizarRotaCampanha(false);
  progressoPendente = challengeSeed === null ? lerProgressoCampanha() : null;
  iniciarPartida();
}

function avancarFaseCampanha(): void {
  if (!campaignActive || gameOver !== "won" || campaignLevel >= TOTAL_FASES_CAMPANHA) return;
  audio.tocar("botao");
  campaignLevel += 1;
  iniciarPartida();
}

function reiniciarPartida(): void {
  if (campaignActive && gameOver === "won" && campaignLevel === TOTAL_FASES_CAMPANHA) {
    campaignLevel = 1;
    progressoPendente = null;
    limparProgressoCampanha();
  }
  audio.tocar("botao");
  iniciarPartida();
}

function iniciarPartida(): void {
  const restaurar = campaignActive && progressoPendente?.fase === campaignLevel ? progressoPendente : null;
  if (campaignActive) progressoPendente = null;
  gameRandom = campaignActive
    ? criarGeradorDesafio(campaignLevel * 9973)
    : challengeSeed === null ? Math.random : criarGeradorDesafio(challengeSeed);
  randomDraws = 0;
  if (restaurar) {
    for (let i = 0; i < restaurar.sorteios; i += 1) gameRandom();
    randomDraws = restaurar.sorteios;
  }
  const desafio = !campaignActive && challengeSeed !== null ? criarDesafioCampanha(challengeSeed) : null;
  const matrix = restaurar?.tabuleiro ?? (campaignActive
    ? criarTabuleiroCampanha(campaignLevel)
    : desafio
      ? desafio.tabuleiro
      : Array.from({ length: LINHAS }, () => Array<CorBolha | null>(COLUNAS).fill(null)));
  if (!campaignActive && !desafio) padraoInicial.forEach((row, r) => row.forEach((color, c) => { matrix[r]![c] = color; }));
  grid = new HexGrid<CorBolha>(matrix);
  atualizarCelulasOcupadas();
  score = restaurar?.pontuacao ?? 0;
  shotsLeft = restaurar?.tiros ?? (campaignActive ? obterConfiguracaoFaseCampanha(campaignLevel).tiros : desafio ? desafio.tiros : TIROS_INICIAIS);
  pointerInside = false;
  activeShot = null;
  gameOver = restaurar?.resultado ?? null;
  particles = [];
  pausado = false;
  current = restaurar?.atual ?? escolherCor();
  next = restaurar?.proxima ?? escolherCor();
  notice = restaurar
    ? gameOver === "won" ? "Vitória salva. Avance para continuar." : gameOver === "lost" ? "Partida salva. Reinicie para tentar novamente." : "Partida restaurada. Continue de onde parou."
    : "";
  noticeUntil = gameOver ? Number.POSITIVE_INFINITY : performance.now() + 3600;
  atualizarModoDesafio();
  atualizarBotaoMudo();
  atualizarPainel();
  desenhar();
  salvarProgressoCampanha();
}

function atualizarLayout(): void {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const radius = Math.min(22, (width - 28) / (COLUNAS * 2 + 1));
  const boardWidth = radius * (COLUNAS * 2 + 1);
  const left = (width - boardWidth) / 2;
  const top = Math.max(30, radius * 1.9);
  const shooter = { x: width / 2, y: height - radius * 3.55 };
  layout = {
    width,
    height,
    radius,
    pitchY: Math.sqrt(3) * radius,
    left,
    top,
    shooter,
    minX: left + radius,
    maxX: left + radius * COLUNAS * 2,
    dangerY: shooter.y - radius * 2.25,
  };
  desenhar();
}

function anguloPara(alvo: { x: number; y: number }): number {
  const raw = Math.atan2(alvo.x - layout.shooter.x, layout.shooter.y - alvo.y);
  return Math.max(MIN_ANGULO, Math.min(MAX_ANGULO, raw));
}

function colisaoComBolha(x: number, y: number): boolean {
  const limite = layout.radius * 1.96;
  for (const coord of occupiedCoords) {
    const center = centroDaCelula(coord);
    if (Math.abs(y - center.y) > limite || Math.abs(x - center.x) > limite) continue;
    if (Math.hypot(x - center.x, y - center.y) <= limite) return true;
  }
  return false;
}

function terminouTrajeto(x: number, y: number): boolean {
  return y <= layout.top + layout.radius || colisaoComBolha(x, y);
}

function preverMira(angle: number): Array<{ x: number; y: number }> {
  let shot = atirar(angle, layout.shooter, VELOCIDADE, current);
  const points = [{ x: shot.x, y: shot.y }];
  let previousDirection = Math.sign(shot.vx);
  const step = 1 / 90;
  for (let i = 0; i < 360; i += 1) {
    const moved = moverTiro(shot, step, { minX: layout.minX, maxX: layout.maxX });
    const direction = Math.sign(moved.vx);
    if (previousDirection !== 0 && direction !== 0 && direction !== previousDirection) {
      points.push({ x: moved.x, y: moved.y });
    }
    shot = moved;
    if (terminouTrajeto(shot.x, shot.y)) {
      points.push({ x: shot.x, y: shot.y });
      return points;
    }
    previousDirection = direction;
  }
  points.push({ x: shot.x, y: shot.y });
  return points;
}

function disparar(alvo: { x: number; y: number }): void {
  if (pausado || activeShot || gameOver || shotsLeft <= 0) return;
  const angle = anguloPara(alvo);
  activeShot = atirar(angle, layout.shooter, VELOCIDADE, current);
  shotsLeft -= 1;
  notice = "";
  audio.tocar("tiro");
  atualizarPainel();
}

function encaixarTiro(): void {
  if (!activeShot) return;
  const result = encaixar(grid, { x: activeShot.x, y: activeShot.y }, activeShot.value, centroDaCelula, layout.radius * 1.9);
  if (!result) {
    activeShot = null;
    notice = "Não encontrei espaço para encaixar. Toque em jogar de novo.";
    noticeUntil = performance.now() + 4000;
    gameOver = "lost";
    audio.tocar("derrota");
    atualizarPainel();
    salvarProgressoCampanha();
    return;
  }

  const resolution = resolverEstouro(result.grid, result.coord, 3);
  grid = resolution.grid;
  atualizarCelulasOcupadas();
  const removed = resolution.estouradas.length;
  const fallen = resolution.caidas.length;
  score += removed * 10 + fallen * 15 + (removed >= 4 ? (removed - 3) * 5 : 0);
  if (removed || fallen) {
    soltarParticulas(resolution.estouradas, false);
    soltarParticulas(resolution.caidas, true);
    audio.tocar("estouro");
    if (fallen) audio.tocar("queda");
    notice = fallen ? `Boa! ${removed} estouradas + ${fallen} que caíram` : `${removed} bolhas estouradas!`;
    noticeUntil = performance.now() + 2200;
  } else {
    notice = "Tente conectar três bolhas da mesma cor.";
    noticeUntil = performance.now() + 1700;
  }

  activeShot = null;
  if (novasCoresDisponiveis().length === 0) {
    gameOver = "won";
    notice = "Tabuleiro limpo! Você mandou muito bem.";
    noticeUntil = Number.POSITIVE_INFINITY;
    audio.tocar("vitoria");
  } else {
    current = next;
    if (!novasCoresDisponiveis().includes(current)) current = escolherCor();
    next = escolherCor();
    if (checarDerrota()) {
      gameOver = "lost";
      notice = "As bolhas chegaram à linha de perigo.";
      noticeUntil = Number.POSITIVE_INFINITY;
      audio.tocar("derrota");
    } else if (shotsLeft <= 0) {
      gameOver = "lost";
      notice = "Seus disparos acabaram. Tente outra estratégia.";
      noticeUntil = Number.POSITIVE_INFINITY;
      audio.tocar("derrota");
    }
  }
  atualizarPainel();
  salvarProgressoCampanha();
}

function checarDerrota(): boolean {
  const matrix = grid.toMatrix();
  for (let row = 0; row < matrix.length; row += 1) {
    for (let col = 0; col < matrix[row].length; col += 1) {
      if (matrix[row][col] !== null && centroDaCelula({ row, col }).y + layout.radius >= layout.dangerY) return true;
    }
  }
  return false;
}

function soltarParticulas(cells: Array<{ coord: HexCoord; value: CorBolha }>, falling: boolean): void {
  for (const cell of cells) {
    const center = centroDaCelula(cell.coord);
    const color = CORES[cell.value].fill;
    const count = REDUZIR_MOVIMENTO ? (falling ? 1 : 2) : falling ? 4 : 7;
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = falling ? 35 + Math.random() * 80 : 45 + Math.random() * 130;
      particles.push({
        x: center.x,
        y: center.y,
        vx: Math.cos(angle) * speed,
        vy: falling ? 90 + Math.random() * 120 : Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.5,
        color,
        size: falling ? 2 + Math.random() * 3 : 2 + Math.random() * 4,
      });
    }
  }
}

function trocarBolhas(): void {
  if (pausado || gameOver || activeShot) return;
  [current, next] = [next, current];
  audio.tocar("troca");
  atualizarPainel();
  salvarProgressoCampanha();
}

function atualizarPainel(): void {
  scoreValue.textContent = score.toLocaleString("pt-BR");
  shotsValue.textContent = String(shotsLeft);
  currentName.textContent = CORES[current].label;
  nextName.textContent = CORES[next].label;
  currentSwatch.style.setProperty("--bubble-color", CORES[current].fill);
  nextSwatch.style.setProperty("--bubble-color", CORES[next].fill);
  currentSwatch.setAttribute("aria-label", `Bolha atual: ${CORES[current].label}`);
  nextSwatch.setAttribute("aria-label", `Próxima bolha: ${CORES[next].label}`);
  swapButton.disabled = Boolean(pausado || activeShot || gameOver);
  statusText.textContent = pausado
    ? "Jogo pausado"
    : gameOver === "won"
      ? campaignActive ? `Fase ${campaignLevel}/${TOTAL_FASES_CAMPANHA} concluída` : "Fase concluída"
      : gameOver === "lost"
        ? "Fim de jogo"
        : activeShot
          ? "Bolha em voo…"
          : notice && performance.now() < noticeUntil
            ? notice
            : "Partida em andamento";
  statusText.classList.toggle("is-result", Boolean(gameOver));
  scoreShareButton.hidden = campaignActive || challengeSeed === null || gameOver === null;
  campaignButton.hidden = challengeSeed !== null && !campaignActive;
  campaignButton.textContent = campaignActive
    ? "Sair da campanha"
    : progressoPendente ? `Continuar campanha • fase ${progressoPendente.fase}/${TOTAL_FASES_CAMPANHA}` : `Jogar campanha • ${TOTAL_FASES_CAMPANHA} fases`;
  nextCampaignButton.hidden = !campaignActive || gameOver !== "won" || campaignLevel >= TOTAL_FASES_CAMPANHA;
  restartButton.textContent = campaignActive
    ? gameOver === "won" && campaignLevel === TOTAL_FASES_CAMPANHA ? "Recomeçar campanha" : "Reiniciar fase"
    : "Jogar de novo";
  atualizarBotaoPausa();
}

function desenharBolha(x: number, y: number, radius: number, color: CorBolha, mark = true, brilho = true): void {
  const palette = CORES[color];
  const gradient = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.42, radius * 0.05, x, y, radius * 1.1);
  gradient.addColorStop(0, palette.light);
  gradient.addColorStop(0.38, palette.fill);
  gradient.addColorStop(1, palette.dark);
  ctx.save();
  if (brilho) {
    ctx.shadowColor = `${palette.fill}66`;
    ctx.shadowBlur = radius * 0.42;
  }
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.91, 0, Math.PI * 2);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255,255,255,.42)";
  ctx.lineWidth = Math.max(1, radius * 0.075);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x - radius * 0.28, y - radius * 0.42, radius * 0.25, radius * 0.11, -0.45, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,.68)";
  ctx.fill();
  if (mark && radius >= 13) {
    ctx.fillStyle = "rgba(18,31,57,.38)";
    ctx.font = `700 ${Math.max(9, radius * 0.48)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(palette.mark, x, y + radius * 0.14);
  }
  ctx.restore();
}

function desenharFundo(): void {
  const { width, height } = layout;
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#121d3d");
  bg.addColorStop(0.52, "#18264b");
  bg.addColorStop(1, "#211e49");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(width * 0.5, height * 0.25, 8, width * 0.5, height * 0.35, height * 0.65);
  glow.addColorStop(0, "rgba(95,132,232,.13)");
  glow.addColorStop(1, "rgba(95,132,232,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.globalAlpha = 0.13;
  ctx.fillStyle = "#a9c3ff";
  for (let i = 0; i < 32; i += 1) {
    const x = ((i * 97 + 23) % 389) / 389 * width;
    const y = ((i * 131 + 41) % 607) / 607 * height;
    ctx.beginPath();
    ctx.arc(x, y, i % 4 === 0 ? 1.5 : 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function desenharMira(): void {
  if (activeShot || gameOver) return;
  const angle = anguloPara(pointerInside ? aimPoint : { x: layout.shooter.x, y: layout.shooter.y - 180 });
  const path = preverMira(angle);
  if (path.length < 2) return;
  ctx.save();
  ctx.strokeStyle = "rgba(224,236,255,.72)";
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 8]);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(path[0].x, path[0].y);
  for (let i = 1; i < path.length; i += 1) ctx.lineTo(path[i].x, path[i].y);
  ctx.stroke();
  ctx.setLineDash([]);
  const end = path[path.length - 1];
  ctx.beginPath();
  ctx.arc(end.x, end.y, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#eef5ff";
  ctx.fill();
  ctx.restore();
}

function desenharLancador(): void {
  const { x, y } = layout.shooter;
  const angle = activeShot ? 0 : anguloPara(pointerInside ? aimPoint : { x, y: y - 180 });
  const barrelLength = layout.radius * 2.5;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = "#b8c9ff";
  ctx.strokeStyle = "rgba(255,255,255,.7)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-layout.radius * 0.46, -barrelLength, layout.radius * 0.92, barrelLength + layout.radius * 0.25, layout.radius * 0.42);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  const base = ctx.createRadialGradient(x - 4, y - 5, 2, x, y, layout.radius * 1.28);
  base.addColorStop(0, "#8faaff");
  base.addColorStop(1, "#465caa");
  ctx.beginPath();
  ctx.arc(x, y, layout.radius * 1.18, 0, Math.PI * 2);
  ctx.fillStyle = base;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.7)";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function desenhar(): void {
  if (!layout) return;
  desenharFundo();
  const boardRight = layout.maxX + layout.radius;
  ctx.save();
  ctx.strokeStyle = "rgba(151,181,255,.22)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(layout.left, layout.top - layout.radius * 0.75);
  ctx.lineTo(boardRight, layout.top - layout.radius * 0.75);
  ctx.stroke();
  ctx.fillStyle = "rgba(195,211,255,.68)";
  ctx.font = "700 9px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("TETO", layout.left + 2, layout.top - layout.radius * 0.95);

  ctx.strokeStyle = "rgba(255,113,135,.75)";
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.moveTo(layout.left, layout.dangerY);
  ctx.lineTo(boardRight, layout.dangerY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(255,160,174,.78)";
  ctx.textAlign = "right";
  ctx.fillText("PERIGO", boardRight - 1, layout.dangerY - 5);
  ctx.restore();

  const matrix = grid.toMatrix();
  for (let row = 0; row < matrix.length; row += 1) {
    for (let col = 0; col < matrix[row].length; col += 1) {
      const value = matrix[row][col];
      if (value === null) continue;
      const center = centroDaCelula({ row, col });
      if (center.y - layout.radius > layout.height) continue;
      desenharBolha(center.x, center.y, layout.radius, value, true, false);
    }
  }

  desenharMira();
  desenharLancador();
  if (!activeShot && !gameOver) desenharBolha(layout.shooter.x, layout.shooter.y, layout.radius, current);
  if (activeShot) desenharBolha(activeShot.x, activeShot.y, layout.radius, activeShot.value);

  const now = performance.now();
  particles = particles.filter((p) => p.life > 0);
  for (const particle of particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, particle.life * 1.8));
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (notice && now < noticeUntil && !gameOver) {
    ctx.save();
    ctx.font = "700 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    const textWidth = Math.min(layout.width - 32, ctx.measureText(notice).width + 28);
    const boxY = Math.max(12, layout.top - layout.radius * 1.6);
    ctx.fillStyle = "rgba(10,16,37,.72)";
    ctx.beginPath();
    ctx.roundRect(layout.width / 2 - textWidth / 2, boxY, textWidth, 29, 14);
    ctx.fill();
    ctx.fillStyle = "#f3f6ff";
    ctx.textBaseline = "middle";
    ctx.fillText(notice, layout.width / 2, boxY + 15, textWidth - 14);
    ctx.restore();
  }

  if (gameOver) desenharResultado();
}

function desenharResultado(): void {
  ctx.save();
  ctx.fillStyle = "rgba(8,13,31,.64)";
  ctx.fillRect(0, 0, layout.width, layout.height);
  const boxW = Math.min(layout.width - 44, 330);
  const boxH = 156;
  const x = (layout.width - boxW) / 2;
  const y = layout.height * 0.38;
  ctx.fillStyle = "#202d59";
  ctx.strokeStyle = "rgba(204,219,255,.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, 22);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = gameOver === "won" ? "#8ff0c9" : "#ff9ba9";
  ctx.font = "800 25px system-ui, sans-serif";
  const resultado = campaignActive
    ? campaignLevel === TOTAL_FASES_CAMPANHA ? "Campanha concluída!" : `Fase ${campaignLevel} concluída!`
    : "Mandou bem!";
  ctx.fillText(gameOver === "won" ? resultado : "Fim de jogo", layout.width / 2, y + 44);
  ctx.fillStyle = "#edf2ff";
  ctx.font = "500 14px system-ui, sans-serif";
  const detalheResultado = campaignActive && campaignLevel === TOTAL_FASES_CAMPANHA
    ? `Campanha concluída • ${score.toLocaleString("pt-BR")} pontos`
    : campaignActive
      ? `Fase ${campaignLevel} de ${TOTAL_FASES_CAMPANHA} • ${score.toLocaleString("pt-BR")} pontos`
      : `Pontuação: ${score.toLocaleString("pt-BR")}`;
  ctx.fillText(gameOver === "won" ? detalheResultado : notice, layout.width / 2, y + 76, boxW - 30);
  ctx.fillStyle = "#c2d0ff";
  ctx.font = "600 12px system-ui, sans-serif";
  const instrucaoResultado = gameOver === "lost"
    ? campaignActive ? "Use Reiniciar fase para tentar novamente" : "Use “Jogar de novo” para outra partida"
    : campaignActive && campaignLevel < TOTAL_FASES_CAMPANHA
    ? "Toque em Próxima fase para continuar"
    : campaignActive
      ? "Use Recomeçar campanha para jogar novamente"
      : "Use “Jogar de novo” para outra partida";
  ctx.fillText(instrucaoResultado, layout.width / 2, y + 117, boxW - 30);
  ctx.restore();
}

function frame(now: number): void {
  if (loopStopped) return;
  const delta = Math.min(0.04, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  if (pausado) {
    desenhar();
    animationFrameId = window.requestAnimationFrame(frame);
    return;
  }
  if (activeShot) {
    const steps = Math.max(1, Math.ceil(delta / (1 / 120)));
    const step = delta / steps;
    for (let i = 0; i < steps && activeShot; i += 1) {
      activeShot = moverTiro(activeShot, step, { minX: layout.minX, maxX: layout.maxX });
      if (terminouTrajeto(activeShot.x, activeShot.y)) encaixarTiro();
    }
  }
  for (const particle of particles) {
    particle.x += particle.vx * delta;
    particle.y += particle.vy * delta;
    particle.vy += 180 * delta;
    particle.life -= delta;
  }
  if (notice && performance.now() >= noticeUntil && !gameOver && !activeShot) {
    notice = "";
    atualizarPainel();
  }
  desenhar();
  animationFrameId = window.requestAnimationFrame(frame);
}

const listenerOptions: AddEventListenerOptions = { signal: gameListeners.signal };
introHelpTimer = window.setTimeout(ocultarAjudaInicial, 6500);
window.addEventListener("pointerdown", agendarOcultarAjudaInicial, listenerOptions);
window.addEventListener("keydown", agendarOcultarAjudaInicial, listenerOptions);
canvas.addEventListener("pointermove", (event) => {
  const rect = canvas.getBoundingClientRect();
  aimPoint = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  pointerInside = true;
}, listenerOptions);
canvas.addEventListener("pointerleave", () => { pointerInside = false; }, listenerOptions);
canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 && event.pointerType !== "touch") return;
  audio.retomar();
  const rect = canvas.getBoundingClientRect();
  aimPoint = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  pointerInside = true;
  disparar(aimPoint);
}, listenerOptions);
swapButton.addEventListener("click", trocarBolhas, listenerOptions);
restartButton.addEventListener("click", reiniciarPartida, listenerOptions);
muteButton.addEventListener("click", alternarMudo, listenerOptions);
pauseButton.addEventListener("click", alternarPausa, listenerOptions);
resumeButton.addEventListener("click", alternarPausa, listenerOptions);
challengeButton.addEventListener("click", () => { void compartilharDesafio(); }, listenerOptions);
scoreShareButton.addEventListener("click", () => { void compartilharResultado(); }, listenerOptions);
campaignButton.addEventListener("click", () => {
  if (campaignActive) sairDaCampanha();
  else iniciarCampanha();
}, listenerOptions);
nextCampaignButton.addEventListener("click", avancarFaseCampanha, listenerOptions);
window.addEventListener("resize", atualizarLayout, listenerOptions);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && !gameOver && !pausado) alternarPausa();
}, listenerOptions);
window.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const target = event.target as HTMLElement | null;
  if (target?.matches("button, a, input, select, textarea, [contenteditable=true]")) return;
  if (event.code === "KeyM") {
    event.preventDefault();
    alternarMudo();
    return;
  }
  if (event.code === "KeyP" || event.code === "Escape") {
    event.preventDefault();
    alternarPausa();
    return;
  }
  if (event.repeat && !["ArrowLeft", "ArrowRight"].includes(event.code)) return;
  if (!layout || !["ArrowLeft", "ArrowRight", "Space", "Enter", "KeyX"].includes(event.code)) return;
  event.preventDefault();
  if (pausado) return;
  if (event.code === "ArrowLeft" || event.code === "ArrowRight") {
    const angle = anguloPara(pointerInside ? aimPoint : { x: layout.shooter.x, y: layout.shooter.y - 180 });
    const newAngle = Math.max(MIN_ANGULO, Math.min(MAX_ANGULO, angle + (event.code === "ArrowLeft" ? -0.06 : 0.06)));
    aimPoint = { x: layout.shooter.x + Math.sin(newAngle) * 240, y: layout.shooter.y - Math.cos(newAngle) * 240 };
    pointerInside = true;
  } else if (event.code === "KeyX") {
    trocarBolhas();
  } else if (event.code === "Enter" && campaignActive && gameOver === "won") {
    if (campaignLevel === TOTAL_FASES_CAMPANHA) reiniciarPartida();
    else avancarFaseCampanha();
  } else {
    disparar(pointerInside ? aimPoint : { x: layout.shooter.x, y: layout.shooter.y - 180 });
  }
}, listenerOptions);
window.addEventListener("pagehide", encerrarJogoAnterior, listenerOptions);
window.addEventListener("pageshow", (event) => {
  if (event.persisted && loopStopped) window.location.reload();
});

iniciarPartida();
animationFrameId = window.requestAnimationFrame(() => {
  if (loopStopped) return;
  atualizarLayout();
  lastFrame = performance.now();
  animationFrameId = window.requestAnimationFrame(frame);
});
