import type { TimeOfDayMode } from './types';

export type CampaignMissionType = 'combat' | 'recovery' | 'checkpoint_run';

export interface CampaignRoutePoint { x: number; z: number }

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
  missionType: CampaignMissionType;
  route?: CampaignRoutePoint[];
  timeLimitSeconds?: number;
}

type MissionSeed = Omit<CampaignMissionDef, 'number' | 'actNumber' | 'actTitle'>;

interface CampaignActDef {
  number: number;
  title: string;
  subtitle: string;
  missionNumbers: number[];
  missions: MissionSeed[];
}

const m = (
  title: string,
  location: string,
  spawn: { x: number; z: number },
  objective: string,
  briefingSpeaker: CampaignMissionDef['briefingSpeaker'],
  briefing: string,
  companionLine: string,
  debriefSpeaker: CampaignMissionDef['debriefSpeaker'],
  debrief: string,
  enemyCount: number,
  enemyHealth: number,
  timeOfDay: TimeOfDayMode,
  reward: number,
  bossName?: string,
  missionType: CampaignMissionType = 'combat',
  route?: CampaignRoutePoint[],
  timeLimitSeconds?: number,
): MissionSeed => ({
  title, location, spawn, objective, briefingSpeaker, briefing, companionLine,
  debriefSpeaker, debrief, enemyCount, enemyHealth, timeOfDay, reward, bossName, missionType, route, timeLimitSeconds,
});

export const CAMPAIGN_SAVE_KEY = 'blackstar_long_way_home_v2';
export const CAMPAIGN_TERRITORIES = [
  'Accra',
  'Tema Corridor',
  'Eastern Region',
  'Ashanti Region',
  'Central Coast',
  'Western Coast',
  'Northern Region',
] as const;
export const CAMPAIGN_TITLE = 'BLACKSTAR: THE LONG WAY HOME';
export const CAMPAIGN_TAGLINE =
  'One country. A crew divided. A city worth fighting for. Bruce is home.';

export const CAMPAIGN_CAST = [
  {
    name: 'Bruce',
    role: 'Main character · The returnee',
    description:
      'The player character. Bruce comes back to Accra after years away and discovers that the people and neighbourhoods he left behind have been trapped in a quiet takeover. He is the one who reconnects the crew, chooses who to trust and leads the journey across Ghana.',
  },
  {
    name: 'Slimboy',
    role: 'Closest friend · Playable crew member',
    description:
      'Slimboy never left the city. He kept the old crew together when Bruce was gone, but some of the choices he made to protect them were never explained. He remains playable, appears throughout the story and has his own central secret to resolve.',
  },
  {
    name: 'Agovi',
    role: 'Intelligence · Systems specialist',
    description:
      'The crew’s patient investigator. Agovi follows the money, public records, phone traffic and the chain of shell companies linking street operations to powerful people.',
  },
  {
    name: 'Kweku Storm',
    role: 'Enforcer · Crew muscle',
    description:
      'The crew’s loyal powerhouse. Kweku knows the roads, the people and the cost of defending a community. He is the one who keeps the crew standing when plans fall apart.',
  },
  {
    name: 'Naa Dede',
    role: 'Whistle-blower · Key witness',
    description:
      'A records officer who copied evidence of Project Eclipse: planned power cuts, forced removals and falsified land transfers. Her evidence gives the crew a reason to fight beyond revenge.',
  },
  {
    name: 'Commander Raxen',
    role: 'Black Crown field commander',
    description:
      'The syndicate’s public face on the streets. Raxen controls the local crews and believes fear is enough to own a neighbourhood. He is only one layer of a much larger network.',
  },
  {
    name: 'Inspector Badu',
    role: 'Corrupt police operator',
    description:
      'Badu uses police authority to block the crew, intimidate witnesses and make Black Crown’s work look official. He knows more about Bruce’s return than he admits.',
  },
  {
    name: 'Port Captain Lartey',
    role: 'Freight and coastal network broker',
    description:
      'Lartey coordinates the movement of cash, vehicles and undeclared cargo along the coast. His records connect the regional operation to Kade’s private accounts.',
  },
  {
    name: 'Deputy Commissioner Agyeman',
    role: 'Institutional protector',
    description:
      'A senior official who keeps Black Crown protected from investigations. Agyeman’s influence reaches far beyond Accra and gives the final evidence its national importance.',
  },
  {
    name: 'Vortan Kade',
    role: 'Political fixer · Main antagonist',
    description:
      'The architect behind Black Crown. Kade does not need to stand on a street corner: he uses contracts, private security, manipulated records and bought officials to take control of valuable land and silence anyone who can expose him.',
  },
] as const;

// This is an original Ghanaian open-world crime story. Its large-scale progression
// moves from a homecoming and damaged crew, through regional alliances and a wider
// criminal network, then returns to Accra for the consequences and final reckoning.
export const CAMPAIGN_ACTS: CampaignActDef[] = [
  {
    number: 1,
    title: 'The Return',
    subtitle: 'Accra has changed. Bruce finds his crew, his old streets and the first proof of a takeover.',
    missionNumbers: [1, 2, 3, 4, 5],
    missions: [
      m(
        'Homecoming: The Night of Darkness', 'Makola Market, Accra', { x: 0, z: 18 },
        'Protect Naa Dede, survive the blackout ambush and recover her evidence.',
        'Slimboy',
        'You came back to Accra for your people. Black Crown has been buying streets, uniforms and silence. Tonight we keep Naa Dede alive.',
        'I kept the crew together, Bruce. I just could not keep every promise I made while you were away.',
        'Slimboy',
        'Raxen was only the street muscle. The drive points to a planned operation called Project Eclipse, and somebody knows Bruce is back.',
        5, 3, 'sunset', 800,
      ),
      m(
        'Salt at the Lighthouse', 'Jamestown, Accra', { x: -28, z: 88 },
        'Secure the waterfront meeting point and protect the witness before Black Crown arrives.',
        'Slimboy',
        'The witness will only talk near the old waterfront. Get there before Badu closes the road.',
        'I know every turn down here. Stay close and do not let their cars split us up.',
        'Bruce',
        'The witness confirms that the blackouts were planned around private security movements. This is organised, not random street crime.',
        5, 3, 'night', 900,
      ),
      m(
        'Osu After Midnight', 'Osu Strip, Accra', { x: 68, z: 8 },
        'Break Black Crown’s collection crew and take its payment records.',
        'Agovi',
        'The collectors are moving money through three front businesses. Their books will tell us who is paying them.',
        'Do not chase the loudest man. Find the one carrying the records.',
        'Agovi',
        'The payments lead to a shell company registered to a contractor with access to public redevelopment work.',
        6, 3, 'night', 950,
      ),
      m(
        'The Adabraka Line', 'Adabraka West, Accra', { x: -68, z: -4 },
        'Clear the security crew threatening a residents’ meeting.',
        'Kweku Storm',
        'Families have been warned to leave their homes before the survey teams arrive. We hold the meeting place and let them speak.',
        'Nobody gets pushed out of a home because a rich man wants a new view.',
        'Bruce',
        'The residents stand together. Their testimony gives Naa Dede a second source for the land records.',
        6, 4, 'afternoon', 1000,
      ),
      m(
        'Badu’s Last Patrol', 'Ridge Parkway, Accra', { x: -68, z: -68 },
        'Defeat Inspector Badu’s security detail and recover the route orders.',
        'Slimboy',
        'Badu has moved the original papers to a guarded office. He thinks the badge makes him untouchable.',
        'He used to walk this neighbourhood like he owned it. Not tonight.',
        'Bruce',
        'Badu’s orders name the port contractor and a regional freight route. The crew has to follow the operation outside the capital.',
        7, 4, 'sunset', 1150,
        'Inspector Badu',
      ),
    ],
  },
  {
    number: 2,
    title: 'Take Back the Streets',
    subtitle: 'Rebuild trust in Accra, cut Black Crown’s local supply lines and learn who controls the city.',
    missionNumbers: [6, 7, 8, 9, 10],
    missions: [
      m(
        'The Market Never Sleeps', 'Makola Market, Accra', { x: 8, z: 20 },
        'Clear the crew occupying the market service lane and secure the traders’ records.',
        'Slimboy',
        'The traders have been paying twice: once to the city and once to Black Crown. We get their records and end the double collection.',
        'You lead the street, Bruce. I will make sure the people know we came back for them.',
        'Bruce',
        'The traders confirm that Black Crown is forcing businesses to sell their leases through the same contractor.',
        6, 4, 'afternoon', 1200,
      ),
      m(
        'Kaneshie Roadblock', 'Kaneshie, Accra', { x: -104, z: 72 },
        'Break the road crew protecting a stolen fleet of delivery vehicles.',
        'Kweku Storm',
        'A fleet has disappeared from a local depot. Those vehicles are being used to move people and equipment during the blackouts.',
        'We take the road back and leave the depot standing.',
        'Kweku Storm',
        'The vehicles carry matching contractor tags. The crew now has a clear link between the streets and the freight network.',
        6, 4, 'sunset', 1250,
      ),
      m(
        'The Ridge Files', 'Ridge, Accra', { x: -72, z: -72 },
        'Secure the office records before the security team destroys them.',
        'Agovi',
        'The records office has a copy of the transfer schedule. We only need enough pages to prove the pattern.',
        'I have the dates. You make sure I get out with the documents.',
        'Agovi',
        'The transfer dates match the power-cut schedule. Project Eclipse was designed to empty several neighbourhoods at once.',
        7, 5, 'night', 1300,
      ),
      m(
        'Tema Freight Trail', 'Tema Access Corridor', { x: 150, z: 76 },
        'Take the freight checkpoint and identify the people paying its guards.',
        'Slimboy',
        'The port trail starts at a private checkpoint. We need the payment book, not another rumour.',
        'Lartey’s drivers know the faces. The ledger will tell us the names.',
        'Bruce',
        'A private security fund paid the checkpoint. Its account is hidden behind a nominee in Kumasi.',
        7, 5, 'night', 1350,
      ),
      m(
        'Raxen’s Real Price', 'Black Crown Ridge, Accra', { x: 0, z: -96 },
        'Defeat Commander Raxen and shut down his Accra command post.',
        'Kweku Storm',
        'Raxen is pulling the remaining street crews into one last strongpoint. We clear it and take his command records.',
        'I have waited too long to see this man answer for what he did here.',
        'Bruce',
        'Raxen is finished, but the command records show that he was taking orders from outside Accra. The next lead is in the Eastern Corridor.',
        8, 5, 'night', 1500,
        'Commander Raxen',
      ),
    ],
  },
  {
    number: 3,
    title: 'Out Beyond Accra',
    subtitle: 'A false public story turns the crew into targets. The search for the money trail leads east and north.',
    missionNumbers: [11, 12, 13, 14, 15],
    missions: [
      m(
        'Out Past the Tollgate', 'Eastern Corridor', { x: 250, z: -150 },
        'Break the convoy escort and recover the seized transport records.',
        'Agovi',
        'The papers are being moved before investigators can request them. Intercept the escort and recover the originals.',
        'The first copy gave us a clue. The originals will give us proof.',
        'Bruce',
        'The records show a second operation in Koforidua and identify the people who moved the money.',
        7, 5, 'sunset', 1550, undefined, 'checkpoint_run', [
          { x: 334, z: -164 }, { x: 432, z: -208 }, { x: 486, z: -246 },
        ],
        95,
      ),
      m(
        'Koforidua Has Receipts', 'Koforidua, Eastern Region', { x: 520, z: -250 },
        'Secure the depot where Black Crown stores its regional account books.',
        'Slimboy',
        'The nominee company keeps its real books outside Accra. We find the depot and bring back every page.',
        'You know I am not leaving you to handle this alone again.',
        'Agovi',
        'The accounts connect the land transfers to private security contracts and a coastal freight broker.',
        7, 5, 'afternoon', 1600, undefined, 'recovery',
      ),
      m(
        'The Ashanti Ledger', 'Kumasi, Ashanti Region', { x: -520, z: -250 },
        'Take the records depot and recover the missing ledger pages.',
        'Agovi',
        'The ledger was split to hide the money trail. The Ashanti pages name the middlemen who signed the transfers.',
        'Some of these signatures belong to people who stood beside us years ago. Stay sharp.',
        'Bruce',
        'The middlemen are protected by a senior police official. The crew has to find the person behind the protection.',
        8, 6, 'sunset', 1650,
      ),
      m(
        'Manhyia Pressure', 'Kumasi, Ashanti Region', { x: -560, z: -205 },
        'Clear the security team guarding the regional witness and keep the testimony safe.',
        'Kweku Storm',
        'A witness has agreed to name the contractor. Black Crown sent a crew to make sure he changes his mind.',
        'We are not here to scare him. We are here to make sure he gets to speak.',
        'Kweku Storm',
        'The witness identifies Port Captain Lartey as the broker who linked the regions.',
        8, 6, 'night', 1700,
      ),
      m(
        'The Man Who Signed', 'Kumasi Central, Ashanti Region', { x: -520, z: -250 },
        'Defeat Port Captain Lartey’s guards and recover his signed contracts.',
        'Slimboy',
        'Lartey has come inland to destroy the contracts himself. We stop him before he leaves.',
        'This is bigger than the two of us. Make sure we bring the truth back with us.',
        'Bruce',
        'The signed contracts point to the coast. Black Crown’s operation is national, and Kade is still protected.',
        9, 6, 'night', 1850,
        'Port Captain Lartey',
      ),
    ],
  },
  {
    number: 4,
    title: 'The Coast of Gold',
    subtitle: 'Follow the network to the coast, uncover the cargo operation and build allies outside the capital.',
    missionNumbers: [16, 17, 18, 19, 20],
    missions: [
      m(
        'The Coast Keeps Score', 'Cape Coast, Central Region', { x: -520, z: 460 },
        'Secure the coastal records office and protect the local informant.',
        'Naa Dede',
        'The coastal files confirm that the same contracts were used in three regions. We need the original registry.',
        'I copied what I could, but this is the first time we can compare every district.',
        'Agovi',
        'The registry shows that the cargo payments and land transfers were handled by the same private fund.',
        8, 6, 'sunset', 1900,
      ),
      m(
        'Elmina Signal', 'Elmina Road, Central Region', { x: -555, z: 495 },
        'Clear the relay station and recover the coastal communications log.',
        'Agovi',
        'The relay was used to coordinate the blackouts and move crews between the coast and the capital.',
        'Take the log intact. I can match the time stamps to the orders.',
        'Agovi',
        'The communications log reveals a hidden warehouse near Takoradi and a planned transfer of the remaining evidence.',
        8, 6, 'night', 1950, undefined, 'recovery',
      ),
      m(
        'Takoradi Cargo', 'Takoradi Western Corridor', { x: -760, z: 292 },
        'Defeat the cargo guards and secure the shipment manifests.',
        'Kweku Storm',
        'The cargo manifests are being held at a private yard. We take the paperwork and leave the workers out of the fight.',
        'The people loading those trucks are not the people giving the orders.',
        'Bruce',
        'The manifests identify the final holding company and the officials who signed off on the shipments.',
        8, 7, 'night', 2000,
      ),
      m(
        'The Western Route', 'Cape Coast to Takoradi Road', { x: -520, z: 460 },
        'Break the security detail protecting the last transfer team.',
        'Slimboy',
        'The transfer team is moving its last records before sunrise. We intercept them and close the route.',
        'We have come too far to let the paper trail disappear now.',
        'Slimboy',
        'The recovered records show that the money was redirected through a northern account. We have one final region to check.',
        9, 7, 'sunset', 2050, undefined, 'checkpoint_run', [
          { x: -610, z: 432 }, { x: -722, z: 372 }, { x: -760, z: 292 },
        ],
        125,
      ),
      m(
        'The Black Crown Warehouse', 'Takoradi Freight Yard', { x: -760, z: 292 },
        'Defeat the warehouse commander and seize the final cargo ledger.',
        'Agovi',
        'The warehouse contains the evidence Kade has been trying to bury. This is the end of the freight trail.',
        'I have matched the account numbers. Bring me the ledger and we can name the people behind it.',
        'Bruce',
        'The ledger confirms Kade’s control, but a senior official has been protecting every operation. We head north for the last missing signature.',
        9, 7, 'night', 2250,
        'Black Crown Warehouse Commander',
      ),
    ],
  },
  {
    number: 5,
    title: 'The Long Road Home',
    subtitle: 'The crew follows the last accounts north, settles its own debts and prepares to return to Accra.',
    missionNumbers: [21, 22, 23, 24, 25],
    missions: [
      m(
        'Northbound', 'Northern Trade Route', { x: 160, z: 690 },
        'Secure the northern hand-off point and recover the account key.',
        'Agovi',
        'The last account key is moving through the northern route. We need it before the bank records are wiped.',
        'The same people who took the streets are trying to hide the money in plain sight.',
        'Bruce',
        'The key confirms that Agyeman protected the operation from investigations across the country.',
        9, 7, 'afternoon', 2300, undefined, 'checkpoint_run', [
          { x: 30, z: 560 }, { x: 290, z: 560 }, { x: 290, z: 820 }, { x: 30, z: 820 },
        ],
        120,
      ),
      m(
        'Tamale Night Run', 'Tamale, Northern Region', { x: 160, z: 690 },
        'Clear the northern safe site and protect the person carrying the signed audit.',
        'Slimboy',
        'The audit is real, but the courier has been followed. We get him out and keep the document safe.',
        'We do this clean. Nobody in that neighbourhood should pay for Kade’s choices.',
        'Kweku Storm',
        'The audit gives us enough proof to challenge the emergency land orders. Kade will know we are coming.',
        9, 7, 'night', 2350,
      ),
      m(
        'The Koforidua Deal', 'Koforidua, Eastern Region', { x: 520, z: -250 },
        'Defeat the negotiators’ security team and recover the deal book.',
        'Kweku Storm',
        'A middleman wants to trade his copy of the deal book for protection. Black Crown is already there.',
        'We keep our word. Get him through the door and take the book.',
        'Bruce',
        'The deal book exposes the nominee structure. The only remaining shield is Agyeman’s office.',
        9, 8, 'sunset', 2400,
      ),
      m(
        'Agovi’s Mirror', 'Kumasi, Ashanti Region', { x: -520, z: -250 },
        'Secure the server room and copy the files that prove the accounts were coordinated.',
        'Agovi',
        'I found a mirror of the shell-company records. This copy can verify every transfer we have collected.',
        'I can prove the numbers. You make sure the evidence leaves the building with us.',
        'Agovi',
        'The verified records are ready. The remaining operation has moved back to the capital.',
        9, 8, 'night', 2450,
      ),
      m(
        'Agyeman’s Protection', 'Tamale Return Route', { x: 160, z: 690 },
        'Defeat Deputy Commissioner Agyeman’s security detail and expose the protection network.',
        'Slimboy',
        'Agyeman is trying to leave the country with the last signed order. We stop him and bring the record home.',
        'Bruce, I should have told you what happened while you were away. After this, no more secrets.',
        'Bruce',
        'Agyeman’s protection is gone. Slimboy’s secret and Kade’s final move both lead back to Accra.',
        10, 8, 'night', 2700,
        'Deputy Commissioner Agyeman',
      ),
    ],
  },
  {
    number: 6,
    title: 'Black Star Rising',
    subtitle: 'The crew returns to Accra, faces the truth between them and brings the whole network into the light.',
    missionNumbers: [26, 27, 28, 29, 30],
    missions: [
      m(
        'Dumsor Across the Capital', 'Jamestown to Makola, Accra', { x: 0, z: 100 },
        'Clear the power corridor and stop Black Crown from triggering the final blackout.',
        'Kweku Storm',
        'Kade is using one last controlled outage to move his people through the city. We keep the corridor open.',
        'The city has been kept in the dark long enough. Tonight we stay visible.',
        'Kweku Storm',
        'The power corridor is secure. Black Crown has lost its ability to move unseen through Accra.',
        9, 8, 'dumsor', 2750,
      ),
      m(
        'Slimboy’s Debt', 'Makola Market, Accra', { x: 0, z: 18 },
        'Defeat the crew sent to silence Slimboy and hear the truth about his deal.',
        'Slimboy',
        'I made a deal to keep our people safe when Kade threatened the crew. I should have told you earlier. First, we get through tonight.',
        'I did not sell you out, Bruce. I made a choice that kept the others alive, and I will answer for it.',
        'Bruce',
        'Slimboy protected the crew, but Kade used the silence to keep us divided. The two of us are finally moving as one.',
        9, 8, 'night', 2800,
      ),
      m(
        'Naa Dede’s Evidence', 'Ridge, Accra', { x: -68, z: -68 },
        'Protect Naa Dede and secure the verified evidence package.',
        'Agovi',
        'The verified files are ready for release. Kade’s team is trying to destroy the only physical copy.',
        'This is not about winning a street fight. It is about making the truth impossible to bury.',
        'Agovi',
        'The evidence has been secured and copied. Kade can no longer deny the network, but he still controls the last strongpoint.',
        10, 9, 'sunset', 2900,
      ),
      m(
        'The Crown’s Last Mile', 'Black Crown Ridge, Accra', { x: 0, z: -96 },
        'Take the final strongpoint and defeat the commander guarding Kade’s escape.',
        'Kweku Storm',
        'The strongpoint is the last shield between Kade and the evidence. We move together and end it here.',
        'No one is getting left behind. Not this time.',
        'Bruce',
        'The strongpoint has fallen. Kade has nowhere left to hide except the place where he began taking the city apart.',
        10, 9, 'night', 3000,
        'Black Crown Commander',
      ),
      m(
        'Home Is Not for Sale', 'Makola Market, Accra', { x: 0, z: 18 },
        'Defeat Vortan Kade and end Black Crown’s hold over Accra.',
        'Slimboy',
        'This is the place where we started. We finish it together — no more running, no more secrets and no more selling our streets.',
        'You came home, Bruce. I stayed. Now we stand here together.',
        'Bruce',
        'Kade’s network has fallen. Bruce, Slimboy, Agovi, Kweku and Naa Dede have brought the evidence home. Accra belongs to the people who live here.',
        11, 10, 'sunset', 5000,
        'Vortan Kade',
      ),
    ],
  },
];

export const CAMPAIGN_MISSIONS: CampaignMissionDef[] = CAMPAIGN_ACTS.flatMap((act) =>
  act.missions.map((mission, index) => ({
    ...mission,
    number: act.missionNumbers[index],
    actNumber: act.number,
    actTitle: act.title,
  })),
);
