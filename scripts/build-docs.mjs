// Builds docs/index.html, in Italian and English. Roles, events, matches and times come from the game itself,
// so run it again after changing them: npm run build:docs
import fs from 'node:fs';
import path from 'node:path';
import it from '../web/js/lang/it.js';
import en from '../web/js/lang/en.js';
import { icon, scene } from '../web/js/icons.js';
import { ARTIFACTS, CALLS, NIGHT, NIGHT_IDS } from '../web/js/night-rules.js';
import { RULES, maxPlayersFor, minFor, presetsFor, spanOf } from '../web/js/presets.js';
import { EVENTS, ROLES, ROLE_IDS, TURNS, wolvesFor } from '../web/js/rules.js';
import { EFFECTS, THEMES } from '../web/js/score.js';

const root = path.resolve(import.meta.dirname, '..');
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Both pages have the same shape: every text is a pair, Italian first. */
function build(x, L) {
  const t = (a, b) => (L === 'it' ? a : b);
  const list = (items, tag = 'ul') => `<${tag}>${items.map((i) => `<li>${i}</li>`).join('')}</${tag}>`;
  const table = (head, rows) => `<div class="scroll"><table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
  const shot = (name, alt) => `<figure><img src="img/${name}-${L}.jpg" alt="${esc(alt)}" width="585" height="1200" loading="lazy"><figcaption>${alt}</figcaption></figure>`;
  const roles = (ids, data) => `<div class="roles">${ids.map((r) => `<article class="${data[r].team}">${icon(r)}<div><h4>${esc(x.role[r].name)}</h4><p>${esc(x.role[r].long)}</p><small>${esc(x.teams[data[r].team])}</small></div></article>`).join('')}</div>`;
  const span = (rules, id) => spanOf(rules, id).map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(', ');
  const matches = (rules) => {
    const found = new Map();
    for (let n = minFor(rules); n <= maxPlayersFor(rules); n++) for (const p of presetsFor(rules, n)) if (!found.has(p.id)) found.set(p.id, p);
    return table([t('Partita', 'Match'), t('Giocatori', 'Players'), t('Difficoltà', 'Difficulty')], [...found.values()].map((p) => [esc(x.presets.names[p.id]), span(rules, p.id), esc(x.presets['level' + p.level])]));
  };
  const when = { night: t('Notte', 'Night'), day: t('Giorno', 'Day'), postvote: t('Dopo il voto', 'After the vote'), dusk: t('Tramonto', 'Dusk'), dawn: t('Alba', 'Dawn') };
  const wolves = () => {
    const rows = [];
    for (let n = minFor('classic'); n <= maxPlayersFor('classic'); n++) if (rows.at(-1)?.w === wolvesFor(n)) rows.at(-1).to = n; else rows.push({ from: n, to: n, w: wolvesFor(n) });
    return rows.map((r) => [`${r.from}–${r.to}`, r.w]);
  };
  const code = (s) => `<pre><code>${esc(s)}</code></pre>`;

  const parts = [
    ['start', t('Installare', 'Install'), `
      <p>${t('Serve l\'app su <b>un solo dispositivo</b>: quello che ospita. Gli altri giocano dal browser, senza installare niente e senza Internet.', 'Only <b>one device</b> needs the app: the one that hosts. Everybody else plays in the browser, with nothing to install and no Internet.')}</p>
      <h3>Windows</h3>${list([t('Apri <code>Lupus.exe</code> e lascia aperta la finestra nera.', 'Open <code>Lupus.exe</code> and keep the black window open.'), t('Se Windows chiede l\'accesso alla rete, scegli <b>Consenti</b>: senza, i telefoni non possono entrare.', 'If Windows asks about network access, choose <b>Allow</b>: without it the phones cannot join.'), t('Il file non è firmato per lo Store. Se compare un avviso: <i>Ulteriori informazioni</i>, poi <i>Esegui comunque</i>.', 'The file is not signed for the Store. If a warning appears: <i>More info</i>, then <i>Run anyway</i>.')])}
      <h3>Android</h3>${list([t('Serve Android 8 o più recente.', 'You need Android 8 or newer.'), t('Copia <code>Lupus.apk</code> sul telefono, aprilo e consenti l\'installazione.', 'Copy <code>Lupus.apk</code> to the phone, open it and allow the installation.'), t('Per aggiornare installa la versione nuova sopra la vecchia.', 'To update, install the new version over the old one.')])}`],

    ['play', t('Modi di giocare', 'Ways to play'), `
      ${table([t('Modo', 'Way'), t('Chi racconta', 'Who tells the story'), t('Come funziona', 'How it works')], [
        [t('Tana', 'Den'), t('L\'app', 'The app'), t('Ognuno ha il suo schermo. Chi ospita gioca, e la voce esce dal suo dispositivo.', 'Everybody has their own screen. The host plays too, and the voice comes from their device.')],
        [t('Tana', 'Den'), t('Una persona', 'A person'), t('Chi ospita non gioca: vede tutti i ruoli, legge il racconto e decide quando andare avanti.', 'The host does not play: they see every role, read the story and decide when to move on.')],
        [t('Un solo dispositivo', 'One device'), t('L\'app', 'The app'), t('Il dispositivo passa di mano: ognuno sceglie e vota in segreto.', 'The device is passed around: everyone chooses and votes in secret.')],
        [t('Un solo dispositivo', 'One device'), t('Una persona', 'A person'), t('Un copione passo per passo dice chi svegliare, cosa leggere e cosa segnare.', 'A step-by-step script says whom to wake, what to read and what to write down.')],
        [t('Un solo dispositivo, «Una notte»', 'One device, “One night”'), t('L\'app', 'The app'), t('Sta in mezzo al tavolo e chiama i ruoli a voce. Poi si passa di mano per il voto.', 'It lies in the middle of the table and calls the roles aloud. Then it is passed around for the vote.')],
      ])}
      <h3>${t('Una partita nella tana, dall\'inizio', 'A den match, from the start')}</h3>
      ${list([t('Tocca <b>Apri una tana</b>, scrivi il tuo nome e scegli chi racconta.', 'Tap <b>Open a den</b>, type your name and choose who tells the story.'), t('Gli altri inquadrano il QR, oppure scrivono l\'indirizzo e il codice di quattro lettere.', 'The others scan the QR code, or type the address and the four-letter code.'), t('Se siete pochi, aggiungi fino a 7 bot.', 'If you are few, add up to 7 bots.'), t('Scegli le regole, una partita pronta, come passa la notte e come si vota. Poi <b>Comincia</b>.', 'Choose the rules, a ready-made match, how the night goes and how to vote. Then <b>Start</b>.'), t('A fine partita si torna tutti alla tana, pronti per la prossima.', 'After the match everybody goes back to the den, ready for the next one.')], 'ol')}
      <div class="shots">${shot('card', t('La carta segreta', 'The secret card'))}${shot('night', t('I lupi scelgono la preda', 'The wolves choose the prey'))}${shot('day', t('La discussione', 'The discussion'))}${shot('vote', t('Il voto', 'The vote'))}</div>`],

    ['connect', t('Collegare gli altri', 'Connect the others'), `
      ${table([t('Collegamento', 'Connection'), t('Cosa fare', 'What to do')], [
        [t('Stesso Wi-Fi', 'Same Wi-Fi'), t('Inquadrate il QR della tana. Non serve Internet.', 'Scan the QR code of the den. No Internet needed.')],
        ['Hotspot', t('Nella tana tocca <i>Non avete una rete in comune?</i> Su Android l\'app accende il suo hotspot e mostra due QR: il primo collega, il secondo apre la partita. Su Windows si aprono le impostazioni dell\'hotspot.', 'In the den tap <i>No shared network?</i> On Android the app turns on its own hotspot and shows two codes: the first connects, the second opens the match. On Windows it opens the hotspot settings.')],
        ['Bluetooth', t('Funziona con il tethering Bluetooth, perché un browser non può collegarsi in Bluetooth da solo. I passi sono nell\'app. È più lento dell\'hotspot.', 'It works through Bluetooth tethering, because a browser cannot use Bluetooth by itself. The steps are in the app. It is slower than the hotspot.')],
      ])}
      <h3>${t('Se qualcuno cade', 'If somebody drops out')}</h3>
      ${list([t('Il posto resta suo: basta riaprire la pagina. Dopo 15 secondi un bot gioca al suo posto, finché non torna.', 'The seat is kept: just reopen the page. After 15 seconds a bot plays for them until they return.'), t('Se si chiude l\'app di chi ospita, <b>Riprendi la partita</b> la recupera e gli altri rientrano da soli.', 'If the host\'s app closes, <b>Resume the game</b> brings it back and the others rejoin by themselves.')])}`],

    ['rules', t('Le regole', 'The rules'), `
      <h3>${esc(x.setup.classic)} · 4–24</h3>
      <p>${t('Il villaggio vince quando non restano lupi. I lupi vincono quando sono almeno quanti gli altri. I ruoli restano segreti anche dopo la morte.', 'The village wins when no wolves are left. The wolves win when they are at least as many as the others. Roles stay secret even after death.')}</p>
      ${list([t('<b>Notte.</b> Chi apre la tana sceglie se passarla a occhi chiusi o a occhi aperti (vedi sotto).', '<b>Night.</b> Whoever opens the den chooses whether it goes with eyes closed or open (see below).'), t('<b>Alba.</b> Si scopre chi non si è svegliato, senza dire il ruolo né il perché.', '<b>Dawn.</b> You learn who did not wake up, without their role or the reason.'), t('<b>Discussione.</b> Tre minuti, che si possono allungare di un minuto alla volta.', '<b>Discussion.</b> Three minutes, which can be extended one minute at a time.'), t('<b>Voto.</b> Serve il voto di almeno metà dei vivi collegati. In parità si rivota tra i primi; se è ancora pari non esce nessuno.', '<b>Vote.</b> At least half of the living connected players must vote. A tie means a second vote among the first; if it ties again, nobody leaves.')], 'ol')}
      <h3>${esc(x.eyes.title)}</h3>
      ${table([t('Notte', 'Night'), t('Come funziona', 'How it works')], ['closed', 'open'].map((e) => [esc(x.eyes[e]), esc(x.eyes[e + 'Text'])]))}
      ${list(x.rules.night[1].slice(0, 4).map(esc))}
      <p>${t('<b>Occhi chiusi:</b> tenete alta la voce di chi ospita e battete piano una mano sul tavolo, per coprire i rumori. Con un solo dispositivo la notte non cambia. <i>Una notte</i> si gioca sempre a occhi chiusi.', '<b>Eyes closed:</b> keep the host\'s voice loud and softly tap the table with one hand, to cover the noises. With one device the night does not change. <i>One night</i> is always played with eyes closed.')}</p>
      <h4>${t('Le chiamate a occhi chiusi', 'The calls with eyes closed')}</h4>
      ${table([t('Chiamata', 'Call'), t('Secondi', 'Seconds')], Object.entries(TURNS).map(([r, s]) => [esc(x.turn.who[r]), s]))}
      <h3>${esc(x.setup.twisted)} · 8–24</h3>
      <p>${t('Come le classiche, ma con eventi improvvisi. Ognuno capita al massimo una volta per partita.', 'Like the classic rules, but with sudden events. Each happens at most once per match.')}</p>
      ${table([t('Evento', 'Event'), t('Quando', 'When'), t('Cosa succede', 'What happens')], Object.entries(EVENTS).map(([id, e]) => [esc(x.ev[id].name), when[e.slot], esc(x.ev[id].text)]))}
      <h3>${esc(x.setup.one)} · 3–10</h3>
      <p>${t('Una notte, una discussione, un voto. Ognuno riceve una carta e tre restano coperte al centro. Di notte le carte si guardano e si scambiano: conta quella che hai davanti <b>alla fine</b>.', 'One night, one discussion, one vote. Everybody gets a card and three stay face down in the centre. At night cards are looked at and swapped: what counts is the one in front of you <b>at the end</b>.')}</p>
      ${list([t('Se esce almeno un licantropo vince il villaggio.', 'If at least one werewolf leaves, the village wins.'), t('Se ci sono licantropi tra i giocatori e nessuno di loro esce, vincono i lupi.', 'If there are werewolves among the players and none of them leaves, the wolves win.'), t('Se nessun giocatore è un licantropo, il villaggio vince quando non esce nessuno.', 'If no player is a werewolf, the village wins when nobody leaves.'), t('Il Conciatore vince solo se esce, e in quel caso i lupi non vincono. Se insieme a lui esce un licantropo, vince anche il villaggio.', 'The Tanner wins only by leaving, and then the wolves do not win. If a werewolf leaves too, the village wins as well.'), t('Con meno di 2 voti a testa non esce nessuno.', 'With fewer than 2 votes each, nobody leaves.')])}
      ${table([t('Ordine della notte', 'Night order'), t('Secondi', 'Seconds')], CALLS.map((c) => [esc(x.role[c.role].name), c.sec]))}
      <h4>${esc(x.one.artifacts)}</h4>${list(Object.keys(ARTIFACTS).map((a) => esc(x.news['n_token_' + a])))}
      <h3>${t('Come si vota', 'How to vote')}</h3>
      ${table([t('Voto', 'Vote'), t('Cosa si vede', 'What you see')], ['open', 'count', 'secret'].map((b) => [esc(x.ballot[b]), esc(x.ballot[b + 'Text'])]))}`],

    ['roles', t('I ruoli', 'The roles'), `<h3>${esc(x.setup.classic)}, ${esc(x.setup.twisted).toLowerCase()}</h3>${roles(ROLE_IDS, ROLES)}<h3>${esc(x.setup.one)}</h3>${roles(NIGHT_IDS, NIGHT)}`],

    ['matches', t('Partite pronte', 'Ready-made matches'), `
      <p>${t('L\'app propone solo le partite adatte a quanti siete.', 'The app only offers matches that fit how many you are.')}</p>
      ${list([
        t(`<b>${esc(x.presets.custom)}:</b> scegli tra tutti i ruoli delle regole in corso. Nelle classiche e con sorprese i paesani si aggiustano da soli. L'app ferma solo le partite impossibili: totale sbagliato, nessun lupo o troppi lupi. Il resto è un consiglio, e puoi ignorarlo.`, `<b>${esc(x.presets.custom)}:</b> choose among all the roles of the current rules. In classic and with surprises the villagers adjust by themselves. The app only stops impossible matches: wrong total, no wolf or too many wolves. The rest is advice, and you may ignore it.`),
        t(`<b>${esc(x.presets.names.mix)}:</b> pesca ogni volta ruoli diversi, ma equilibrati.`, `<b>${esc(x.presets.names.mix)}:</b> draws different roles every time, but balanced ones.`),
      ])}
      <div class="shots">${shot('matches', t('Partite pronte per il vostro numero', 'Ready-made matches for your number'))}${shot('custom', t('Personalizzata: i ruoli divisi per squadra', 'Custom: the roles grouped by team'))}</div>
      <h3>${t('Quanti lupi', 'How many wolves')}</h3>
      <p>${t('Vale per le classiche e con sorprese. Da 8 a 18 giocatori il numero è quello dei <i>Lupi mannari di Miller\'s Hollow</i>. Il lupo solo in 6 o 7 è come in <i>Ultimate Werewolf</i>. Per 4 o 5 giocatori e oltre i 18 non ci sono tabelle: abbiamo deciso noi.', 'For classic and with surprises. From 8 to 18 players the number is the one of <i>The Werewolves of Miller\'s Hollow</i>. The single wolf for 6 or 7 is as in <i>Ultimate Werewolf</i>. There are no tables for 4 or 5 players or beyond 18: those are our own choice.')}</p>
      ${table([t('Giocatori', 'Players'), t('Lupi', 'Wolves')], wolves())}
      <p>${t(`<b>${esc(x.presets.names.pack)}</b> ne mette uno in più, ed è segnata come difficile. Se siete meno di 8, <i>Una notte</i> è pensata proprio per i gruppi piccoli.`, `<b>${esc(x.presets.names.pack)}</b> adds one more, and is marked as hard. If you are fewer than 8, <i>One night</i> is made for small groups.`)}</p>
      ${RULES.map((r) => `<h3>${esc(x.setup[r])}</h3>${matches(r)}`).join('')}`],

    ['settings', t('Impostazioni, musica e suoni', 'Settings, music and sounds'), `
      <p>${t('Il pulsante con l\'ingranaggio è in ogni schermata e vale solo per quel dispositivo.', 'The gear button is on every screen and only affects that device.')}</p>
      <div class="side">${shot('settings', t('Ognuno sceglie le sue', 'Everybody chooses their own'))}<div>${list([
        t('<b>Lingua:</b> italiano, inglese, spagnolo, francese, tedesco. Nella stessa partita ognuno può avere la sua.', '<b>Language:</b> Italian, English, Spanish, French, German. In the same match everybody can have their own.'),
        t('<b>Voce:</b> usa le voci del dispositivo, e in <i>Quale voce</i> scegli quella che preferisci. Se non si sente, <i>Prova la voce</i> dice perché.', '<b>Voice:</b> uses the voices of the device, and in <i>Which voice</i> you pick the one you like. If you hear nothing, <i>Try the voice</i> says why.'),
        t(`<b>Musica:</b> ${Object.keys(THEMES).length} temi. Ogni momento ne ha più di uno, e si alternano quando il momento ritorna o dura a lungo. Di giorno, un tema su due è dedicato a un ruolo in gioco.`, `<b>Music:</b> ${Object.keys(THEMES).length} themes. Every moment has more than one, and they take turns when the moment comes back or lasts long. By day, every second theme is about a role in play.`),
        t(`<b>Effetti:</b> ${Object.values(EFFECTS).flat().length} tra ululati, gallo, campane, tamburi, folla, boccali e brusii quando qualcuno accusa.`, `<b>Effects:</b> ${Object.values(EFFECTS).flat().length}, among howls, rooster, bells, drums, crowds, mugs and murmurs when somebody accuses.`),
        t('<b>Vibrazione:</b> un colpo all\'inizio di ogni fase, uguale per tutti: non rivela a chi tocca. Ognuno può spegnerla sul suo dispositivo. Dove il browser non può vibrare, come su iPhone, c\'è un suono uguale per tutti.', '<b>Vibration:</b> one buzz when a phase begins, the same for everybody: it does not reveal whose turn it is. Everybody can turn it off on their own device. Where the browser cannot vibrate, as on iPhone, there is a sound, the same for everybody.'),
      ])}<p>${t('Voce e musica partono accese solo su chi ospita, che fa da cassa per il tavolo.', 'Voice and music start on only for the host, whose device is the loudspeaker of the table.')}</p></div></div>
      ${table([t('Momento', 'Moment'), t('Atmosfera della musica', 'Mood of the music')], [
        [t('Menu e tana', 'Menu and den'), t('Arpa e canti accanto al fuoco, valzer da locanda, partita a dadi', 'Harp and singing by the fire, a waltz at the inn, a game of dice')],
        [t('Lupi', 'Wolves'), t('Tamburi, archi bassi e ringhi; passi in cinque tempi', 'Drums, low strings and growls; steps in five beats')],
        [t('Guardia', 'Guard'), t('Marcia lenta con il corno; la ronda sulle mura', 'A slow march with a horn; the round on the walls')],
        [t('Strega', 'Witch'), t('Valzer del fagotto attorno al calderone che bolle', 'A bassoon waltz around the boiling cauldron')],
        [t('Veggente', 'Seer'), t('Campanelli, stelle e sfera di cristallo', 'Chimes, stars and a crystal ball')],
        [t('Medium', 'Medium'), t('Voci lontane, vento e un tavolo che bussa', 'Distant voices, wind and a table that knocks')],
        [t('Cupido', 'Cupid'), t('Arpa e flauto; serenata sotto il balcone', 'Harp and flute; a serenade under the balcony')],
        [t('Villaggio che dorme', 'The sleeping village'), t('Carillon, grilli e civetta; viola al chiaro di luna; ultime braci', 'Music box, crickets and an owl; a viol in the moonlight; the last embers')],
        [t('Alba', 'Dawn'), t('Uccellini se ci siete tutti, lamento se manca qualcuno', 'Birds if everybody is there, a lament if somebody is not')],
        [t('Discussione', 'Discussion'), t('Dieci temi, che cambiano ogni 45 secondi circa: taverna con boccali e risate, mercato con ghironda e folla, vicolo di paese con pecore e galline, fiera, menestrello, ballo del raccolto, piazza, sospetti', 'Ten themes, changing about every 45 seconds: an inn with mugs and laughter, a market with hurdy-gurdy and crowd, a village lane with sheep and hens, a fair, a minstrel, a harvest dance, the square, suspicion')],
        [t('Ruoli in gioco, di giorno', 'Roles in play, by day'), t('Cacciatore: corni e zoccoli. Sindaco: marcia solenne. Principe: ballo a corte. Massoni: canto da cantiere. Conciatore: danza zoppa. Scagnozzo: sussurri. Apprendista: esercizi al carillon. Cupido: serenata. Non dicono chi è ancora vivo, e con «Mescolata» tacciono: lì i ruoli sono segreti.', 'Hunter: horns and hooves. Mayor: a solemn march. Prince: a dance at court. Masons: a work song. Tanner: a limping dance. Minion: whispers. Apprentice: music box practice. Cupid: a serenade. They do not tell who is still alive, and in a shuffled match they stay silent: there the roles are secret.')],
        [t('Voto e spareggio', 'Vote and runoff'), t('Battito del cuore o orologio, poi tamburi incalzanti e lame', 'A heartbeat or a clock, then pressing drums and blades')],
        [t('Vittoria', 'Victory'), t('Giga e canti del villaggio, o festa del branco attorno al fuoco', 'A village jig and songs, or the feast of the pack around the fire')],
      ])}`],

    ['help', t('Se qualcosa non va', 'Troubleshooting'), table([t('Problema', 'Problem'), t('Prova così', 'Try this')], [
      [t('Un telefono non apre la pagina', 'A phone does not open the page'), t('Siete sulla stessa rete? Le reti «ospiti» spesso isolano i dispositivi: usate l\'hotspot. Su Windows controlla che il firewall consenta Lupus. Prova un altro indirizzo dal menu sotto il QR.', 'Are you on the same network? “Guest” networks often isolate devices: use the hotspot. On Windows check that the firewall allows Lupus. Try another address from the menu under the QR code.')],
      [t('Non si sente la voce', 'No voice'), t('Impostazioni, poi <i>Prova la voce</i>. Se manca la lingua, aggiungila dalle impostazioni del sistema, alla voce «Sintesi vocale».', 'Settings, then <i>Try the voice</i>. If the language is missing, add it in the system settings under text-to-speech.')],
      [t('Non si sente la musica', 'No music'), t('Tocca lo schermo una volta: i browser fanno partire l\'audio solo dopo un tocco. Sui telefoni degli altri la musica parte spenta.', 'Tap the screen once: browsers start sound only after a tap. On guests\' phones music starts off.')],
      [t('Lo schermo si spegne', 'The screen turns off'), t('Riaprilo: il telefono rientra da solo e si rimette in pari.', 'Turn it on again: the phone rejoins by itself and catches up.')],
      [t('La partita è sparita', 'The match is gone'), t('Riapri l\'app su chi ospita e scegli <b>Riprendi la partita</b>. Resta salvata per 12 ore.', 'Open the app again on the host and choose <b>Resume the game</b>. It is kept for 12 hours.')],
    ])],

    ['dev', t('Per chi sviluppa', 'For developers'), `
      <p>${t('Il motore delle regole è uno solo, in JavaScript, e gira nella pagina di chi ospita. Un piccolo server nativo consegna la pagina e fa passare i messaggi. Gli ospiti ricevono solo quello che possono vedere, quindi nessuno può scoprire i ruoli degli altri dal proprio dispositivo.', 'There is a single rules engine, in JavaScript, running in the host\'s page. A small native server delivers the page and relays messages. Guests receive only what they are allowed to see, so nobody can find out other roles from their own device.')}</p>
      ${code(`${t('ospite', 'guest')} (browser)  <-- WebSocket -->  ${t('server locale', 'local server')}  <-- WebSocket -->  ${t('pagina di chi ospita: motore, stanza, bot', 'host page: engine, room, bots')}`)}
      ${table([t('Cartella', 'Folder'), t('Contenuto', 'Content')], [
        ['<code>web/js/engine.js</code>, <code>night.js</code>', t('Motori: classiche con sorprese, e «Una notte»', 'Engines: classic with surprises, and “One night”')],
        ['<code>web/js/room.js</code>', t('La tana: chi c\'è, messaggi, viste per ogni giocatore', 'The den: who is in, messages, one view per player')],
        ['<code>web/js/app.js</code>', t('Interfaccia', 'Interface')],
        ['<code>web/js/themes.js</code>, <code>band.js</code>, <code>score.js</code>, <code>audio.js</code>', t('Musiche e suoni generati; voce, volumi, vibrazione', 'Generated music and sounds; voice, volumes, vibration')],
        ['<code>web/js/rules.js</code>, <code>night-rules.js</code>, <code>presets.js</code>', t('Ruoli, eventi, tempi, partite pronte', 'Roles, events, times, ready-made matches')],
        ['<code>web/js/lang/</code>', t('Testi nelle cinque lingue', 'Texts in the five languages')],
        ['<code>server/main.cjs</code>', t('Server per Windows e per lo sviluppo, senza dipendenze', 'Server for Windows and development, no dependencies')],
        ['<code>android/</code>', t('App Android, con lo stesso server in Java', 'Android app, with the same server in Java')],
        ['<code>test/</code>', t('Prove automatiche e robot che gioca a caso', 'Automatic tests and a robot that plays at random')],
      ])}
      <h3>${t('Comandi', 'Commands')}</h3>
      ${table([t('Comando', 'Command'), t('Cosa fa', 'What it does')], [
        ['<code>npm install</code>', t('Prepara gli strumenti. Serve Node.js 22', 'Prepares the tools. Needs Node.js 22')],
        ['<code>npm start</code>', t('Avvia il gioco dai sorgenti', 'Runs the game from source')],
        ['<code>npm test</code>', t('Lancia tutte le prove', 'Runs every test')],
        ['<code>npm run build:win</code>', t('Crea <code>dist/Lupus.exe</code>, su Windows', 'Creates <code>dist/Lupus.exe</code>, on Windows')],
        ['<code>npm run build:android</code>', t('Crea <code>dist/Lupus.apk</code>. Servono JDK 17 e Android SDK', 'Creates <code>dist/Lupus.apk</code>. Needs JDK 17 and the Android SDK')],
        ['<code>npm run build:docs</code>', t('Rigenera questa pagina dai testi del gioco', 'Regenerates this page from the texts of the game')],
      ])}
      <h3>${t('Aggiungere una lingua', 'Add a language')}</h3>
      <p>${t('Copia <code>lang/en.js</code> e <code>lang/night.en.js</code>, traducili e registrali in <code>i18n.js</code>. Le prove controllano che non manchi nessun testo.', 'Copy <code>lang/en.js</code> and <code>lang/night.en.js</code>, translate them and register them in <code>i18n.js</code>. The tests check that no text is missing.')}</p>
      <h3>${t('Aggiungere una musica', 'Add a theme')}</h3>
      <p>${t('In <code>themes.js</code> aggiungi il tema a <code>THEMES</code>, e in <code>score.js</code> il suo nome alla lista del momento in <code>MUSIC</code>, o al ruolo in <code>ROLE_MUSIC</code>. Da lì entra nella rotazione.', 'In <code>themes.js</code> add the theme to <code>THEMES</code>, and in <code>score.js</code> its name to the list of the moment in <code>MUSIC</code>, or to the role in <code>ROLE_MUSIC</code>. From there it joins the rotation.')}</p>
      <p>${t('Le scelte di progetto sono spiegate, in inglese, in', 'The design choices are explained in')} <a href="SPEC.md">SPEC.md</a>.</p>`],

    ['about', t('Privacy e note', 'Privacy and notes'), list([
      t('Il gioco funziona senza Internet: nessun account, nessuna pubblicità, nessuna statistica. I nomi restano sui vostri dispositivi. Alcune voci di sistema, se le scegli, possono usare Internet.', 'The game works without the Internet: no accounts, no ads, no statistics. Names stay on your devices. Some system voices, if you pick them, may use the Internet.'),
      t('Su Android il permesso di posizione (fino ad Android 12) o dei dispositivi vicini serve solo ad accendere l\'hotspot.', 'On Android the location permission (up to Android 12) or nearby devices permission is only used to turn on the hotspot.'),
      t('Nome, testi, disegni, musiche e codice sono originali. Il progetto è indipendente e non è collegato agli editori dei giochi di lupi mannari in commercio.', 'Name, texts, drawings, music and code are original. The project is independent and not connected with the publishers of commercial werewolf games.'),
      t('QR: <a href="https://github.com/kazuhikoarase/qrcode-generator">qrcode-generator</a> (MIT).', 'QR codes: <a href="https://github.com/kazuhikoarase/qrcode-generator">qrcode-generator</a> (MIT).'),
    ])],
  ];
  return `<div class="lang" id="${L}" lang="${L}">
    <header class="hero">${scene}<h1>Lupus</h1><p class="tag">${esc(x.tagline)}</p>
      <p class="intro">${t('Il gioco dei lupi mannari per una serata tra amici: da 3 a 24 persone, un solo dispositivo con l\'app, gli altri dal browser con un QR.', 'The werewolf game for a night with friends: 3 to 24 people, one device with the app, everybody else in the browser with a QR code.')}</p>
      <p class="facts"><span>Windows · Android 8+</span><span>${NIGHT_IDS.length + ROLE_IDS.length} ${t('ruoli', 'roles')}</span><span>${Object.keys(EVENTS).length} ${t('eventi', 'events')}</span><span>5 ${t('lingue', 'languages')}</span><span>v${version}</span></p></header>
    <div class="body"><nav aria-label="${t('Indice', 'Contents')}">${parts.map(([id, title]) => `<a href="#${L}-${id}">${title}</a>`).join('')}</nav>
    <main>${parts.map(([id, title, html]) => `<section id="${L}-${id}"><h2>${title}</h2>${html}</section>`).join('')}</main></div></div>`;
}

const css = `
:root { color-scheme: light dark; --bg: #f3efe4; --panel: #fffdf6; --line: #cfc5ab; --ink: #1d2b2f; --dim: #56635f; --accent: #b93c15; --wolf: #a32a12; --serif: Georgia, "Noto Serif", "Times New Roman", serif; }
@media (prefers-color-scheme: dark) { :root { --bg: #0d1b22; --panel: #142a33; --line: #2b4a55; --ink: #e9efe6; --dim: #a3b9b8; --accent: #ff7a4d; --wolf: #ff9a86; } }
* { box-sizing: border-box; } html { scroll-behavior: smooth; scroll-padding-top: 72px; -webkit-text-size-adjust: 100%; }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.6 system-ui, "Segoe UI", Roboto, sans-serif; }
h1, h2, h3, h4 { font-family: var(--serif); line-height: 1.2; text-wrap: balance; }
h2 { font-size: 1.9rem; margin: 0 0 .6em; } h3 { font-size: 1.25rem; margin: 1.8em 0 .5em; } h4 { font-size: 1.05rem; margin: 0; }
a { color: var(--accent); } a:focus-visible, button:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
.switch { position: fixed; z-index: 3; top: 14px; right: 16px; display: flex; border: 1px solid #2b4a55; border-radius: 99px; overflow: hidden; background: #142a33; }
.switch button { font: 600 .95rem system-ui, sans-serif; min-height: 44px; padding: 0 16px; border: 0; background: none; color: #e9efe6; cursor: pointer; } .switch [aria-pressed=true] { background: #ff7a4d; color: #1a0d07; }
.hero { --bg: #0d1b22; --panel: #142a33; --moon: #f3e9c6; --accent: #ff7a4d; background: #0d1b22; color: #e9efe6; text-align: center; padding: 72px 20px 36px; }
.scene { width: min(460px, 100%); height: auto; } .hero h1 { font-size: clamp(3rem, 10vw, 4.6rem); margin: .1em 0 0; } .tag { font: italic 1.15rem var(--serif); color: #a3b9b8; margin: 0; }
.intro { max-width: 38em; margin: 1.2em auto; } .facts { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 22px; color: #f3e9c6; font-weight: 600; font-size: .95rem; margin: 0; }
.body { max-width: 1120px; margin: 0 auto; padding: 0 20px 80px; display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: 48px; }
nav { position: sticky; top: 0; align-self: start; padding-top: 48px; display: flex; flex-direction: column; } nav a { color: var(--dim); text-decoration: none; padding: 7px 0; border-bottom: 1px solid var(--line); } nav a:hover { color: var(--accent); }
section { padding-top: 48px; } li { margin: .35em 0; } section p, section li { max-width: 68ch; }
.scroll { overflow-x: auto; margin: 1em 0; } table { border-collapse: collapse; width: 100%; font-size: .96rem; } th, td { text-align: left; vertical-align: top; padding: 10px 14px 10px 0; border-bottom: 1px solid var(--line); } thead th { color: var(--dim); font-weight: 600; font-size: .86rem; } tbody th { font-weight: 650; min-width: 9em; } td { font-variant-numeric: tabular-nums; }
code { font: .9em ui-monospace, Consolas, monospace; overflow-wrap: anywhere; } pre { overflow-x: auto; padding: 14px 16px; background: var(--panel); border: 1px solid var(--line); border-radius: 10px; } pre code { overflow-wrap: normal; }
.roles { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 0 32px; } .roles article { display: flex; gap: 14px; padding: 14px 0; border-bottom: 1px solid var(--line); } .roles p { margin: .25em 0; font-size: .95rem; } .roles small { color: var(--dim); }
.roles svg { width: 34px; height: 34px; flex: none; margin-top: 2px; } .roles .wolves svg, .roles .wolves h4 { color: var(--wolf); }
figure { margin: 0; } figure img { display: block; width: 100%; height: auto; border-radius: 16px; border: 1px solid var(--line); } figcaption { font-size: .88rem; color: var(--dim); padding-top: 8px; }
.shots { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(170px, 1fr); gap: 16px; overflow-x: auto; margin: 1.6em 0; padding-bottom: 8px; } .side { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 32px; align-items: start; }
@media (max-width: 800px) { tbody th { min-width: 6em; } .body { grid-template-columns: minmax(0, 1fr); gap: 0; } nav { position: static; padding-top: 28px; display: grid; grid-template-columns: 1fr 1fr; gap: 0 20px; } .side { grid-template-columns: 1fr; } .side figure { max-width: 240px; } }
@media print { .switch, nav { display: none; } .body { display: block; } }`;

const script = `
const root = document.documentElement, show = (l, keep) => {
  root.lang = l;
  for (const d of document.querySelectorAll('.lang')) d.hidden = d.id !== l;
  for (const b of document.querySelectorAll('.switch button')) b.setAttribute('aria-pressed', b.value === l);
  if (keep) { const at = location.hash.replace(/^#(it|en)-/, '#' + l + '-'); if (at.length > 1) { history.replaceState(null, '', at); document.querySelector(at)?.scrollIntoView(); } try { localStorage.setItem('lupus.docs', l); } catch { /* private mode */ } }
};
let saved; try { saved = localStorage.getItem('lupus.docs'); } catch { /* private mode */ }
show(/^#(it|en)(-|$)/.exec(location.hash)?.[1] ?? saved ?? (navigator.language.startsWith('it') ? 'it' : 'en'));
document.querySelector('.switch').addEventListener('click', (e) => { if (e.target.value) show(e.target.value, true); });
if (location.hash) document.querySelector(location.hash)?.scrollIntoView();`;

fs.writeFileSync(path.join(root, 'docs/index.html'), `<!DOCTYPE html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lupus: guida · guide</title>
<meta name="description" content="Lupus: guida completa in italiano e inglese. Complete guide in Italian and English."><link rel="icon" href="../web/icon.svg"><style>${css}</style></head>
<body><div class="switch" role="group" aria-label="Lingua / Language"><button value="it" lang="it" aria-pressed="true">Italiano</button><button value="en" lang="en" aria-pressed="false">English</button></div>
${build(it, 'it')}
${build(en, 'en')}
<script>${script}</script></body></html>
`);
console.log('docs/index.html');
