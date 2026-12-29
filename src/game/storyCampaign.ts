import type { TimeOfDayMode } from './types';

export interface CampaignMissionDef {
  number: number;
  actNumber: number;
  actTitle: string;
  title: string;
  location: string;
  objective: string;
  briefing: string;
  briefingSpeaker: 'Slimboy' | 'Agovi' | 'Kweku Storm' | 'Naa Dede';
  companionLine?: string;
  debrief: string;
  debriefSpeaker: 'Bruce' | 'Slimboy' | 'Agovi' | 'Kweku Storm';
  spawn: { x: number; z: number };
  enemyCount: number;
  enemyHealth: number;
  bossName?: string;
  timeOfDay: TimeOfDayMode;
  reward: number;
}

export const CAMPAIGN_SAVE_KEY = 'blackstar_homecoming_progress_v1';
export const CAMPAIGN_TITLE = 'BLACKSTAR: HOMECOMING';
export const CAMPAIGN_TAGLINE =
  'A city changed while you were gone. Now it is time to take your home back.';

export const CAMPAIGN_ACTS = [
  {
    number: 1,
    title: 'Home Ground',
    subtitle: 'Return to Accra. Find your people. Learn who took control.',
    missionNumbers: [1, 2, 3, 4, 5],
  },
  {
    number: 2,
    title: 'Coastline Business',
    subtitle: 'Follow the money from the streets to the port and the coast.',
    missionNumbers: [6, 7, 8, 9, 10],
  },
  {
    number: 3,
    title: 'The Long Road',
    subtitle: 'Build allies, uncover the political network and face the cost of loyalty.',
    missionNumbers: [11, 12, 13, 14, 15],
  },
  {
    number: 4,
    title: 'Black Star Rising',
    subtitle: 'The crew returns to Accra for the fight that decides who owns home.',
    missionNumbers: [16, 17, 18, 19, 20],
  },
] as const;

export const CAMPAIGN_CAST = [
  {
    name: 'Bruce',
    role: 'Main character · The returnee',
    description:
      'After years away, Bruce returns to Accra to find his family home under threat and his old neighbourhood controlled by Black Crown. He becomes the heart of the fight to take the city back.',
  },
  {
    name: 'Slimboy',
    role: 'Second-in-command · Playable character',
    description:
      'Slimboy kept the crew alive while Bruce was gone. He is still in the game, still playable, and still essential — but the years apart have left questions between the two friends.',
  },
  {
    name: 'Agovi',
    role: 'Intelligence · Systems specialist',
    description:
      'Patient, tactical and always two steps ahead. Agovi traces Black Crown through its data, money and communications.',
  },
  {
    name: 'Kweku Storm',
    role: 'Enforcer · Crew muscle',
    description:
      'The crew’s loyal powerhouse. Kweku can turn a bad situation around, but his loyalty is tested as the conflict grows.',
  },
  {
    name: 'Naa Dede',
    role: 'Whistle-blower · Key witness',
    description:
      'A records officer who uncovered the staged blackouts and land seizures. What she copied could expose the people protecting Black Crown.',
  },
  {
    name: 'Commander Raxen',
    role: 'Black Crown field commander',
    description:
      'The syndicate’s street-level commander. Raxen is dangerous, but he is not the person signing the orders.',
  },
  {
    name: 'Vortan Kade',
    role: 'Political fixer · Main antagonist',
    description:
      'A powerful political operator who uses contracts, intimidation and manufactured crises to take control of valuable neighbourhoods.',
  },
] as const;

export const CAMPAIGN_MISSIONS: CampaignMissionDef[] = [
  {
    number: 1, actNumber: 1, actTitle: 'Home Ground',
    title: 'Homecoming: The Night of Darkness', location: 'Makola Market, Accra',
    objective: 'Meet the crew, protect Naa Dede and survive the Black Crown ambush.',
    briefing: 'You came back to Accra for family. Black Crown has turned the city into a business plan. Tonight, we protect our people first.',
    briefingSpeaker: 'Slimboy',
    debrief: 'Raxen was only the street muscle. The files point higher — and now they know Bruce is back.',
    debriefSpeaker: 'Slimboy',
    spawn: { x: 0, z: 18 }, enemyCount: 5, enemyHealth: 3, timeOfDay: 'sunset', reward: 800,
  },
  {
    number: 2, actNumber: 1, actTitle: 'Home Ground',
    title: 'Ghosts of Jamestown', location: 'Jamestown, Accra',
    objective: 'Secure the waterfront meeting point before Black Crown reaches the witness.',
    briefing: 'A witness is hiding near the old lighthouse. Get there before Raxen’s replacement closes the net.',
    briefingSpeaker: 'Slimboy',
    companionLine: "I know the old harbour paths. Just don’t disappear on me again, Bruce.",
    debrief: 'The witness confirms the land clearances were planned months before the first blackout.',
    debriefSpeaker: 'Bruce',
    spawn: { x: -28, z: 88 }, enemyCount: 5, enemyHealth: 3, timeOfDay: 'night', reward: 900,
  },
  {
    number: 3, actNumber: 1, actTitle: 'Home Ground',
    title: 'A Debt on Oxford Street', location: 'Osu, Accra',
    objective: 'Break Black Crown’s hold on the Osu collection crew.',
    briefing: 'Black Crown is collecting protection money in daylight. We take their local operation apart and make the street breathe again.',
    briefingSpeaker: 'Agovi',
    companionLine: "I’ve traced the payments. The street crew is just collecting money for people in offices.",
    debrief: 'Their accounts lead to a shell company linked to Kade’s office.',
    debriefSpeaker: 'Agovi',
    spawn: { x: 66, z: 8 }, enemyCount: 6, enemyHealth: 3, timeOfDay: 'night', reward: 950,
  },
  {
    number: 4, actNumber: 1, actTitle: 'Home Ground',
    title: 'Adabraka Won’t Kneel', location: 'Adabraka West, Accra',
    objective: 'Drive the syndicate crew away from a threatened community meeting.',
    briefing: 'They are using fear to force families out. No speeches tonight — keep the people safe and clear the block.',
    briefingSpeaker: 'Kweku Storm',
    companionLine: "These families built this place. Nobody is pushing them out while I’m standing here.",
    debrief: 'The residents are still here. For the first time, people are willing to stand with us.',
    debriefSpeaker: 'Bruce',
    spawn: { x: 34, z: -56 }, enemyCount: 6, enemyHealth: 4, timeOfDay: 'afternoon', reward: 1000,
  },
  {
    number: 5, actNumber: 1, actTitle: 'Home Ground',
    title: 'Ring Road Run', location: 'Adabraka, Accra',
    objective: 'Break the roadblock and clear the crew’s escape route.',
    briefing: 'Black Crown has blocked the road out and sent a team to erase the witness list. Move fast.',
    briefingSpeaker: 'Slimboy',
    companionLine: "Inspector Badu wore the badge like a shield. Tonight we saw who he really works for.",
    debrief: 'We have a route out of the city and a name: the port contractor behind the shipments.',
    debriefSpeaker: 'Bruce',
    spawn: { x: -68, z: -10 }, enemyCount: 6, enemyHealth: 4, bossName: 'Inspector Badu', timeOfDay: 'sunset', reward: 1050,
  },
  {
    number: 6, actNumber: 2, actTitle: 'Coastline Business',
    title: 'Salt in the Wound', location: 'Jamestown Coastal Boulevard, Accra',
    objective: 'Secure the coast road and recover the courier’s evidence.',
    briefing: 'A courier was carrying the original land documents. Black Crown intercepted him near the coast.',
    briefingSpeaker: 'Agovi',
    companionLine: "The original papers are here. This is the first proof that can survive a courtroom.",
    debrief: 'The papers show that the blackouts were timed around private security operations.',
    debriefSpeaker: 'Agovi',
    spawn: { x: 68, z: 67 }, enemyCount: 6, enemyHealth: 4, timeOfDay: 'sunset', reward: 1100,
  },
  {
    number: 7, actNumber: 2, actTitle: 'Coastline Business',
    title: 'Harbour of Broken Promises', location: 'Accra East Freight Corridor',
    objective: 'Clear the contractor’s security team from the freight access road.',
    briefing: 'The port contractor is moving unregistered cargo under cover of the power cuts. We need his records.',
    briefingSpeaker: 'Slimboy',
    companionLine: "A container number is not enough. We need the person who signed for it.",
    debrief: 'A shipment number connects the contractor to Kade’s private security fund.',
    debriefSpeaker: 'Bruce',
    spawn: { x: 96, z: 0 }, enemyCount: 7, enemyHealth: 4, timeOfDay: 'night', reward: 1200,
  },
  {
    number: 8, actNumber: 2, actTitle: 'Coastline Business',
    title: 'The Ridge Contract', location: 'Ridge, Accra',
    objective: 'Take the contract ledger from the syndicate’s security detail.',
    briefing: 'The paperwork is being held near the offices that signed the redevelopment contract. Bring back the ledger.',
    briefingSpeaker: 'Agovi',
    companionLine: "Those signatures are genuine. Kade’s people have been planning this for a long time.",
    debrief: 'The signatures are real. Someone inside government is coordinating the operation.',
    debriefSpeaker: 'Bruce',
    spawn: { x: -68, z: -68 }, enemyCount: 7, enemyHealth: 5, timeOfDay: 'afternoon', reward: 1250,
  },
  {
    number: 9, actNumber: 2, actTitle: 'Coastline Business',
    title: 'The Coastal Switch', location: 'Jamestown Coastal Boulevard, Accra',
    objective: 'Stop the Black Crown crew guarding the emergency power relay.',
    briefing: 'They are preparing another controlled outage. Find the relay crew and stop the next move.',
    briefingSpeaker: 'Kweku Storm',
    companionLine: "That relay feeds more than streetlights. They have been watching every district through it.",
    debrief: 'The relay was being used to hide a second operation: forced removals inland.',
    debriefSpeaker: 'Kweku Storm',
    spawn: { x: 68, z: 67 }, enemyCount: 7, enemyHealth: 5, timeOfDay: 'night', reward: 1300,
  },
  {
    number: 10, actNumber: 2, actTitle: 'Coastline Business',
    title: 'Akwapim Freight', location: 'Northern Accra Freight Corridor',
    objective: 'Secure the freight yard and identify who is paying the guards.',
    briefing: 'The freight trail is the missing link. This time we take the people guarding it, not just their paperwork.',
    briefingSpeaker: 'Slimboy',
    companionLine: "The port captain has a private ledger. I can match every payment to a Black Crown operation.",
    debrief: 'A private account paid every crew involved. The account holder is hidden behind a nominee.',
    debriefSpeaker: 'Bruce',
    spawn: { x: 0, z: 38 }, enemyCount: 7, enemyHealth: 5, bossName: 'Port Captain Lartey', timeOfDay: 'sunset', reward: 1350,
  },
  {
    number: 11, actNumber: 3, actTitle: 'The Long Road',
    title: 'No One Owns the Road', location: 'Ridge Parkway, Accra',
    objective: 'Break through the road crew protecting the next set of records.',
    briefing: 'The records are moving tonight. We have one chance to reach the hand-off point first.',
    briefingSpeaker: 'Kweku Storm',
    companionLine: "We take the road together. I’m not losing another member of this crew.",
    debrief: 'The hand-off list contains the names of people who helped make Bruce’s return dangerous.',
    debriefSpeaker: 'Bruce',
    spawn: { x: 0, z: -96 }, enemyCount: 7, enemyHealth: 6, timeOfDay: 'night', reward: 1400,
  },
  {
    number: 12, actNumber: 3, actTitle: 'The Long Road',
    title: 'Kumasi Calls', location: 'Accra North Trade Link — Kumasi contact',
    objective: 'Secure the meeting point and protect the crew’s new contact.',
    briefing: 'A trader has agreed to testify. Black Crown has sent a team to silence him before he talks.',
    briefingSpeaker: 'Agovi',
    companionLine: "Our Kumasi contact has sent the evidence ahead. This meeting is the only safe hand-off.",
    debrief: 'Our contact is safe. His records connect the city operation to a national network.',
    debriefSpeaker: 'Agovi',
    spawn: { x: 68, z: -68 }, enemyCount: 7, enemyHealth: 6, timeOfDay: 'afternoon', reward: 1450,
  },
  {
    number: 13, actNumber: 3, actTitle: 'The Long Road',
    title: 'The Ashanti Ledger', location: 'Adabraka Commercial Avenue, Accra',
    objective: 'Take control of the depot and recover the missing ledger pages.',
    briefing: 'The ledger was split up to hide the money trail. This depot holds the pages that name the middlemen.',
    briefingSpeaker: 'Slimboy',
    companionLine: "I know two names on that ledger. They were at the table when the first orders were signed.",
    debrief: 'The middlemen are protected by a senior police officer. We need proof, not rumours.',
    debriefSpeaker: 'Bruce',
    spawn: { x: 0, z: 67 }, enemyCount: 7, enemyHealth: 6, timeOfDay: 'sunset', reward: 1500,
  },
  {
    number: 14, actNumber: 3, actTitle: 'The Long Road',
    title: 'A House Divided', location: 'Makola Backstreets, Accra',
    objective: 'Defend the crew’s meeting place from a coordinated attack.',
    briefing: 'Someone gave Black Crown our meeting point. Stay together. Nobody gets left behind.',
    briefingSpeaker: 'Slimboy',
    companionLine: "Someone close to us sold the meeting point. Keep your head, Bruce — we will find the leak.",
    debrief: 'The leak came from inside our circle. We have to find out who was bought.',
    debriefSpeaker: 'Bruce',
    spawn: { x: 8, z: 26 }, enemyCount: 7, enemyHealth: 7, timeOfDay: 'night', reward: 1550,
  },
  {
    number: 15, actNumber: 3, actTitle: 'The Long Road',
    title: 'The Crown’s Account', location: 'Ridge Parkway, Accra',
    objective: 'Secure the private security team guarding Kade’s financial records.',
    briefing: 'We finally have the account location. The records will prove who funded the whole operation.',
    briefingSpeaker: 'Agovi',
    companionLine: "I’ve matched the shell account to Kade. This is no longer a street-level operation.",
    debrief: 'The account is controlled by Kade himself. The betrayal was arranged long before the first blackout.',
    debriefSpeaker: 'Agovi',
    spawn: { x: 96, z: -38 }, enemyCount: 7, enemyHealth: 7, bossName: 'Deputy Commissioner Agyeman', timeOfDay: 'night', reward: 1600,
  },
  {
    number: 16, actNumber: 4, actTitle: 'Black Star Rising',
    title: 'The Quiet Coup', location: 'Ridge Parkway, Accra',
    objective: 'Disrupt the security detail protecting Kade’s emergency orders.',
    briefing: 'Kade is using the crisis to push through a final land transfer. We stop the order from reaching his people.',
    briefingSpeaker: 'Agovi',
    companionLine: "Kade is using an emergency order to make the theft look legal. We expose it before it is signed.",
    debrief: 'The emergency order is exposed. Kade has abandoned the quiet approach.',
    debriefSpeaker: 'Bruce',
    spawn: { x: 0, z: -96 }, enemyCount: 7, enemyHealth: 7, timeOfDay: 'afternoon', reward: 1700,
  },
  {
    number: 17, actNumber: 4, actTitle: 'Black Star Rising',
    title: 'The Long Dumsor', location: 'Adabraka West Power Corridor, Accra',
    objective: 'Clear the Black Crown team protecting the control site.',
    briefing: 'They are planning one final blackout across the neighbourhoods. This ends tonight.',
    briefingSpeaker: 'Kweku Storm',
    companionLine: "One last blackout and they think the whole city will go quiet. Not this time.",
    debrief: 'The power corridor is secure. Black Crown can no longer hide behind the outages.',
    debriefSpeaker: 'Kweku Storm',
    spawn: { x: -96, z: 0 }, enemyCount: 7, enemyHealth: 8, timeOfDay: 'night', reward: 1750,
  },
  {
    number: 18, actNumber: 4, actTitle: 'Black Star Rising',
    title: 'Ashes of Osu', location: 'Osu East Ring Road, Accra',
    objective: 'Break the last street unit protecting Kade’s retreat route.',
    briefing: 'Kade is moving. Slimboy knows the route, but this time the whole city is watching us.',
    briefingSpeaker: 'Slimboy',
    companionLine: "I should have told you why I stopped calling. They threatened your family if I let you know what happened.",
    debrief: 'The route is open. Slimboy has one more thing to tell you about the night you left.',
    debriefSpeaker: 'Slimboy',
    spawn: { x: 96, z: 0 }, enemyCount: 7, enemyHealth: 8, timeOfDay: 'sunset', reward: 1800,
  },
  {
    number: 19, actNumber: 4, actTitle: 'Black Star Rising',
    title: 'Black Crown Burns', location: 'Adabraka–Makola Corridor, Accra',
    objective: 'Take the final Black Crown strongpoint and cut off Kade’s escape.',
    briefing: 'No more warnings. We take the strongpoint and make sure Kade cannot disappear into another office.',
    briefingSpeaker: 'Agovi',
    companionLine: "The crew is still here. We brought the proof home, and now we finish this together.",
    debrief: 'The strongpoint is down. The final move is at the place where this started.',
    debriefSpeaker: 'Bruce',
    spawn: { x: -38, z: 0 }, enemyCount: 7, enemyHealth: 9, timeOfDay: 'night', reward: 1900,
  },
  {
    number: 20, actNumber: 4, actTitle: 'Black Star Rising',
    title: 'Home Is Not for Sale', location: 'Makola Market, Accra',
    objective: 'Defeat the last Black Crown force and end Kade’s hold over the city.',
    briefing: 'This is home. We finish it together — no more running, no more selling our streets.',
    briefingSpeaker: 'Slimboy',
    companionLine: "No more secrets between us, Bruce. We stand here as brothers and give the city back to its people.",
    debrief: 'Accra belongs to the people who live here. Bruce and Slimboy stand together as the city begins again.',
    debriefSpeaker: 'Bruce',
    spawn: { x: 0, z: 18 }, enemyCount: 7, enemyHealth: 10, bossName: 'Vortan Kade', timeOfDay: 'sunset', reward: 3000,
  },
];
