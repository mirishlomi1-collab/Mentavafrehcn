# Lia lit 2: French reading game for Lia (age 3)

A Mentava-style French reading game for the iPad. Static site: `index.html` + `audio.json` (all sounds, base64 MP3) + `pics.json` (pictures, base64 WebP). No build step needed to play.

## Deploy (GitHub Pages)
Push to `main` of github.com/mirishlomi1-collab/Mentavafrehcn, then Settings > Pages > Deploy from a branch > `main` / root. Open https://mirishlomi1-collab.github.io/Mentavafrehcn on the iPad in Safari, then Share > Add to Home Screen. The microphone (voice slide) and the parent recorder only work on this website, not inside claude.ai.

## Curriculum (approved by Miri, 2026-10-25)
8 worlds, 38 lessons, based on Kalulu/Dehaene ordering (long sounds before stops, letter teams early, silent letters early, only decodable words):
1 Le nid du dragon: a l m, i o, r + sleeping letter -> boss lama
2 La forêt: t u s ou -> loup
3 La ferme: f v ch e -> cheval
4 La savane: n on é j -> lion
5 La jungle: p an b d -> panda
6 Le zoo: c g z oi -> cochon
7 La montagne: in eu au/eau è -> chameau
8 Le volcan: tr dr gr cr fl br -> dragon
Lesson flow: sound story (picture + caption + sound, tap letter 3x), catch-the-sound bubbles, find the letter, toboggan syllables, find the syllable, toboggan words with "?" card that flips to the picture (picture only after reading), pick the picture, weighted review. Pass = 60% first-try; stars 1-3. Boss lessons end with a big reveal; read words fill "Mon zoo".
Spelling notation in src/curriculum.py: (xx) letter team, [x] silent letter, - syllable break.

## Sources (src/)
- curriculum.py: worlds, lessons, words (GCompris picture keys), sound stories, catch lists.
- build_audio.py: builds audio from /tmp/lsf (git clone github.com/richoux/les_sons_en_francais) and /tmp/gc (sparse clone of KDE/gcompris-data: voices/fr, words/words-webp). Team syllables with no recording (lou, chon, lé...) are made by joining the consonant start of the nearest recorded syllable to the team vowel; Miri can replace them with her own voice in the parent page (stored in IndexedDB on the iPad).
- gen.py + spec5.json: Piper fr-siwis-medium instructions (v0.0.2 voice cannot say nasal vowels: keep an/on/in/un out of sentences).
- app.js + style.css + build.py: the page (build.py writes site/index.html and the claude.ai artifact copy).

## v6 (2026-12-20): Apili ideas + new voice
- Words of 2+ syllables are coloured one colour per syllable (blue/red, like the Apili method); silent letters grey. Parent page "Couleurs des mots" switches back to red vowels / blue consonants.
- Each world's boss lesson ends with a funny sentence (src6/sentences.json): Lia taps each word in order, hears it, then the sentence, then a silly picture flips in.
- Instructions, story captions and sentences use Microsoft neural voice fr-FR-DeniseNeural (via edge-tts, chosen by Miri). Letter sounds, syllables and words stay real recordings.
- Build: python3 src/build6.py fr-FR-DeniseNeural <outdir> (needs speech.platform.bing.com; uses data5.json + audio5_base.json from v5).

## v7 (2026-12-21): slower, more repetition (Miri: "she is 3")
- One new sound per lesson (45 lessons). src/curriculum7.py turns data5.json into data7.json: practice = every recorded syllable of known sounds; no silent letters anywhere (words with [x] dropped, no "sleeping letter" lesson); world 2 boss is now "ours".
- Lesson queue: story (tap letter 3x, dots + hand), catch, find x4, slides, Ballons (pop every balloon that says the syllable), Nourris Pistache (drag the right syllable cookie to the dragon), find-syllable, words, review. Pass needs 75%.
- Saved progress is migrated from v5 lesson numbers (OLDMAP).
- Funny sentences rewritten without silent letters ("Le lion a ri sur le vélo !").

## v8 (2026-12-21): tracing, colouring, rescue-pup stories
- Tracing (ACT.trace, right after each new letter's story): she paints the letter with a finger, the sound plays while she paints, done at 80% coverage.
- Colour by syllable (ACT.color, near the end of lessons once 4+ syllables are known): drawings in src/art8.js (police/fire/pilot rescue pups in Paw Patrol colours, elephant, dragon). Each colour is a crayon that says a syllable.
- Rescue-pup stories (ACT.tale, end of each boss lesson from world 2): src/tales.json, Denise reads, Lia reads the missing word (2 choices), the picture follows her choice.
- Pups are original lookalikes (no names/logos, the site is public). Parent page "Les chiots sauveteurs" lets Miri use photos of Lia's own toys instead (IndexedDB, this iPad only).

## v9-v10 (2026-12-22)
- Nourris Pistache: hungry bounce, leans and opens mouth as a cookie comes near, chomp + crunch noise + crumbs, "Beurk !" for wrong cookies, tummy dots fill up.
- Le train (ACT.train, harder): hear a syllable, build it by picking the consonant wagon then the vowel wagon. A rescue pup drives.
- Les amis se rencontrent (ACT.meet, Miri's idea): the two sound-story pictures (snake sss, girl aaa) are cards; she drags the consonant friend into the vowel friend, the held sound plays while dragging, they say the syllable together.
- No 4+ sound words for now: words with more than 3 sounds are read syllable by syllable (sylBySyl), and left out of word/pick lists. Parent setting "Mots de 4 sons ou plus" turns them back on.
- spread(): never the same syllable twice in a row; one-syllable lessons have only 2 slides.
- Six pups now (policier, pompier, pilote, chantier, marin, nature): in colouring, as train drivers, and a pilot pup flying over the balloons.
- Les lettres se réveillent (ACT.alive, Miri's idea, src/games11.js): she colours both letters of a 2-sound syllable; each grows eyes and a smile and says its sound, then they hug and say the syllable.

## Lessons learned
- Never use synthesized isolated phonemes; real recordings only (Miri is a native speaker).
- GCompris word recordings include the article ("un loup"), used on the picture reveal.
- Parent page: hold the gear 2 seconds.
