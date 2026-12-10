# Bolhas em Órbita

Jogo de bubble shooter em Canvas, sem engine ou framework pesado. O motor, a interface, a campanha e o modo desafio ficam separados em módulos TypeScript compilados para um único `index.html`.

## Jogar

- **Partida livre:** tabuleiro aleatório com 63 bolhas e 32 tiros.
- **Campanha:** 20 fases com dificuldade crescente; o progresso é salvo no aparelho e a fase 20 encerra a campanha.
- **Desafio:** o link `?desafio=<semente>` recria o mesmo tabuleiro, a mesma munição e a mesma sequência de sorteios para todas as pessoas.
- **Controles:** toque/clique para lançar; `←`/`→` para mirar, `Espaço` para lançar, `X` para trocar, `P` para pausar e `M` para ligar/desligar o som.
- **Pausa e áudio:** os botões no topo controlam som e pausa; a partida também pausa ao trocar de aba.
- **Privacidade:** a política fica em `privacy.html`; a versão web usa apenas o Analytics da Vercel e a versão Android não inclui Analytics.

## Desenvolvimento

Requisitos: Node.js, npm e, para Android, Java 21 + Android SDK.

```bash
npm install
npm test
npm run check
npm run build
```

- `npm test` executa a suíte de regressão da campanha, desafio, áudio, pausa, compartilhamento e ciclo de vida da página.
- `npm run check` roda o typecheck com TypeScript.
- `npm run build` gera o `index.html` web com PWA, service worker e Analytics.
- O modelo visual fica em `scripts/index.template.html`; o empacotamento em `scripts/build.mjs`.

### Estrutura

- `game/browser.ts`: entrada do jogo, desenho, HUD, campanha, áudio, pausa e compartilhamento.
- `game/campanha.ts`: configuração das 20 fases e derivação determinística do desafio.
- `game/audio.ts`: efeitos sintetizados com WebAudio e preferência de mudo.
- `game/logica.ts`, `game/tiro.ts`, `game/estouro.ts`: tabuleiro hexagonal, movimento/encaixe e resolução de grupos.
- `scripts/campanha.test.mjs`: testes com DOM e Canvas simulados.
- `www/`: saída web usada pelo Capacitor (gerada por `npm run build:android`).

## Android

```bash
npm run build:android
npm run sync:android
```

`sync:android` gera `www/`, copia os assets e sincroniza o projeto em `android/` com o Capacitor. O build final é feito no GitHub Actions (`.github/workflows/build-android.yml`), que executa testes, typecheck, gera APK debug e AAB release assinado.

- Package ID: `br.com.ivanmoreira.bolhas`
- Versão: `versionCode 1`, `versionName "1.0.0"`
- Debug: sufixo `.preview`
- Orientação: retrato
- Permissão de internet removida; o conteúdo roda localmente no WebView
- Assinatura por variáveis `BOLHAS_UPLOAD_*`

### Secrets do workflow

Configure no repositório:

- `KEYSTORE_BASE64`: keystore `.jks` completo em base64
- `KEYSTORE_PASSWORD`
- `KEY_ALIAS`
- `KEY_PASSWORD`

O workflow decodifica o keystore em `android/upload-keystore.jks`, assina o AAB e envia APK/AAB como artefatos. Sem os secrets, o AAB falha na etapa de assinatura.

## Assets

Os arquivos editáveis ficam em `assets/`:

- `icon.svg` e `splash.svg`: arte principal
- `icon-foreground.svg`: camada do ícone adaptativo Android
- `store/icon.svg` e `store/icon-512.png`: ícone 512x512 sem transparência para a ficha da loja
- `store/feature-graphic.svg`: gráfico 1024x500 para a ficha da loja

Os PNGs de `icon-192.png`, `icon-512.png`, `assets/` e `android/app/src/main/res/` são gerados a partir dos SVGs. Para regenerar manualmente:

```bash
rsvg-convert -w 192 -h 192 assets/icon.svg -o icon-192.png
rsvg-convert -w 512 -h 512 assets/icon.svg -o icon-512.png
rsvg-convert -w 512 -h 512 assets/store/icon.svg -o icon-maskable-512.png
rsvg-convert -w 512 -h 512 assets/store/icon.svg -o assets/store/icon-512.png
rsvg-convert -w 1024 -h 500 assets/store/feature-graphic.svg -o assets/store/feature-graphic-1024x500.png
```

Para publicar na Google Play ainda é necessário capturar screenshots reais em telefone/emulador e preencher a ficha da loja e o formulário de Data Safety.
