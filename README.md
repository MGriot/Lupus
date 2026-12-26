<p align="center"><img src="web/icon.svg" width="112" alt=""></p>

# Lupus

**The werewolf party game for Windows and Android: one device has the app, everybody else joins from the browser with a QR code.**
**Il gioco dei lupi mannari per Windows e Android: un solo dispositivo ha l'app, gli altri entrano dal browser con un QR.**

[English](#english) · [Italiano](#italiano)

| | | | |
|---|---|---|---|
| ![Home](docs/img/home-en.jpg) | ![Night](docs/img/night-en.jpg) | ![Giorno](docs/img/day-it.jpg) | ![Voto](docs/img/vote-it.jpg) |

---

## English

- **3 to 24 players**, with up to 7 bots if you are few.
- **Three sets of rules:** *Classic* (4-24, with 14 roles), *With surprises* (8-24, with 16 sudden events) and *One night* (3-10, with 25 roles and cards that change hands).
- **Ready-made matches** for every number of players, one that draws balanced random roles, or a custom one with any role you like.
- **No Internet:** same Wi-Fi, hotspot or Bluetooth tethering.
- **Five languages** (English, Italian, Spanish, French, German), and everybody picks their own in the same match.
- **Narrating voice, 54 themes and more than 70 sounds:** medieval tavern, market and village by day, a mood for every call of the night, and music for the roles in play.

The complete guide, in English and Italian, is [docs/index.html](docs/index.html): download the repository and open it in a browser.

### Install
Download the apps from [Releases](https://github.com/MGriot/Lupus/releases/latest), or build them yourself (see [Development](#development)): they end up in `dist/`.

- **Windows:** open `Lupus.exe` and keep the black window open. Choose **Allow** when Windows asks about network access. The file is unsigned: *More info*, then *Run anyway*.
- **Android 8 or newer:** copy `Lupus.apk` to the phone, open it and allow the installation. Updates install over the old version.

### Play
1. Tap **Open a den** and choose who tells the story: the app, or you.
2. The others scan the QR code. **No shared network?** The app helps you turn on the hotspot.
3. Choose the rules, a ready-made match, how the night goes and how to vote: open, anonymous or secret.
4. Tap **Start**. At night, with **eyes closed**, the voice calls one role at a time and only those who are called open their eyes; with **eyes open** everybody answers at once on their own screen. You choose before the match.

With a **single device** you pass it around, or one of you is the narrator with a step-by-step script.

The host's device must stay on with the app open. If it closes, **Resume the game** brings the match back and the others rejoin by themselves.

### If something goes wrong
| Problem | Try this |
|---|---|
| A phone does not open the page | Same network? "Guest" networks often isolate devices: use the hotspot. Check the Windows firewall. Try another address from the menu under the QR code. |
| No voice | Gear button, then *Try the voice*: it says why. |
| No music | Tap the screen once. On guests' phones music starts off. |

### Development
Needs Node.js 22. The Android build also needs JDK 17 and the Android SDK (`ANDROID_HOME`).

```sh
npm install
npm start              # run from source
npm test               # every test
npm run build:win      # dist/Lupus.exe, on Windows
npm run build:android  # dist/Lupus.apk
npm run build:docs     # docs/index.html
```

| Folder | Content |
|---|---|
| `web/js/` | the game: engines (`engine.js`, `night.js`), roles and matches (`rules.js`, `night-rules.js`, `presets.js`), den (`room.js`), interface (`app.js`), music and sounds (`score.js`, `audio.js`), texts (`lang/`) |
| `server/` | page server and message relay for Windows and development, no dependencies |
| `android/` | Android app with the same server in Java |
| `docs/` | the guide (`index.html`) and the design choices ([SPEC.md](docs/SPEC.md)) |
| `test/` | tests; `ui-robot.js` plays random one-device games in the browser console |

The rules engine runs only in the host's page. Each guest receives only what that player may see.

The APK is signed with the debug key of the computer that builds it: fine for installing by hand, not for the Play Store. An APK built on another computer does not install over yours: remove the old one first.

---

## Italiano

- **Da 3 a 24 giocatori**, con un massimo di 7 bot se siete pochi.
- **Tre regolamenti:** *Classiche* (4-24, con 14 ruoli), *Con sorprese* (8-24, con 16 eventi improvvisi) e *Una notte* (3-10, con 25 ruoli e carte che si scambiano).
- **Partite pronte** per ogni numero di giocatori, una che pesca ruoli a caso ma equilibrati, oppure una personalizzata con tutti i ruoli che vuoi.
- **Senza Internet:** stesso Wi-Fi, hotspot o tethering Bluetooth.
- **Cinque lingue** (italiano, inglese, spagnolo, francese, tedesco), e nella stessa partita ognuno sceglie la sua.
- **Voce che racconta, 54 temi musicali e più di 70 suoni:** taverna medievale, mercato e paese di giorno, un'atmosfera per ogni turno della notte e musiche per i ruoli in gioco.

La guida completa, in italiano e inglese, è [docs/index.html](docs/index.html): scarica la repository e aprila nel browser.

### Installare
Scarica le app dalle [Release](https://github.com/MGriot/Lupus/releases/latest), oppure creale con i comandi in [Sviluppo](#sviluppo): finiscono in `dist/`.

- **Windows:** apri `Lupus.exe` e lascia aperta la finestra nera. Se Windows chiede l'accesso alla rete, scegli **Consenti**. Il file non è firmato: *Ulteriori informazioni*, poi *Esegui comunque*.
- **Android 8 o più recente:** copia `Lupus.apk` sul telefono, aprilo e consenti l'installazione. Gli aggiornamenti si installano sopra la versione vecchia.

### Giocare
1. Tocca **Apri una tana** e scegli chi racconta: l'app, oppure tu.
2. Gli altri inquadrano il QR. **Non avete una rete in comune?** L'app aiuta ad accendere l'hotspot.
3. Scegli le regole, una partita pronta, come passa la notte e come si vota: palese, anonimo o segreto.
4. Tocca **Comincia**. Di notte, a **occhi chiusi**, la voce chiama un ruolo alla volta e apre gli occhi solo chi viene chiamato; a **occhi aperti** rispondete tutti insieme, ognuno sul suo schermo. Si sceglie prima della partita.

Con **un solo dispositivo** ve lo passate, oppure uno di voi fa il narratore con un copione passo per passo.

Il dispositivo che ospita deve restare acceso con l'app aperta. Se si chiude, **Riprendi la partita** la recupera e gli altri rientrano da soli.

### Se qualcosa non va
| Problema | Prova così |
|---|---|
| Un telefono non apre la pagina | Stessa rete? Le reti "ospiti" spesso isolano i dispositivi: usate l'hotspot. Controlla il firewall di Windows. Prova un altro indirizzo dal menu sotto il QR. |
| Non si sente la voce | Pulsante con l'ingranaggio, poi *Prova la voce*: dice perché. |
| Non si sente la musica | Tocca lo schermo una volta. Sui telefoni degli ospiti la musica parte spenta. |

### Sviluppo
Serve Node.js 22. Per Android servono anche JDK 17 e l'Android SDK (`ANDROID_HOME`).

```sh
npm install
npm start              # avvia dai sorgenti
npm test               # tutte le prove
npm run build:win      # dist/Lupus.exe, su Windows
npm run build:android  # dist/Lupus.apk
npm run build:docs     # docs/index.html
```

| Cartella | Contenuto |
|---|---|
| `web/js/` | il gioco: motori (`engine.js`, `night.js`), ruoli e partite (`rules.js`, `night-rules.js`, `presets.js`), tana (`room.js`), interfaccia (`app.js`), musiche e suoni (`score.js`, `audio.js`), testi (`lang/`) |
| `server/` | server della pagina e dei messaggi per Windows e per lo sviluppo, senza dipendenze |
| `android/` | app Android con lo stesso server in Java |
| `docs/` | la guida (`index.html`) e le scelte di progetto, in inglese ([SPEC.md](docs/SPEC.md)) |
| `test/` | prove automatiche; `ui-robot.js` gioca a caso su un solo dispositivo dalla console del browser |

Il motore delle regole gira solo nella pagina di chi ospita. Ogni ospite riceve solo quello che quel giocatore può vedere.

L'APK è firmato con la chiave di debug del computer che lo crea: va bene per installarlo a mano, non per il Play Store. Un APK creato su un altro computer non si installa sopra il tuo: togli prima quello vecchio.

---

Original name, texts, artwork, music and code; independent from the publishers of commercial werewolf games. QR codes: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT).
Nome, testi, disegni, musiche e codice originali; progetto indipendente dagli editori dei giochi in commercio.
