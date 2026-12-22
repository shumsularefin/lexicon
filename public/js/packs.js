/* ==========================================================================
   Lexicon — Starter packs, word roots and look-alike words (data, no DOM)
   Written for Lexicon. Source lines are pipe-delimited to keep the file small:
     packs        word|part of speech|definition|example|synonyms|memory tip
     roots        root|meaning|words
     confusables  words|note
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LexiconPacks = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const key = w => String(w == null ? '' : w).trim().toLowerCase();
  const rows = text => text.trim().split('\n').map(line => line.trim().split('|'));
  const list = text => text.split(',').map(s => s.trim());

  function pack(id, name, blurb, category, text) {
    const words = rows(text).map(([word, pos, def, example, synonyms, tip]) =>
      ({ word, pos, def, example, synonyms: list(synonyms), tip }));
    return { id, name, blurb, category, words };
  }

  // ---- Packs: most useful words first -------------------------------------
  const PACKS = [
    pack('everyday', 'Everyday precision', 'Sharper words for ordinary days, moods and people.', 'Everyday Precision', `
reluctant|adjective|Not willing to do something, or slow to agree to it.|She was reluctant to lend him her car after he scratched it last time.|unwilling,hesitant,disinclined|From Latin 'reluctari', to struggle against: part of you is still fighting the idea.
subtle|adjective|Small or delicate, so not easy to notice or describe.|There is a subtle hint of orange in this cake that most people miss.|slight,delicate,understated|The b is silent, which is a subtle thing in itself. From Latin 'subtilis', fine or delicate.
tedious|adjective|Boring because it goes on too long or repeats too much.|Copying two hundred addresses by hand was tedious work.|dull,monotonous,tiresome|From Latin 'taedium', weariness, which also gives us 'tedium'.
vague|adjective|Not clear or detailed enough to be properly understood.|His directions were so vague that we drove past the house twice.|unclear,imprecise,hazy|From Latin 'vagus', wandering, like 'vagabond': the meaning drifts about.
genuine|adjective|Real and sincere, not fake or pretended.|Her surprise was genuine because nobody had told her about the party.|authentic,real,sincere|From Latin 'genuinus', native or inborn: it is the real thing from the start.
thorough|adjective|Done carefully and completely, with no part left out.|The mechanic gave the van a thorough check before our trip.|complete,careful,exhaustive|It began as another form of 'through': you go all the way through.
inevitable|adjective|Certain to happen and impossible to prevent.|With no sleep and no breakfast, a bad mood was inevitable.|unavoidable,inescapable,certain|Latin 'in-' (not) + 'evitare' (to avoid): it cannot be avoided.
hectic|adjective|Very busy, rushed and full of activity.|Mornings are hectic in our house because three children need the bathroom at once.|frantic,frenzied,chaotic|It once described the flushed cheeks of a fever. Picture a day running a temperature.
skeptical|adjective|Doubting that something is true or will work.|I was skeptical about the diet until I saw his blood test results.|doubtful,unconvinced,dubious|From Greek 'skeptikos', inquiring: someone who keeps looking before believing.
versatile|adjective|Able to do many different things or be used in many ways.|Eggs are so versatile that you can build breakfast, lunch or dessert around them.|adaptable,flexible,multipurpose|From Latin 'vertere', to turn: it can turn to any job.
frugal|adjective|Careful to spend little and waste nothing.|My frugal uncle mends his shoes twice before buying a new pair.|thrifty,economical,sparing|From Latin 'frux', fruit or profit: getting full value out of what you have.
considerate|adjective|Careful not to upset or trouble other people.|It was considerate of you to turn the music down while the baby slept.|thoughtful,kind,attentive|You consider other people before you act.
awkward|adjective|Causing embarrassment or discomfort, especially in company.|There was an awkward silence after he asked about her former husband.|uncomfortable,embarrassing,uneasy|Look at the odd 'wkw' in the middle: even the spelling feels uncomfortable.
spontaneous|adjective|Done naturally on the spur of the moment, without planning.|The crowd broke into spontaneous applause before the song had ended.|unplanned,impromptu,unprompted|From Latin 'sponte', of one's own accord: nobody had to ask.
impulsive|adjective|Acting on sudden feelings without thinking about the results.|Buying a drum kit at midnight was an impulsive decision.|rash,hasty,unthinking|From Latin 'impellere', to push: a sudden urge pushes you into it.
apprehensive|adjective|Worried that something bad or difficult may happen.|He felt apprehensive about meeting his girlfriend's parents for the first time.|anxious,uneasy,nervous|From Latin 'prehendere', to seize: worry has taken hold of you early.
abrupt|adjective|Sudden and unexpected, often in an unpleasant way.|The bus came to an abrupt stop and everyone's shopping rolled down the aisle.|sudden,sharp,unexpected|Latin 'ab-' (off) + 'rumpere' (to break): it is broken off, like an interruption.
procrastinate|verb|To keep putting off something you ought to do.|I procrastinate by cleaning the kitchen whenever an essay is due.|delay,stall,dawdle|Latin 'pro-' (forward) + 'cras' (tomorrow): pushing it forward to tomorrow.
linger|verb|To stay somewhere longer than expected, or be slow to disappear.|The smell of fried onions can linger in a small flat for days.|remain,persist,loiter|It belongs to the same family as 'long': you stay on for a long time.
oblivious|adjective|Not noticing what is happening around you.|He walked on, oblivious to the toilet paper stuck to his shoe.|unaware,unmindful,heedless|From Latin 'oblivio', forgetfulness, as in 'fading into oblivion'.
mundane|adjective|Ordinary, routine and not at all exciting.|Even mundane jobs like folding laundry feel easier with a good podcast.|ordinary,routine,humdrum|From Latin 'mundus', the world: plain, worldly business.
blunt|adjective|Speaking honestly and directly, without trying to be polite.|To be blunt, that haircut does not suit you.|direct,frank,outspoken|Think of a blunt knife: no fine edge, just weight.
adamant|adjective|Refusing to change your mind or give way.|She was adamant that she had locked the door before leaving.|unyielding,resolute,insistent|From Greek 'adamas', the hardest stone, which also gave us 'diamond'.
lethargic|adjective|Having very little energy or interest in doing things.|The heat made everyone too lethargic to cook, so we ate cereal for dinner.|sluggish,listless,drowsy|From Greek 'lethe', forgetfulness. Lethe was also the mythical river that made souls forget.
nostalgic|adjective|Feeling a warm, slightly sad longing for the past.|Hearing that old theme tune made him nostalgic for Saturday mornings at his gran's.|wistful,sentimental,homesick|Greek 'nostos' (return home) + 'algos' (pain): the ache of wanting to go back.
dwindle|verb|To become gradually smaller, weaker or fewer.|Our savings began to dwindle once the car needed repairs.|shrink,diminish,decrease|From Old English 'dwinan', to waste away. Picture a candle burning down.
flimsy|adjective|Thin, weak and easily broken or torn.|The flimsy umbrella turned inside out in the first gust of wind.|fragile,insubstantial,rickety|Hear 'film' in it: something as thin as a film.
cumbersome|adjective|Large, heavy or complicated, and so difficult to carry or use.|The old vacuum cleaner was too cumbersome to drag up the stairs.|unwieldy,bulky,unmanageable|Linked to 'encumber', to weigh someone down.
makeshift|adjective|Used for now because nothing better is available.|We turned an ironing board into a makeshift desk.|improvised,temporary,stopgap|From the old phrase 'to make shift', to manage with whatever you have.
exasperated|adjective|Very annoyed because a problem keeps happening and you cannot fix it.|The exasperated teacher explained the homework for the fifth time.|infuriated,frustrated,irritated|From Latin 'asper', rough: your patience has been rubbed raw.`),

    pack('academic', 'Academic English', 'Useful for essays, reports and IELTS or TOEFL-style writing.', 'Books & Ideas', `
significant|adjective|Large or important enough to matter or be noticed.|The study found a significant drop in accidents after the speed limit changed.|important,notable,considerable|From Latin 'signum', a sign: it means something, so pay attention.
infer|verb|To reach a conclusion from evidence instead of being told directly.|From the empty shelves, we can infer that the shop is closing.|deduce,conclude,gather|Latin 'in-' + 'ferre' (to carry): the listener carries the meaning in.
imply|verb|To suggest something without saying it directly.|The figures imply that younger voters are losing interest in politics.|suggest,hint,indicate|From Latin 'implicare', to fold in: the meaning is folded inside the words.
consequently|adverb|As a result of what has just been mentioned.|The river flooded in May; consequently, the harvest was poor.|therefore,thus,accordingly|From Latin 'sequi', to follow: one thing follows from another, as in 'sequence'.
hypothesis|noun|An idea offered as an explanation, which still has to be tested.|Their hypothesis was that music helps patients recover faster after surgery.|theory,supposition,conjecture|Greek 'hypo' (under) + 'thesis' (a placing): the idea placed underneath an experiment.
substantial|adjective|Large in amount, size or value.|The charity received a substantial donation from a local family.|considerable,sizeable,large|It has real substance to it.
coherent|adjective|Logical and well organized, so that all the parts fit together.|A coherent essay leads the reader from one point to the next.|logical,consistent,orderly|Latin 'co-' (together) + 'haerere' (to stick): the ideas stick together.
advocate|verb|To support an idea or plan openly and argue for it.|Many scientists advocate a gradual move away from coal.|support,champion,recommend|Latin 'ad' (to) + 'vocare' (to call): someone called in to speak for a cause.
contradict|verb|To say or show the opposite of something else.|The new results contradict everything we published last year.|dispute,oppose,counter|Latin 'contra' (against) + 'dicere' (to say): to speak against.
ambiguous|adjective|Having more than one possible meaning, so it is unclear.|The question was ambiguous, so students answered it in two different ways.|unclear,equivocal|Latin 'ambi-' (both ways) + 'agere' (to drive): the meaning can be driven either way.
comprehensive|adjective|Including everything, or almost everything, that is needed.|The report gives a comprehensive account of housing costs in all fifty states.|complete,thorough,exhaustive|From Latin 'comprehendere', to grasp fully: it gets its arms around the whole subject.
plausible|adjective|Seeming reasonable and likely to be true.|A power cut is a plausible explanation for the missing data.|believable,credible,reasonable|From Latin 'plaudere', to clap: it once meant worth applauding.
derive|verb|To get something from a particular source.|Many people derive great comfort from daily routines.|obtain,gain,draw|Latin 'de' (from) + 'rivus' (stream): to draw water off from a stream.
attribute|verb|To say that something is caused or created by a particular thing or person.|Doctors attribute the rise in back pain to long hours at a desk.|ascribe,credit,assign|From Latin 'tribuere', to assign, as in 'contribute' and 'distribute'.
subsequent|adjective|Happening or coming after something else.|The first trial failed, but subsequent tests were more successful.|later,following,succeeding|Latin 'sub' (close after) + 'sequi' (to follow): think of a sequel.
prevalent|adjective|Existing or happening often in a particular place or group.|Asthma is more prevalent in cities with heavy traffic.|widespread,common,rife|From Latin 'praevalere', to be stronger: what prevails is what you see everywhere.
undermine|verb|To make something gradually weaker or less effective.|Small errors in the data can undermine an otherwise strong argument.|weaken,erode,sabotage|Attackers once dug mines under castle walls until the walls fell.
facilitate|verb|To make an action or process easier.|Clear headings facilitate quick reading of a long document.|ease,aid,assist|From Latin 'facilis', easy.
inherent|adjective|Existing in something as a natural and permanent part of it.|Every surgical procedure carries some inherent risk.|intrinsic,innate,built-in|Latin 'in-' + 'haerere' (to stick): it is stuck inside and cannot be removed.
constraint|noun|Something that limits what you can do.|Time was the main constraint on the project, not money.|limitation,restriction,limit|From Latin 'stringere', to draw tight, like a string pulled around your plans.
empirical|adjective|Based on observation or experiment, not only on theory.|There is little empirical support for the idea that sugar makes children hyperactive.|observed,experimental,evidence-based|From Greek 'empeiria', experience: go and see for yourself.
correlation|noun|A link between two things that tend to change together.|Researchers found a correlation between exercise and better sleep.|association,relationship,connection|Co-relation: two things that relate to each other. It does not prove that one causes the other.
discrepancy|noun|A difference between two things that should match.|The auditor spotted a discrepancy between the receipts and the final total.|inconsistency,mismatch,disparity|From Latin 'discrepare', to sound out of tune: two notes that should agree but do not.
predominantly|adverb|Mostly or mainly.|The region is predominantly rural, with only two large towns.|mainly,mostly,chiefly|From Latin 'dominari', to rule: one part dominates the rest.
arbitrary|adjective|Based on chance or personal choice instead of reason.|The cut-off age of thirty seems arbitrary and was never explained.|random,unreasoned,capricious|From Latin 'arbiter', a judge: it rests on one person's say-so.
underlying|adjective|Real and basic, but not immediately obvious.|The fever passed, but the underlying cause was never found.|fundamental,basic,root|It lies under the surface, so you have to dig for it.
phenomenon|noun|Something that can be observed, especially something unusual or interesting.|The northern lights are a natural phenomenon caused by particles from the sun.|occurrence,event,happening|From Greek 'phainesthai', to appear: a thing that shows itself. The plural is 'phenomena'.
synthesis|noun|The combining of separate ideas or parts into one whole.|The book is a synthesis of history, biology and economics.|combination,fusion,blend|Greek 'syn' (together) + 'thesis' (a placing): putting together.
paradigm|noun|A typical model or way of thinking that shapes a subject.|Germ theory created a new paradigm for understanding disease.|model,framework,pattern|From Greek 'paradeigma', a pattern or example. The g is silent.
notwithstanding|preposition|In spite of something.|The match went ahead, notwithstanding the heavy rain.|despite,regardless of|Read it literally: the rain is not standing in the way.`),

    pack('exam', 'Advanced exams', 'Harder words of the kind found in GRE-style reading.', 'General', `
prudent|adjective|Careful and sensible, especially when thinking about the future.|It would be prudent to back up your files before updating the laptop.|wise,sensible,judicious|A shortened relative of 'provident', from Latin for 'foreseeing'.
anomaly|noun|Something that does not fit the usual pattern.|One warm day in January is an anomaly, not a trend.|irregularity,oddity,aberration|From Greek 'anomalos', uneven: the bump on a flat line.
refute|verb|To prove that a statement or idea is wrong.|She used flight records to refute the claim that he was in Paris that day.|disprove,rebut,discredit|From Latin 'refutare', to drive back: evidence pushes the claim away.
corroborate|verb|To support a statement or theory with extra evidence.|Two neighbors were able to corroborate his story about the noise.|confirm,verify,substantiate|From Latin 'robur', strength, as in 'robust': evidence makes the story stronger.
tenuous|adjective|Very weak or slight, and easily shown to be doubtful.|The link between the two crimes is tenuous at best.|flimsy,shaky,slight|From Latin 'tenuis', thin: a connection as thin as a thread.
propensity|noun|A natural tendency to behave in a particular way.|He has a propensity to talk loudly when he is nervous.|tendency,inclination,predisposition|From Latin 'pendere', to hang: you naturally lean that way.
innocuous|adjective|Not harmful or likely to offend anyone.|What began as an innocuous question about dinner turned into an argument.|harmless,inoffensive,safe|Latin 'in-' (not) + 'nocere' (to harm), the same root as 'innocent'.
audacious|adjective|Willing to take surprising or shocking risks.|The thieves carried out an audacious robbery in the middle of a parade.|daring,bold,fearless|From Latin 'audere', to dare.
disparate|adjective|So different that comparison or connection is difficult.|The festival brings together disparate styles, from folk to techno.|dissimilar,contrasting,unlike|From Latin 'disparare', to separate: things that sit far apart.
opaque|adjective|Difficult to understand, or impossible to see through.|The contract was written in such opaque language that we hired a lawyer.|obscure,unclear,impenetrable|From Latin 'opacus', shaded or dark: no light gets through.
spurious|adjective|False, though it may look real or reasonable.|The advert made spurious claims about curing baldness overnight.|bogus,false,specious|From Latin 'spurius', illegitimate: the claim has no honest parent.
capricious|adjective|Changing suddenly and without a good reason.|The capricious weather gave us sun, hail and fog before lunch.|fickle,unpredictable,erratic|It comes from 'caprice', a sudden whim.
pedantic|adjective|Too concerned with small rules and details.|It seemed pedantic to correct the grammar in a birthday card.|nitpicking,hairsplitting,fussy|A 'pedant' was once simply a schoolteacher. Picture a red pen that never rests.
vindicate|verb|To show that someone was right or not guilty after all.|She hoped the new evidence would vindicate her brother.|exonerate,clear,absolve|From Latin 'vindicare', to lay claim to or set free: your good name is claimed back.
placate|verb|To make an angry person calmer, often by giving them something.|The airline offered free meals to placate the stranded passengers.|appease,pacify,mollify|From Latin 'placare', to calm, related to 'placid'.
ostentatious|adjective|Designed to impress people by showing off wealth or importance.|He parked his ostentatious gold car right outside the food bank.|showy,flashy,pretentious|From Latin 'ostendere', to show: it is all for show.
equivocal|adjective|Unclear on purpose or by nature, with two possible readings.|The minister gave an equivocal answer that pleased neither side.|ambiguous,evasive,noncommittal|Latin 'aequus' (equal) + 'vox' (voice): two voices speak equally loudly.
anachronism|noun|Something placed in a time where it does not belong.|The wristwatch on the Roman soldier was an obvious anachronism.|chronological error,misdating|Greek 'ana-' (against) + 'chronos' (time): it goes against the clock.
impetuous|adjective|Acting quickly and with force, before thinking.|In an impetuous moment, he resigned by text message.|rash,hasty,reckless|It shares its source with 'impetus': rushing force with no brakes.
venerate|verb|To feel or show deep respect for someone or something.|Many musicians venerate Bach as the greatest composer of all.|revere,honor,esteem|From Latin 'venerari', to worship. A 'venerable' person deserves this respect.
credulous|adjective|Too ready to believe what you are told.|Only the most credulous buyer would accept that the watch was free.|gullible,trusting,naive|From Latin 'credere', to believe, as in 'credit' and 'creed'.
loquacious|adjective|Fond of talking, often a great deal.|Our loquacious taxi driver told us his life story before the second traffic light.|talkative,chatty,garrulous|From Latin 'loqui', to speak, as in 'eloquent'.
belie|verb|To give a false idea of something, or show it to be untrue.|Her calm voice seemed to belie the panic she felt inside.|misrepresent,disguise,contradict|Look inside: there is a 'lie' in it.
abstruse|adjective|Hard to understand because it is very deep or complicated.|His lecture on number theory was too abstruse for the general public.|obscure,arcane,recondite|From Latin 'abstrudere', to push away: the meaning has been hidden from view.
assuage|verb|To make an unpleasant feeling less strong.|Nothing the pilot said could assuage her fear of flying.|ease,soothe,relieve|From Latin 'suavis', sweet: you sweeten the pain a little.
parsimonious|adjective|Extremely unwilling to spend money or use resources.|The parsimonious landlord refused to replace a single light bulb.|stingy,miserly,tight-fisted|From Latin 'parcere', to spare: he can spare nothing.
intransigent|adjective|Refusing to change an opinion or agree to any deal.|Talks collapsed because both sides remained intransigent.|uncompromising,inflexible,obstinate|Latin 'in-' (not) + 'transigere' (to come to an agreement): no transaction is possible.
enervate|verb|To take away someone's strength or energy.|Long hours in the humid greenhouse can enervate even the fittest gardener.|weaken,exhaust,sap|It looks like 'energize' but means the reverse. Latin 'e-' (out) + 'nervus' (sinew): sinews removed.
desultory|adjective|Moving from one thing to another without a plan or real interest.|After a desultory chat about the weather, they went back to their phones.|aimless,haphazard,half-hearted|A Roman 'desultor' was a circus rider who leapt from horse to horse.
inchoate|adjective|Just beginning, and so not yet fully formed.|She had only an inchoate plan for the novel, but the first line was perfect.|undeveloped,rudimentary,embryonic|From Latin 'inchoare', to begin: started, not shaped.`),

    pack('work', 'Work and communication', 'Clear, confident words for meetings, messages and teamwork.', 'Work & Craft', `
prioritize|verb|To decide which things matter most and deal with them first.|With only two days left, we must prioritize the login bug.|rank,put first|From Latin 'prior', earlier or first.
clarify|verb|To make something easier to understand by explaining it more fully.|Could you clarify what you mean by 'soon'?|explain,elucidate,spell out|From Latin 'clarus', clear.
feasible|adjective|Possible to do with the time, money and skills available.|Launching in March is feasible if we hire one more developer.|achievable,workable,practicable|From French 'faire', to do: it can be done.
collaborate|verb|To work with other people to produce something.|Our two teams will collaborate on the new training guide.|cooperate,team up,join forces|Latin 'col-' (together) + 'laborare' (to work): to labor together.
constructive|adjective|Useful and meant to help someone improve.|Her constructive comments made the second draft much stronger.|helpful,useful,productive|From Latin 'struere', to build: it builds you up, not down.
delegate|verb|To give part of your work or authority to someone else.|Good managers delegate tasks instead of doing everything themselves.|assign,entrust,hand over|From Latin 'legare', to send with a mission: you send the job to someone you trust.
articulate|verb|To express an idea or feeling clearly in words.|He struggled to articulate why the design felt wrong.|express,voice,put into words|From Latin 'articulus', a small joint: speech divided into clear, connected parts.
proactive|adjective|Acting early to shape events or prevent problems, not just reacting.|A proactive engineer replaced the worn part before it failed.|forward-looking,enterprising,anticipatory|'Pro-' (ahead) + 'active': you act ahead of time.
accountable|adjective|Expected to explain your actions and accept responsibility for the results.|Each team lead is accountable for their own budget.|responsible,answerable,liable|You must be able to give an account of what you did.
assertive|adjective|Stating your views and needs with confidence, without being aggressive.|An assertive reply can be as short as 'I cannot take this on today'.|confident,self-assured,firm|From Latin 'asserere', to claim: you lay claim to your place in the room.
consensus|noun|General agreement among the members of a group.|After an hour of debate, the board reached a consensus on pricing.|agreement,accord,unanimity|Latin 'con-' (together) + 'sentire' (to feel): feeling the same way.
negotiate|verb|To discuss something with others in order to reach an agreement.|She managed to negotiate a four-day week with her employer.|bargain,discuss terms,hammer out|Latin 'neg-' (not) + 'otium' (leisure): it is business, not leisure.
tactful|adjective|Careful not to say or do anything that might hurt someone's feelings.|He found a tactful way to tell the client that the logo looked dated.|diplomatic,considerate,discreet|From Latin 'tactus', touch: handling people with a light touch.
transparent|adjective|Open and honest, with nothing important hidden.|The company was transparent about why it had raised its prices.|open,candid,clear|Latin 'trans' (through) + 'parere' (to appear): you can see right through.
streamline|verb|To make a process simpler and more efficient.|We cut three approval steps to streamline the hiring process.|simplify,optimize,rationalize|Think of a fast train shaped so that air streams past it.
compromise|noun|An agreement in which each side gives up part of what it wanted.|Working from home three days a week was a fair compromise.|middle ground,settlement,trade-off|Latin 'com-' (together) + 'promittere' (to promise): both sides promise to give a little.
diligent|adjective|Working hard with steady care and attention.|Thanks to a diligent editor, the manual has no spelling mistakes.|hard-working,conscientious,industrious|From Latin 'diligere', to value highly: you take care over what you value.
contingency|noun|Something that might happen later, and that you should plan for.|We rented a tent as a contingency in case it rained at the launch.|eventuality,possibility,backup|From Latin 'contingere', to befall: the 'what if' in your plan.
rapport|noun|A friendly relationship in which people understand each other well.|The nurse quickly built a rapport with her nervous patient.|understanding,affinity,bond|Borrowed from French, so the final t is silent.
viable|adjective|Able to work successfully or survive.|The cafe needs sixty customers a day to stay viable.|sustainable,workable,practical|From French 'vie', life: the plan can live.
escalate|verb|To become more serious, or to pass a problem to someone senior.|If the server fails again, please escalate the issue to the on-call engineer.|intensify,step up,heighten|Think of an escalator: the problem moves up a floor.
defer|verb|To arrange for something to happen later than planned.|They agreed to defer the decision until the new director arrives.|postpone,delay,put off|From Latin 'differre', to carry apart: you carry it away to a later date.
scrutinize|verb|To examine something very carefully, looking for faults.|Investors will scrutinize every number in this forecast.|inspect,examine,study|From Latin 'scrutari', to search closely.
stakeholder|noun|A person or group affected by a project or interested in its success.|Every stakeholder, from residents to the bus company, was asked for an opinion.|interested party,affected party|Someone who has something at stake.
autonomy|noun|The freedom to make your own decisions and govern yourself.|Remote staff often enjoy more autonomy over their working day.|independence,self-rule,freedom|Greek 'autos' (self) + 'nomos' (law): you set your own laws.
reiterate|verb|To say something again, usually to make it clear or strong.|Let me reiterate that no jobs are at risk.|repeat,restate,stress|From Latin 'iterum', again, as in the 'iterations' of a design.
expedite|verb|To make something happen faster.|Paying the extra fee will expedite your passport application.|speed up,accelerate,hasten|Latin 'ex-' (out) + 'pes' (foot): to free the feet. 'Impede' is the opposite.
mediate|verb|To help two sides in a dispute reach an agreement.|A retired judge was asked to mediate between the union and the owners.|arbitrate,intervene,conciliate|From Latin 'medius', middle: you stand in the middle.
benchmark|noun|A standard against which other things can be measured.|Their two-hour reply time has become the benchmark for customer support.|standard,yardstick,reference point|Surveyors cut a mark in stone as a fixed point for measuring heights.
liaise|verb|To keep in contact with another group and share information.|You will liaise with the printers to make sure the posters arrive on time.|communicate,coordinate,link up|From 'liaison', French for a binding or link. Mind the spelling: an i on both sides of the a.`),

    pack('reading', 'Books and ideas', 'Literary words that make novels, poems and reviews richer.', 'Literature', `
vivid|adjective|So clear, bright or detailed that it feels real.|I still have a vivid memory of my first day at school.|striking,graphic,lifelike|From Latin 'vivus', alive: the picture is living.
irony|noun|A situation, or use of words, where the reality is opposite to what seems expected.|The irony is that the fire station burned down.|paradox,incongruity|From Greek 'eironeia', pretended ignorance: saying less than you know.
protagonist|noun|The main character in a story, film or play.|The protagonist is a shy clerk who dreams of crossing the desert.|main character,hero,lead|Greek 'protos' (first) + 'agonistes' (contender or actor): the first actor on stage.
melancholy|noun|A deep, quiet sadness that lasts for some time.|A gentle melancholy settled over the house once the children had moved out.|sadness,sorrow,gloom|Greek 'melas' (black) + 'chole' (bile): ancient doctors blamed the mood on black bile.
solitude|noun|The state of being alone, often in a peaceful way.|She rented a cabin for a month of solitude and wrote her best poems there.|seclusion,isolation,aloneness|From Latin 'solus', alone, as in 'solo'.
evocative|adjective|Bringing strong memories, feelings or images to mind.|The novel opens with an evocative description of a harbour at dawn.|suggestive,moving,redolent|Latin 'e-' (out) + 'vocare' (to call): it calls feelings out of you.
ominous|adjective|Suggesting that something bad is going to happen.|An ominous silence fell over the village as the drums stopped.|threatening,menacing,sinister|It comes from 'omen', and here the sign is a bad one.
epiphany|noun|A sudden moment when you understand something important.|Halfway through the washing-up he had an epiphany about how the story should end.|revelation,realization,insight|From Greek 'epiphaneia', an appearing: the truth suddenly shows itself.
solace|noun|Comfort in a time of sadness or worry.|After the funeral, she found solace in her garden.|comfort,consolation,relief|From Latin 'solari', to comfort, the same source as 'console'.
bleak|adjective|Cold, empty and without hope or cheer.|The film paints a bleak picture of life after the war.|grim,dismal,gloomy|It once meant 'pale'. Picture a landscape with all its color drained away.
pensive|adjective|Quietly deep in thought, often about something sad or serious.|He sat by the window with a pensive look, the letter still unopened.|thoughtful,reflective,contemplative|From Latin 'pensare', to weigh: you are weighing something in your mind.
yearn|verb|To want something very much, especially something hard to have.|The sailors yearn for home as winter closes in.|long,ache,pine|From Old English 'giernan', to desire. Hear the long, aching vowel as you say it.
motif|noun|An image, idea or pattern that keeps returning in a work.|Broken mirrors are a recurring motif in the novel.|theme,pattern,device|A French relative of 'motive': the idea that keeps the work moving.
allegory|noun|A story whose characters and events stand for deeper ideas.|The tale of the greedy pigs is an allegory about political power.|parable,fable,extended metaphor|From Greek 'allos', other: the story is really speaking about something else.
desolate|adjective|Empty, lonely and without signs of life.|Their car broke down on a desolate road, fifty miles from the nearest house.|deserted,barren,uninhabited|From Latin 'solus', alone: a place left completely alone.
omniscient|adjective|Knowing everything.|The omniscient narrator tells us what every guest at the table is secretly thinking.|all-knowing,all-seeing|Latin 'omnis' (all) + 'scire' (to know).
lament|verb|To express deep sadness or regret about something.|Older residents lament the loss of the village bakery.|mourn,bewail,grieve|From Latin 'lamentum', a wailing: grief you can hear.
enthrall|verb|To hold someone's complete attention by being fascinating.|Her ghost stories could enthrall a room full of restless teenagers.|captivate,fascinate,spellbind|A 'thrall' was a slave: the story has you in its power.
forlorn|adjective|Sad, lonely and seemingly abandoned.|A forlorn teddy bear lay in the rain beside the empty swings.|abandoned,wretched,woebegone|An old relative of 'lose': someone forlorn looks utterly lost.
hubris|noun|Too much pride, which often leads to a person's downfall.|Blinded by hubris, the king ignored every warning and marched to defeat.|arrogance,conceit,overconfidence|A Greek word for insolent pride, the kind the gods of tragedy loved to punish.
ethereal|adjective|Very light and delicate, as if not of this world.|The choir's ethereal voices seemed to float above the candles.|airy,heavenly,unearthly|From 'ether', which the Greeks thought of as the pure upper air.
archetype|noun|An original model, or a very typical example copied by many others.|The wise old mentor is an archetype found in stories all over the world.|prototype,model,classic example|Greek 'arche-' (first) + 'typos' (stamp or model): the stamp that makes the copies.
reverie|noun|A state of pleasant daydreaming.|The doorbell pulled her out of a reverie about the sea.|daydream,trance,musing|From French, linked to 'rêver', to dream.
labyrinth|noun|A confusing network of paths in which it is easy to get lost.|The old town is a labyrinth of alleys and hidden courtyards.|maze,warren,tangle|In Greek myth, it was the maze built to hold the Minotaur.
macabre|adjective|Disturbing because it deals with death or injury.|The museum has a macabre collection of poison bottles and death masks.|gruesome,grisly,ghoulish|Remember the 'danse macabre', medieval pictures of skeletons leading people in a dance.
languid|adjective|Slow and relaxed, with little energy or effort.|He raised a languid hand to wave away the flies.|unhurried,listless,lazy|From Latin 'languere', to be faint or weak, as in 'languish'.
soliloquy|noun|A speech in a play where a character thinks aloud, alone on stage.|In her final soliloquy, the queen admits that she planned the murder.|monologue,solo speech|Latin 'solus' (alone) + 'loqui' (to speak): speaking alone.
verdant|adjective|Green with fresh grass or healthy plants.|After weeks of rain, the valley was verdant and full of birdsong.|lush,leafy,grassy|Think of French 'vert', green. Spanish 'verde' is a cousin.
elegy|noun|A sad poem or song, especially one for a dead person.|He read an elegy for his grandfather at the graveside.|lament,dirge,requiem|From Greek 'elegos', a mournful song. Do not mix it up with a 'eulogy', a speech of praise.
halcyon|adjective|Happy, calm and peaceful, usually describing a time in the past.|They often spoke of the halcyon summers before the war.|peaceful,carefree,golden|In Greek legend the halcyon, a kingfisher, calmed the winter sea while it nested.`)
  ];

  // ---- Roots: only words whose family is well established -----------------
  const ROOTS = rows(`
bene|good, well|benefit,beneficial,benevolent,benefactor,benediction
mal|bad, badly|malicious,malevolent,malfunction,malnutrition,malady
spec, spic|to look, see|perspicacious,inspect,spectacle,conspicuous,perspective,retrospect
luc, lumin|light|lucid,elucidate,luminous,translucent,illuminate
loqu, locut|to speak|eloquent,loquacious,soliloquy,colloquial,elocution
dic, dict|to say|contradict,predict,dictate,verdict,benediction
voc, vok|voice, to call|advocate,evocative,equivocal,vocation,provoke,revoke
ver|true|veracity,verify,verdict,veritable,aver
vor|to eat greedily|voracious,devour,carnivore,herbivore,omnivore
omni|all|omniscient,omnipotent,omnipresent,omnivore
sci|to know|omniscient,prescient,science,conscience,conscious
cogn, gno|to know|cognizant,recognize,cognition,incognito,diagnosis
ambi|both, around|ambiguous,ambivalent,ambidextrous,ambient
equ|equal, even|equanimity,equivocal,equation,equilibrium,adequate
anim|mind, spirit, life|magnanimous,equanimity,unanimous,animate,animosity
magn|great|magnanimous,magnify,magnitude,magnificent
ten, tain|to hold|tenacious,retain,contain,tenant,tenure
fort|strong|fortitude,fortify,fortress,comfort,effort
val|strong, worth|ambivalent,prevalent,valid,valiant,equivalent
viv, vit|life, to live|vivid,viable,vivacious,revive,survive,vital
sol|alone|solitude,soliloquy,desolate,solitary,solo,sole
cred|to believe|credulous,credible,incredible,credit,credentials
fac, fic, feas|to make, do|feasible,facilitate,prolific,factory,efficient,benefit
fer|to carry, bring|infer,defer,transfer,refer,confer,fertile
her, hes|to stick|coherent,inherent,adhere,cohesion,hesitate
sens, sent|to feel|consensus,consent,dissent,sentiment,resent
sequ, secut|to follow|subsequent,consequently,sequence,sequel,consecutive
strain, strict|to draw tight|constraint,restrain,restrict,stringent,strict
vert, vers|to turn|versatile,convert,divert,reverse,controversy
rupt|to break|abrupt,interrupt,disrupt,erupt,rupture,bankrupt
cis, cid|to cut|concise,incisive,precise,incision,decide
mit, mis|to send|compromise,submit,transmit,dismiss,emission
scrib, script|to write|describe,prescribe,inscribe,manuscript,transcript
clar|clear|clarify,clarity,declare,clarion
plac|to please, calm|placate,placid,implacable,complacent,placebo
noc, nox|harm|innocuous,innocent,noxious,obnoxious
nasc, nat|to be born|nascent,innate,native,nature,renaissance
greg|flock, group|gregarious,congregate,segregate,aggregate,egregious
trans|across, through|transient,transparent,translucent,transfer,transmit,transport
co, con, com|together, with|collaborate,consensus,compromise,coherent,correlation
in, im|not|inevitable,innocuous,intransigent,ineffable,incredible,impartial
pan|all|panacea,pandemic,panorama,pantheon
para|beside, beyond|paradox,paradigm,paraphrase,parallel,paragraph
syn, sym|together, with|synthesis,sympathy,synchronize,symphony,syntax
thes|to place, put|synthesis,hypothesis,thesis,antithesis,parenthesis
path|feeling, suffering|empathy,sympathy,apathy,pathos,antipathy
chron|time|anachronism,chronic,chronological,chronicle,synchronize
phan, phen|to show, appear|epiphany,phenomenon,phantom,diaphanous,fantasy
auto|self|autonomy,autobiography,autograph,automatic
arch|first, chief, rule|archetype,architect,monarch,hierarchy,anarchy
pre|before|prevalent,prescient,predict,precede,prejudice
sub|under, close after|subsequent,substantial,submerge,submarine,subordinate
prot|first|protagonist,prototype,protocol,proton
nom|law, system|autonomy,economy,astronomy,gastronomy
sign|sign, mark|significant,signal,signature,signify,designate
struct|to build|constructive,structure,construct,destruction,infrastructure
pend, pens|to hang, weigh|pensive,propensity,depend,suspend,pendant,expense
prehend, prehens|to seize, grasp|apprehensive,comprehensive,comprehend,apprehend
ped|foot|expedite,impede,pedal,pedestrian
tact, ting|to touch|tactful,contingency,contact,intact,tactile
vag|to wander|vague,vagabond,vagrant,extravagant
pel, puls|to push, drive|impulsive,compel,expel,propel,repulse
verb|word|verbose,verbal,verbatim,proverb
-tude|state or quality|solitude,fortitude,magnitude,gratitude,altitude`
  ).map(([r, meaning, words]) => ({ root: r, meaning, words: list(words) }));

  // ---- Words people often mix up ------------------------------------------
  const CONFUSABLES = rows(`
affect,effect|Affect is usually the verb: rain affects the harvest. Effect is usually the noun: rain has an effect.
imply,infer|Speakers imply something by hinting at it. Listeners infer it by working it out.
ambiguous,ambivalent|A sentence with two meanings is ambiguous. A person with mixed feelings is ambivalent.
credible,credulous|Credible describes something you can believe. Credulous describes a person who believes too easily.
considerate,considerable|Considerate means thoughtful towards others. Considerable means large.
subsequent,consequent|Subsequent just means later. Consequent means happening as a result.
discreet,discrete|Discreet means careful not to attract attention or reveal secrets. Discrete means separate; the t keeps the two e's apart.
complement,compliment|A complement completes something, and is spelled with an e, like 'complete'. A compliment is a kind remark, with an i, as in 'I like it'.
principal,principle|Principal means main, or the head of a school. A principle is a rule or belief.
elicit,illicit|Elicit is a verb: to draw out a reply. Illicit is an adjective: not legal or not allowed.
eminent,imminent|An eminent person is famous and respected. An imminent event is about to happen.
stationary,stationery|Stationary means not moving. Stationery is paper and envelopes; remember e for envelope.
precede,proceed|Precede means to come before. Proceed means to go ahead.
adverse,averse|Adverse describes harmful conditions, such as adverse weather. Averse describes a person who dislikes something, as in 'averse to risk'.
allusion,illusion|An allusion is an indirect reference. An illusion is a false appearance or belief.
disinterested,uninterested|In careful use, a disinterested judge has nothing to gain and is fair. An uninterested one is bored.
economic,economical|Economic relates to the economy. Economical means not wasteful.
historic,historical|Historic means important in history. Historical simply means connected with the past.
farther,further|Farther is best kept for physical distance. Further works for distance too, but also means more or additional.
fewer,less|Use fewer for things you can count, such as fewer cars. Use less for amounts, such as less traffic.
flaunt,flout|To flaunt is to show off. To flout is to break a rule openly.
loose,lose|Loose, which rhymes with goose, means not tight. Lose means to misplace something or fail to win.
lay,lie|You lay something down, so lay needs an object. You lie down yourself; confusingly, the past tense of lie is lay.
emigrate,immigrate|You emigrate from a country when you leave it. You immigrate to a country when you arrive to live there.
continual,continuous|Continual means happening again and again, with breaks. Continuous means going on without a break.
assure,ensure,insure|You assure a person to remove doubt. You ensure that something happens, and you insure a car against loss.
fortuitous,fortunate|Fortuitous means happening by chance. Fortunate means lucky; not every chance event is a happy one.
ingenious,ingenuous|Ingenious means clever and inventive. Ingenuous means innocent and trusting.
prescribe,proscribe|A doctor prescribes medicine. A law proscribes something by forbidding it.
tortuous,torturous|A tortuous road is full of twists. A torturous experience is full of pain, like torture.
moral,morale|Moral concerns right and wrong, or the lesson of a story. Morale is the confidence and mood of a group.
personal,personnel|Personal means private or belonging to one person. Personnel are the staff of an organization.
accept,except|Accept means to take or agree to something. Except means not including.
advice,advise|Advice, with a c, is the noun. Advise, with an s that sounds like z, is the verb.
cite,sight,site|You cite a source, see a sight and visit a site.
council,counsel|A council is a group that makes decisions. Counsel is advice, or the act of giving it.
defuse,diffuse|Defuse means to make a bomb or a tense moment safe. Diffuse means to spread out, or spread over a wide area.
censor,censure|To censor is to remove material that is not allowed. To censure is to criticize formally and severely.
respectfully,respectively|Respectfully means with respect. Respectively means in the order already mentioned.
empathy,sympathy|Empathy is understanding and sharing another person's feelings. Sympathy is feeling sorry for them.
abstruse,obtuse|An abstruse idea is hard to understand. An obtuse person is slow to understand.
enervate,energize|They sound related but are opposites. Enervate drains strength; energize adds it.
elegy,eulogy|An elegy is a mournful poem or song. A eulogy is a speech praising someone, often at a funeral.
sanguine,sanguinary|Sanguine means cheerfully optimistic. Sanguinary means bloody; both come from the Latin for blood.
simple,simplistic|Simple means easy or plain. Simplistic is a criticism: it treats a complex issue as easier than it is.`
  ).map(([words, note]) => ({ words: list(words), note }));

  // ---- Lookups ------------------------------------------------------------
  const packIndex = new Map();
  PACKS.forEach(p => p.words.forEach(w => packIndex.set(key(w.word), { ...w, packId: p.id, category: p.category })));

  function indexByWord(entries) {
    const map = new Map();
    entries.forEach(e => e.words.forEach(w => map.set(key(w), (map.get(key(w)) || []).concat(e))));
    return map;
  }
  const rootIndex = indexByWord(ROOTS);
  const confusableIndex = indexByWord(CONFUSABLES);

  const rootsFor = word => (rootIndex.get(key(word)) || []).slice();
  const confusablesFor = word => (confusableIndex.get(key(word)) || []).slice();
  function findPackWord(word) {
    const w = packIndex.get(key(word));
    return w ? { ...w, synonyms: w.synonyms.slice() } : null;
  }

  return { PACKS, ROOTS, CONFUSABLES, rootsFor, confusablesFor, findPackWord };
});
