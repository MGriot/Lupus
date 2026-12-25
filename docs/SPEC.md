# Lupus: features and logic

Behaviour studied by playing the reference web game (every screen, all 12 rulebook
chapters, a full narrated game and a full multi-device game) on 2026-12-25.
Only the mechanics are reused. Name, texts, artwork, sounds and code here are original.

## 1. Screens in the reference game

| Screen | What it does |
|---|---|
| Tutorial | 5 guided steps: pick a card as Seer, confirm, see the role, vote, done. Can be skipped |
| Home | Create a den, join with a code, single phone, rulebook, replay tutorial, privacy, licences |
| Rulebook | 12 chapters with "next chapter" navigation |
| New den | Nickname, who narrates (the app or the creator) |
| Join | 4-letter code and nickname |
| Lobby | Code, player list, add/remove bots (max 7), start when there are 8 |
| Role setup | Automatic proposal, plus/minus per role, limits shown |
| Single phone | Classic (from 4) or Twisted (from 8); Twisted narrated by app or person |
| Names | One per seat, in passing order, validated |
| Role deal | Pass the phone, tap the card, hide it, pass on |
| Narrator steps | Text to read aloud, private notes, player picker, back, overview |
| Night / dawn / day / vote / runoff / result / end | See below |

## 2. Roles

| Role | Team | Power | Count |
|---|---|---|---|
| Wolf | Wolves | Pack picks a victim each night; wolves know each other | floor(n/8) (min 1) to floor(n/3) |
| Villager | Village | None | at least 1 |
| Seer | Village | Learns one exact role per night; must confirm | exactly 1 |
| Guard | Village | Protects one player from wolves; self and repeats allowed | exactly 1 |
| Medium | Village | Learns whether a voted-out player was a wolf | any |
| Mayor | Village | Day vote counts double | any |
| Cupid | Village (counts as neutral) | Links two other players once; if one dies so does the other | up to floor(n/5) |

## 3. Flow

1. **Deal.** Roles stay secret for the whole game, even after death.
2. **Night, 30 s** (here in turns, see section 7). Last choice counts. Wolves see each other's picks; most voted dies, ties are random.
   Players without a power answer the mandatory survey "who do you suspect?"; no answer means elimination.
   Seer and Medium press Confirm; an unconfirmed pick still resolves when the night ends.
3. **Dawn.** Deaths announced without roles or causes. Private news delivered.
4. **Discussion, 3 min**, extendable by 1 minute.
5. **Vote, 30 s**, live and public. Needs votes from at least half of the living connected players.
   Tie: runoff among the tied. Second tie: nobody leaves.
6. **Win check** after every death: no wolves left = village; wolves >= others = wolves; nobody left = draw.

The host can close a night or a vote early once everyone has chosen.

## 4. Twisted events

| Id | When | Effect | Known to |
|---|---|---|---|
| bloodmoon | Night | Two victims | All, at dawn |
| quiet | Night | Wolves cannot kill | All, at dawn |
| bite | Night | Wolves may convert instead of kill | Wolves, bitten player |
| scent | Night | Wolves also learn one exact role | Wolves |
| lonewolf | Night | One random wolf decides alone | Wolves |
| traitor | Night | A villager is secretly offered to join the wolves | That player |
| chain | Day | No vote: each saved player saves another, 10 s each; last one leaves (last two from 12 alive) | All |
| secret | Day | Votes and ranking hidden | All |
| immunity | Day | Next night the survey elects a player wolves cannot kill * | All |
| double | Day | Two players leave | All |
| truce | Day | Nobody leaves | All |
| witness | Day | A random player learns the name of a certain non-wolf | That player |
| lastchance | After vote | Condemned picks two others; the rest vote among the three | All |
| vengeance | After vote | Eliminated player may take someone along | All |
| reveal | Dusk | Role of the voted-out player becomes public | All |
| suspected | Dawn | Most suspected player blindly picks one of two gifts: shield, extra vote, clue, safe night * | That player |

\* Needs a private turn for everyone, so it is not used with a human narrator on one phone.

## 5. Ways to play

* **Den:** one device each. App narrates (host plays) or the host narrates (sees all, does not play).
* **One device, app narrates:** the device is passed around; same rules, no time limit, minimum turn length.
* **One device, a person narrates:** step-by-step script. First night only links the lovers. Dead roles
  are still called so nobody can tell. Narrator sets discussion minutes and number eliminated, and enters vote totals.

## 6. Connection rules

* A dropped player keeps the seat; after 15 s a bot plays for them until they return.
* A player who is offline at the end of the night is not eliminated for a missing survey answer.
* Bots have their own suspicions, and a wolf bot behaves like a wolf.
* "Play again" returns everyone to the lobby.

## 7. Choices made here where the reference does not say, or where this version differs

* The host device **is** the server, so the lead cannot move to another player if it goes away.
  The game is saved on the host and resumes if the app is reopened.
* The guard also blocks a bite.
* If the last-chance vote ties or lacks votes, the condemned player leaves.
* Event probabilities are our own; each event appears at most once per game.
* The den can also be played with Classic rules, from 4 players.
* Every device chooses its own language (Italian, English, Spanish, French, German) and its own sound settings.
* **The night is played in turns** in the den, one call after the other: Cupid (first night), wolves, guard, seer, medium, and last
  the village (survey, amulet, temptation). Lengths are in `TURNS`, with a pause of `TIMES.rest` between calls. A call lasts its
  whole time even if nobody can answer it, so the timing tells nothing. The reference game lets everybody choose at once.
* When a call opens every phone buzzes at the same moment: twice for those who play, once for the others. Devices that cannot
  vibrate from the browser (iPhone) all play the same sound. Players who are not awake get cards to tap too.
* **Music and sounds** are generated on the device (`score.js`): 21 themes. Each moment has two or three (`MUSIC`) that take
  turns when the moment comes back or lasts more than 45 s, with a crossfade. What plays depends only on what everybody
  can see, and the version of a night call is counted from the match, so it is the same on every device. Taps make no
  sound during a game. Small table sounds (arrivals, votes) come from the host only.
* The vote is open, anonymous (totals only) or secret (only who leaves), chosen before the match (`BALLOTS`).
* The host sends a heartbeat every 1.5 s with the number of the last change: a guest that missed one asks for it, and
  a guest that hears nothing for 6 s connects again.
* Bots: during the discussion they accuse somebody in public, and village bots get a small random hint
  (`tuning.intuition` in `bots.js`), otherwise the village almost never wins against wolves who know each other.

## 8. One night

Mechanics of the two booklets (Luna Piena, Ravensburger 224508, and Prima Luce), with original texts and drawings.
Code: `night-rules.js` (roles, order, scenarios), `night.js` (engine), `night-bots.js`.

* 3-10 players, one card each and 3 in the centre. Roles are called in the order of `CALLS`; the final card decides the team.
* 25 roles, 6 artifacts, shields, and the doppelgänger with the late calls of the booklets.
* 16 scenarios with the printed card list for each number of players, plus the two random ones ("Anarchy").
  Classic and With surprises have their own ready-made matches, built from the role limits in `rules.js`.
* **Den:** everybody acts on their own screen, and sleepers get the same kind of screen to tap. **One device:** it lies in the
  middle and calls the roles aloud; the screen covers itself between calls. Then it is passed around for artifacts and votes.

Choices made here:

* Every call lasts a fixed time, also when the card is in the centre, so the timing tells nothing.
* A compulsory choice (alpha wolf, drunk, doppelgänger, second step of the witch) is made at random if time runs out.
* Nobody dies with fewer than 2 votes, also when somebody did not vote.
* In a random match the players see that the roles are unknown. A single mason is replaced, because masons only work as a pair.
* Votes are secret until the end instead of pointing fingers. Claiming a role on screen is optional and may be a lie.
* A person can narrate a den, but the calls still follow the clock.
