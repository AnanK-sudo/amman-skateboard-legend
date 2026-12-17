import type { Challenge } from './ChallengeManager';

/** Ids start with park_, street_ or amman_: deck unlocks count them by that */
export const CHALLENGES: Challenge[] = [
  { id: 'park_ollie_5',      zone: 'skate_park', name: 'Ollie Master',      type: 'trick_count',    target: 5,     description: 'Land 5 ollies',             trickName: 'ollie' },
  { id: 'park_kickflip_3',   zone: 'skate_park', name: 'Flip It',           type: 'trick_count',    target: 3,     description: 'Land 3 kickflips',          trickName: 'kickflip' },
  { id: 'park_combo_2k',     zone: 'skate_park', name: '2K Combo',          type: 'combo_score',    target: 2000,  description: 'Bank a 2,000 point combo' },
  { id: 'park_combo_5k',     zone: 'skate_park', name: '5K Combo',          type: 'combo_score',    target: 5000,  description: 'Bank a 5,000 point combo' },
  { id: 'park_grind_rail',   zone: 'skate_park', name: 'Rail Master',       type: 'grind_distance', target: 5,     description: 'Grind 5 metres' },
  { id: 'park_backflip',     zone: 'skate_park', name: 'Head Over Heels',   type: 'trick_count',    target: 1,     description: 'Backflip off a quarter pipe (K)',           trickName: 'backflip' },
  { id: 'park_handplant_2',  zone: 'skate_park', name: 'Hands On',          type: 'trick_count',    target: 2,     description: 'Land 2 handplants (K going up to the lip)', trickName: 'handplant' },
  { id: 'park_signature',    zone: 'skate_park', name: 'Something Special', type: 'trick_count',    target: 1,     description: 'Land a signature move with a full meter',   trickName: 'signature' },
  { id: 'park_gaps',         zone: 'skate_park', name: 'Park Surveyor',     type: 'gap',            target: 5,     description: 'Clear all 5 gaps in the park' },
  { id: 'street_heelflip_5', zone: 'street',     name: 'Heel Yeah',         type: 'trick_count',    target: 5,     description: 'Land 5 heelflips',          trickName: 'heelflip' },
  { id: 'street_combo_5k',   zone: 'street',     name: 'Street 5K',         type: 'combo_score',    target: 5000,  description: 'Bank a 5,000 point combo' },
  { id: 'street_combo_10k',  zone: 'street',     name: '10K Club',          type: 'combo_score',    target: 10000, description: 'Bank a 10,000 point combo' },
  { id: 'street_treflip_3',  zone: 'street',     name: 'Tre Flip Pro',      type: 'trick_count',    target: 3,     description: 'Land 3 360 flips',          trickName: 'tre_flip' },
  { id: 'street_grind_8',    zone: 'street',     name: 'Long Grind',        type: 'grind_distance', target: 8,     description: 'Grind 8 metres' },
  { id: 'street_double_3',   zone: 'street',     name: 'Double Up',         type: 'trick_count',    target: 3,     description: 'Land 3 double flips (J again mid flip)',    trickName: 'double' },
  { id: 'street_blunt_3',    zone: 'street',     name: 'To Be Blunt',       type: 'trick_count',    target: 3,     description: 'Do 3 bluntslides (K in a grind)',           trickName: 'bluntslide' },
  { id: 'street_gaps',       zone: 'street',     name: 'Mind the Gap',      type: 'gap',            target: 5,     description: 'Clear all 5 gaps downtown' },
  { id: 'amman_combo_10k',   zone: 'old_amman',  name: 'Amman 10K',         type: 'combo_score',    target: 10000, description: 'Bank a 10,000 point combo' },
  { id: 'amman_kickflip_10', zone: 'old_amman',  name: 'Kickflip Legend',   type: 'trick_count',    target: 10,    description: 'Land 10 kickflips',         trickName: 'kickflip' },
  { id: 'amman_grind_10',    zone: 'old_amman',  name: 'Stone Rail',        type: 'grind_distance', target: 10,    description: 'Grind 10 metres' },
  { id: 'amman_combo_20k',   zone: 'old_amman',  name: 'King of Amman',     type: 'combo_score',    target: 20000, description: 'Bank a 20,000 point combo' },
  { id: 'amman_540_3',       zone: 'old_amman',  name: 'Big Spin',          type: 'trick_count',    target: 3,     description: 'Land 3 540 spins',          trickName: 'spin_540' },
  { id: 'amman_varial_3',    zone: 'old_amman',  name: 'Out of Body',       type: 'trick_count',    target: 3,     description: 'Land 3 body varials (K in an ollie)',       trickName: 'body_varial' },
  { id: 'amman_gaps',        zone: 'old_amman',  name: 'Rooftop Cat',       type: 'gap',            target: 4,     description: 'Clear all 4 gaps in Old Amman' },
];
