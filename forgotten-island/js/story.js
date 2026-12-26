// story.js — narrative content: opening cinematic, dialogues, recordings,
// chapter intros, quest chain (CHAPTERS 1–10 from the design doc) and the
// three endings. The engine in main.js simply walks QUESTS in order.
export const INTRO = [
  { speaker:'', text:'Pacific Ocean — 2045. The cargo ship AURORA is fighting a storm that came from nowhere.' },
  { speaker:'', text:'Engines dead. Crew panicking. Then something enormous struck the hull from below…' },
  { speaker:'ALEX', text:'BOOOOM!  …water… I can’t— hold on—!' },
  { speaker:'', text:'Everything went black.' },
  { speaker:'', text:'He woke on warm sand, beside the broken pieces of his ship. No crew. No voices.' },
  { speaker:'', text:'Only the ocean, the trees, the birds — and strange sounds coming from the jungle.' },
  { speaker:'SYSTEM', text:'You are alone. Survive.' },
];
export const CHAPTER_TITLES = [
  'CHAPTER ONE — LEARNING TO SURVIVE',
  'CHAPTER TWO — THE MYSTERIOUS SURVIVORS',
  'CHAPTER THREE — THE DARK FOREST',
  'CHAPTER FOUR — FINDING SARAH',
  'CHAPTER FIVE — THE LOST CIVILIZATION',
  'CHAPTER SIX — THE GREAT STORM',
  'CHAPTER SEVEN — THE TRUTH',
  'CHAPTER EIGHT — THE FINAL BATTLE',
  'THE ENDING — YOUR CHOICE',
];
export const DIALOGUES = {
  notebook: [
    { speaker:'NOTEBOOK', text:'“If anyone finds this, leave this island immediately. Something is living beneath it.”' },
    { speaker:'ALEX', text:'…Who wrote this? And what is beneath this island?' },
  ],
  radioFirst: [
    { speaker:'UNKNOWN VOICE', text:'Hello… can anybody hear me?' },
    { speaker:'ALEX', text:'Yes! I can hear you! Who are you?' },
    { speaker:'SARAH', text:'My name is Sarah. I’m trapped on this island. Please… find me. I’m at the old research station, north-east, below the mountain.' },
    { speaker:'ALEX', text:'Hold on, Sarah. I’m coming. —signal lost—' },
  ],
  sarahFound: [
    { speaker:'ALEX', text:'Sarah? The radio— you’re really here.' },
    { speaker:'SARAH', text:'You heard me. God. Another human voice… My team found a cave under the mountain. An organism. It… changed everything after the accident.' },
    { speaker:'SARAH', text:'Most of my team disappeared. I hid here. Alex — there’s a rescue signal tower on the northern mountain. If we repair it, someone might find us.' },
    { speaker:'ALEX', text:'Then we repair it. Together.' },
    { speaker:'SYSTEM', text:'Sarah joins you. She fights beside you and helps scavenge.' },
  ],
  ancientMap: [
    { speaker:'SARAH', text:'These symbols… a civilisation, thousands of years old. They worshipped something called THE HEART OF THE ISLAND.' },
    { speaker:'ALEX', text:'A living energy source beneath the island — and they built structures to contain it.' },
    { speaker:'SARAH', text:'Project Eclipse woke it up. The map shows three sealed locations. Each holds a Heart Crystal. We’ll need all three.' },
  ],
  towerDone: [
    { speaker:'ALEX', text:'Tower repaired. Sarah, send the signal—' },
    { speaker:'SARAH', text:'Wait. The sky. Alex, look at the sky—' },
  ],
  stormStart: [
    { speaker:'SYSTEM', text:'THE GREAT STORM HITS. Survive the night. Keep the fire burning. Protect Sarah.' },
  ],
  stormEnd: [
    { speaker:'SARAH', text:'It’s… over? The rain stopped. Alex — the ground. That blue light, coming from under the island—' },
    { speaker:'ALEX', text:'The Heart Chamber entrance has opened. Whatever is down there… it knows we’re here.' },
  ],
  bunker: [
    { speaker:'SYSTEM', text:'PROJECT ECLIPSE — underground laboratory. They tried to extract the island’s energy. The machine went unstable.' },
  ],
  sarahLab: [
    { speaker:'SARAH', text:'They weren’t studying the island, Alex. They wanted to control it.' },
    { speaker:'ALEX', text:'Then we shut the machine down. Whatever guards it… we face it together.' },
  ],
  guardianWake: [
    { speaker:'THE GUARDIAN', text:'THOUSANDS OF YEARS I HAVE GUARDED THE HEART. NO MORE.' },
    { speaker:'SARAH', text:'Alex! Its shield is fed by the four pylons — destroy them first!' },
  ],
  guardianDown: [
    { speaker:'ALEX', text:'It’s down… The Heart Chamber. The control system. Now I choose.' },
  ],
};
export const RECORDINGS = [
  { title:'SCIENTIST RECORDING 01', lines:[
    '“We made a terrible mistake. The island is not what we thought it was.”',
    '“Something has been here for thousands of years. We woke it up.”',
    '— screaming, static —' ]},
  { title:'PROJECT DIRECTOR — FINAL LOG', lines:[
    '“We believed we could control nature. We were wrong.”',
    '“The island is alive. And now it knows we are here.”' ]},
  { title:'PROJECT ECLIPSE — INTERNAL MEMO', lines:[
    '“Extraction must continue. The energy rewrites nearby organisms — aggressively.”',
    '“Phase 2 subjects contained. Mostly.”' ]},
];
export const ENDINGS = {
  escape: {
    title:'ENDING 1 — ESCAPE', tag:'MISSION COMPLETE: YOU SURVIVED',
    lines:[
      'Alex shuts down the machine. The strange energy fades. The island grows peaceful again.',
      'Hours later a rescue helicopter banks out of the clouds. Sarah grabs his hand as they lift away.',
      'SARAH: “Do you think it’s finally over?”',
      'ALEX: “I hope so.”',
      'Far below, beneath the waves, a small blue light begins glowing again…',
      'TO BE CONTINUED…' ],
  },
  guardian: {
    title:'ENDING 2 — THE GUARDIAN', tag:'ENDING: THE PROTECTOR',
    lines:[
      'Alex turns the machine — not off, but his. The energy heals the island. Creatures calm. Forests bloom.',
      'SARAH: “That’s not rescue, Alex. That’s staying.” She takes the helicopter alone.',
      'Alone on the mountain, Alex looks over his island. He is no longer just a survivor.',
      'He has become its new Guardian.' ],
  },
  sacrifice: {
    title:'ENDING 3 — THE SACRIFICE', tag:'ENDING: THE LAST SURVIVOR',
    lines:[
      'Alex triggers the self-destruct. The facility screams and folds in on itself.',
      'ALEX (radio): “Sarah… get off this island. Don’t look back.”',
      'She escapes as the chamber explodes behind her. The island vanishes in fire.',
      '“SOME SURVIVE. SOME BECOME LEGENDS.”' ],
  },
};

// Quest chain. `target` = world position for the objective beacon/minimap marker.
// `done(G)` is evaluated by the engine each tick + on relevant events.
const V=(x,z,y)=>({x,z,y});
export const QUESTS = [
  { id:'wood',    chapter:0, title:'Gather wood',            hint:'Punch trees, pick up stick piles or chop with anything. (Hold ATTACK near a tree)', target:V(58,92), done:G=>G.stats.gatheredWood>=5 },
  { id:'stone',   chapter:0, title:'Gather stone',           hint:'Stone piles and loose rocks near the beach and hills.', target:V(48,84), done:G=>G.stats.gatheredStone>=5 },
  { id:'eat',     chapter:0, title:'Find food',              hint:'Berries on bushes, mangoes, coconuts. Open Inventory (I) / tap a food to eat it.', target:V(52,88), done:G=>G.flags.ate },
  { id:'drink',   chapter:0, title:'Find fresh water',       hint:'Drink a coconut, or find the river in River Valley and press E at the bank. Rain collectors help later.', target:V(30,45), done:G=>G.flags.drank },
  { id:'axe',     chapter:0, title:'Craft a stone axe',      hint:'Open Crafting (C): 3 wood + 4 stone + 2 fiber (fiber from bushes/grass areas).', target:V(58,100), done:G=>G.inventory.handAxe>0 },
  { id:'fire',    chapter:0, title:'Build a campfire',       hint:'Build menu (B): 4 wood + 5 stone. Cook meat/fish there.', target:V(58,100), done:G=>G.flags.builtFire },
  { id:'shelter', chapter:0, title:'Build a shelter',        hint:'Build menu (B): Lean-to Shelter. Sleeping restores energy.', target:V(58,98), done:G=>G.flags.builtShelter },
  { id:'house',   chapter:1, title:'Explore the forest — find the old house', hint:'West Green Forest. Something was written there…', target:V(-48,18), done:G=>G.flags.notebook },
  { id:'military',chapter:1, title:'Find the abandoned military camp', hint:'East side of the island. Look for tents and a watch platform.', target:V(95,-55), done:G=>G.flags.militaryFound },
  { id:'radio',   chapter:1, title:'Use the military radio', hint:'Inside the radio tent. Someone is broadcasting…', target:V(90,-58), done:G=>G.flags.radioContact },
  { id:'dark',    chapter:2, title:'Search the Dark Forest shrine', hint:'North-west. Take the shrine crystal — beware night predators.', target:V(-98,-52), done:G=>G.flags.shrineCrystal },
  { id:'sarah',   chapter:3, title:'FIND SARAH — research station', hint:'North-east, below the mountain. Follow the beacon.', target:V(38,-98), done:G=>G.flags.sarahFound },
  { id:'scrap',   chapter:3, title:'Gather tower parts',     hint:'Metal scrap + copper wire: shipwreck crates, military base, research station. (Scrap x6, Wire x2)', target:V(95,-55), done:G=>(G.inventory.metalScrap>=6&&G.inventory.wire>=2)||G.flags.towerRepaired },
  { id:'map',     chapter:4, title:'Find the ancient map in the ruins', hint:'West Ancient Ruins. Climb the temple platform.', target:V(-85,25), done:G=>G.flags.ancientMap },
  { id:'seal1',   chapter:4, title:'Activate the Heart Seals (1/3) — Ruins obelisks', hint:'Activate all 3 obelisks in the ruins.', target:V(-85,25), done:G=>G.flags.seals>=3 },
  { id:'tower',   chapter:4, title:'Repair the radio tower', hint:'Northern mountain — needs 6 Metal Scrap + 2 Copper Wire.', target:V(-12,-122), done:G=>G.flags.towerRepaired },
  { id:'storm',   chapter:5, title:'SURVIVE THE GREAT STORM', hint:'Stay near your campfire. Keep Sarah alive. It will pass…', target:null, done:G=>G.flags.stormSurvived },
  { id:'portal',  chapter:6, title:'Enter the Heart Chamber', hint:'South-west volcanic fissure — follow the blue glow.', target:V(-58,72), done:G=>G.flags.enteredHeart },
  { id:'truth',   chapter:6, title:'Find the Project Director’s recording', hint:'Play any terminal recording in the underground laboratory.', target:V(0,-22), done:G=>G.flags.truthHeard },
  { id:'boss',    chapter:7, title:'Defeat THE GUARDIAN', hint:'Destroy the 4 energy pylons to drop its shield, then strike!', target:V(0,-30), done:G=>G.flags.guardianDown },
  { id:'choice',  chapter:8, title:'Face the Heart Machine — choose an ending', hint:'Use the control terminal. ESCAPE / GUARDIAN / SACRIFICE.', target:V(4,-28), done:G=>G.flags.endingChosen },
  { id:'free',    chapter:8, title:'Free roam — survive the island', hint:'The story is complete. Keep building, farming, exploring — the island is yours. (Day counter keeps going.)', target:null, done:G=>false },
];
