# Last Rank: story bible

Picked by Charlie 2026-12-02. Names are placeholders. Tone: Naruto's. Loud, funny, found family, with the heartbreak arriving once people love the squad.

## Theme

"Nobody is born worthless. Rankings are lies." Nobody is born ready, people are believed into it.

## World

Lumen. Everyone is born with a gem. Facet Academy ranks every student 1 to 999 by gem clarity. The Prism Crown hangs in the Crown Hall and holds the facets (other worlds) together. The highest rank in Lumen is Prism Warden, the one who guards the crown. The last Warden, Master Orin, died three winters ago. Since then the crown has been weakening.

## Cast

**Kael** (you, swordsman). Last in the academy, 999 of 999. Five years of failed tests, sleeps in the stable. Orphan, raised by Master Orin. Gem is cracked, which is why it cannot focus, and the crack splits light into every element. Loud, never quits, turns enemies into friends, eats everything. Promised Orin to become the greatest Warden in history. Hums when nervous.

**Wren Vale** (archer, long range). Top student, perfect diamond gem. Put on Squad Last as punishment for fighting a teacher. Hates it. Wants to be allowed to miss. Mother wants the gem, not Wren.

**Sol** (mage and healer). Transfer student, never speaks, heals by humming. Their gem dims a little with every heal and they cannot heal themselves. Nobody knows where Sol came from. Secret held for later.

**Gild** (headmaster). Golden gem spirit, fussy and funny, a pun for every disaster. Knows more about Orin than he says.

**Master Orin** (dead). Last Prism Warden. Reveal in Act 5: Orin was also ranked last, once, with a cracked gem.

**The Hollow** (enforcer). Hooded figure who turns the lowest-ranked students grey ("Hollowed"). Wants every gem to stop shining, starting with the last.

**The Registrar** (villain). Ranks every student by gem clarity. Wants a perfect, ranked world. Unseen until Act 4.

## The gacha: Enrolment Letters

Shards pay for scouting. A bell rings, a letter lands on your desk, and a transfer student arrives at the gate in the rain. Rarity is their rank back home: Common, Top, Beyond Rank. Every arrival starts at rank 999 beside Kael. Kael's Rule: everyone starts at last place together, and nobody eats alone.

Equip: your squad is your dorm room, three beds. The ranking board in the hall shows everyone you have, all still ranked 999 by choice. Pity: the bell rings louder each time a letter goes unanswered.

## Five Acts

1. Academy exams. Kael finally passes one. Moss Titan is the grove exam.
2. Team trials. Squad Last loses to the school's best squad and learns to lose together. Boss: Mirror Duelist.
3. The tournament. A referee who rewinds time whenever the weak win. Boss: Clock Warden.
4. The purge. The Registrar hollows the bottom ranks. Kael's whole class is on the list. Boss: Storm Choir.
5. The Registrar versus Kael. Kael's final rank is 999, proudly. Rank is abolished. Orin was also last, once.

## Act 1 scripts

Same shape as `story/ch1.js` DLG. Cast keys: sword (Kael), bow (Wren), sol, gild, vale (Wren's mother), hollow.

```
'1-1.pre': { cast: ['sword', 'bow', 'gild'], lines: [
  { who: 'sword', anim: 'jump', text: 'Everybody! Down there! I am going to be the greatest Prism Warden in history! Write it down!' },
  { who: 'bow', text: 'He is shouting it at the chickens.' },
  { who: 'sword', text: 'And I will do it with the worst gem in the school! So none of you has an excuse!' },
  { who: 'gild', text: 'Kael, the crown is humming. That is not a good sound.' },
  { who: 'gild', text: 'It has cracked. Every piece is falling into the meadow. Somebody has to go.' },
  { who: 'sword', text: 'Me!' },
  { who: 'bow', text: 'You are last in everything.' },
  { who: 'sword', text: 'Which means I have nothing to lose!' } ] },
'1-1.post': { cast: ['sword', 'bow', 'gild'], lines: [
  { who: 'bow', text: 'That was the first handful. You were not terrible.' },
  { who: 'sword', anim: 'jump2', text: 'Not terrible! Gild, did you hear that? Write it down!' },
  { who: 'gild', text: 'I am writing it down. You two are a squad now. Squad Last.' },
  { who: 'bow', text: 'Squad what.' } ] },

'1-2.pre': { cast: ['sword', 'bow', 'sol'], lines: [
  { who: 'sol', text: 'Behind you.' },
  { who: 'sword', text: 'Who are you?' },
  { who: 'sol', text: 'A transfer. Stay close. They are coming from the grass.' },
  { who: 'bow', text: 'I do not do squads.' },
  { who: 'sword', anim: 'jump', text: 'Too late, you are in one!' } ] },
'1-2.post': { cast: ['sword', 'gild', 'bow', 'sol'], lines: [
  { who: 'bow', text: 'You hum when you heal.' },
  { who: 'sol', text: 'I did not know that.' },
  { who: 'gild', text: 'Squad Last. The leftover squad. Nobody else wanted you.' },
  { who: 'sword', anim: 'idle3', text: 'Perfect. Nobody to lose to.' } ] },
'1-2.letter': { cast: ['sword', 'bow', 'sol'], lines: [
  { who: 'gild', text: 'A bell. A letter. Somebody has applied to your squad.' },
  { who: 'sword', text: 'Nobody applies to my squad.' },
  { who: 'gild', text: 'Open the gate.' },
  { who: 'brann', text: 'Is this the kitchen? I was told there would be a kitchen.' },
  { who: 'bow', text: 'We are feeding it?' },
  { who: 'sword', anim: 'jump2', text: 'It is a kitchen now! Everyone here starts at rank 999. Welcome to last place!' },
  { who: 'sol', text: 'I saved you a bowl.' } ] },

'1-3.pre': { cast: ['sword', 'gild', 'bow'], lines: [
  { who: 'gild', text: 'Hold the grove for one minute while the real squads cross.' },
  { who: 'bow', text: 'Hold? That is all?' },
  { who: 'gild', text: 'It is the job nobody wants.' },
  { who: 'sword', text: 'I want it!' } ] },
'1-3.post': { cast: ['sword', 'bow', 'sol'], lines: [
  { who: 'sword', text: 'Three bowls. And one more.' },
  { who: 'bow', text: 'Who is the fourth for?' },
  { who: 'sword', text: 'Master Orin always set one more. For whoever turns up last.' },
  { who: 'sol', text: 'Is he...' },
  { who: 'sword', text: 'Gone. Three winters ago. He said last place has the best view.' },
  { who: 'bow', text: 'Pass the soup.' } ] },

'1-4.pre': { cast: ['sword', 'vale', 'bow'], lines: [
  { who: 'vale', text: 'Wren. Leave that squad. You are a diamond, not a stable hand.' },
  { who: 'sword', text: 'Hi! I sleep in the stable!' },
  { who: 'vale', text: 'I know.' },
  { who: 'bow', text: '...' } ] },
'1-4.post': { cast: ['sword', 'bow', 'sol'], lines: [
  { who: 'bow', text: 'I stayed.' },
  { who: 'sword', text: 'You did.' },
  { who: 'bow', text: 'Do not make it a thing.' },
  { who: 'sword', text: 'It is a thing!' },
  { who: 'sol', text: 'The stone is humming.' },
  { who: 'orin', text: 'Kael. Last place has the best view. Look up.' },
  { who: 'sword', text: 'That is Master Orin.' } ] },

'1-5.pre': { cast: ['sword', 'hollow', 'bow', 'sol'], lines: [
  { who: 'hollow', text: 'Rank 998. Cleared.' },
  { who: 'sword', text: 'Tam! He sits next to me! He copies my homework!' },
  { who: 'hollow', text: 'The Registrar keeps a list. Everyone below the line goes dark.' },
  { who: 'sword', text: 'Who is the Registrar?' },
  { who: 'hollow', text: 'The one who counts. I want every gem to stop shining. Starting with the last.' } ] },
'1-5.post': { cast: ['sword', 'hollow', 'bow', 'sol'], lines: [
  { who: 'sol', text: 'He was not a monster. He was Tam.' },
  { who: 'hollow', text: 'Rank is safety. Someone is coming for the last of you.' },
  { who: 'sword', text: 'Then they can come in person.' } ] },

'1-6.pre': { cast: ['sword', 'gild', 'bow'], lines: [
  { who: 'gild', text: 'The biggest piece landed on the old exam stone and grew into a titan. Every first-year crosses this grove. This year it is your final exam.' },
  { who: 'bow', text: 'It is made of moss and crown.' },
  { who: 'sword', anim: 'jump', text: 'Then it shatters like the rest!' } ] },
'1-6.post': { cast: ['sword', 'gild', 'bow', 'sol'], lines: [
  { who: 'gild', anim: 'idle3', text: 'The grove is clear. First exam passed.' },
  { who: 'sword', text: 'I PASSED?' },
  { who: 'gild', text: 'The first time in five years.' },
  { who: 'bow', text: 'You are crying.' },
  { who: 'sword', text: 'It is the moss!' },
  { who: 'bow', text: 'I stayed because of you.' },
  { who: 'sol', text: '(hums)' } ] },
```
