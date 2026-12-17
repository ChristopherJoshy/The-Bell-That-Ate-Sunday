import type { Platform } from './motor'

export type Room = {
  name: string
  scene: 'city' | 'market' | 'below' | 'springs' | 'garden' | 'boss'
  width: number
  platforms: Platform[]
  coins: [number, number][]
  crows: [number, number][]
  notes: [number, number, string][]
  gate?: [number, number, number]
  door?: [number, number, number]
  owl?: number
  nell?: number
}

// Use left and right edges so the jumps between rooftops are easy to read.
const roof = (left: number, right: number, y = 0): Platform =>
  ({ x: left, y, w: right - left, h: 5 + y })

export const rooms: Room[] = [
  {
    name: 'Belfry Row', scene: 'city', width: 36,
    // Two short climbs to the orchard gate, then a broken viaduct into town.
    platforms: [
      roof(0, 10.75), roof(12.5, 15.75, 2), roof(17.75, 22.5, 3.5),
      roof(24.5, 27.25, 1.25), roof(30, 36),
    ],
    coins: [
      [4, 1.2], [5.5, 1.2], [9.5, 1.2], [11.5, 3.5], [14, 3.2], [16.75, 5.5],
      [18.5, 4.7], [21.75, 4.7], [23.5, 6], [24.75, 5.5], [26, 2.45], [27.5, 4],
      [28.75, 5], [30, 4.25], [31, 1.2], [32.5, 1.2],
    ],
    crows: [],
    notes: [[7.5, 0, 'Pip, the Bell swallowed Sunday with me inside it. Go right to Lantern Market. Ask the owl. — Nell']],
    door: [20, 3.5, 8],
  },
  {
    name: 'Lantern Market', scene: 'market', width: 44, owl: 8,
    // Cross the shop roofs, then land on a wide roof to face the first crow.
    platforms: [
      roof(0, 11.5), roof(13.75, 18, 1.5), roof(21, 23.75, 1.5),
      roof(26, 33), roof(36.5, 44),
    ],
    coins: [
      [4.5, 1.2], [6, 1.2], [11, 3], [12.5, 4], [15.5, 2.7], [17, 2.7],
      [18.5, 5], [19.5, 5.5], [20.5, 5], [22.25, 2.7], [25, 5], [26.5, 4.5],
      [31, 1.2], [33.5, 3.25], [34.75, 4], [36, 3.25], [40, 1.2], [41.5, 1.2],
    ],
    crows: [[29, 0]],
    notes: [[38, 0, 'I see you through the bakery glass! Cross the aqueduct. Your echo can hold a switch for you. — Nell']],
  },
  {
    name: 'High Aqueduct', scene: 'city', width: 52,
    // The pier before the broken main gives a run-up for the first dash.
    platforms: [
      roof(0, 10), roof(12, 17.5, 2.5), roof(19.5, 23),
      roof(29.5, 52),
    ],
    coins: [
      [4, 1.2], [5.5, 1.2], [9.75, 2.5], [11, 3.75], [12.5, 4], [13.75, 3.7],
      [17, 3.7], [18.75, 6], [20.25, 5], [21.5, 1.2], [23, 3.5], [24.5, 4],
      [26.25, 4], [28, 4], [29.5, 3.5], [32, 1.2], [34, 1.2],
    ],
    crows: [[7, 0]],
    notes: [[15.5, 2.5, 'The Warden sealed the way down. Stand still on one plate for three seconds. Let your echo stay. — Nell']],
    gate: [38, 44, 48],
  },
  {
    name: 'Drowned Cathedral', scene: 'below', width: 50,
    // The choir loft and its organ pipes stand above the flooded nave.
    platforms: [
      roof(0, 8.5), roof(10.5, 14.5, 2.25), roof(16.75, 20, 4.75),
      roof(22.25, 26.5, 7.25), roof(29.25, 33.75, 6.5), roof(35.5, 38.25, 4.25),
      roof(40, 43, 2), roof(45, 50),
    ],
    coins: [
      [6, 1.2], [9.5, 3.75], [11, 4], [13, 3.45], [15.75, 6], [18, 5.95],
      [21, 8.5], [22.75, 8.75], [27, 10.25], [28.5, 11], [30, 10], [34.5, 10],
      [37, 5.45], [39.25, 7.75], [41.5, 3.2], [44, 5.5], [47, 1.2],
    ],
    crows: [],
    notes: [[31.5, 6.5, 'I heard you through the pipes! The sluices lead to the tower. Follow the water to the right. — Nell']],
    door: [24.5, 7.25, 9],
  },
  {
    name: 'The Sluices', scene: 'springs', width: 58,
    // A pair of low lock walls flank the open spillway.
    platforms: [
      roof(0, 8), roof(10.5, 15, 1.75), roof(17.5, 22.25, 1.5),
      roof(28.75, 32.75, 1.5), roof(35.5, 38.25, 2.5), roof(40, 58),
    ],
    coins: [
      [5, 1.2], [7, 1.2], [9.25, 3.75], [11, 4], [13.5, 2.95], [15.5, 5],
      [17, 5.5], [22, 4.25], [23.5, 5.5], [25.5, 5.5], [27.5, 5.5], [29, 4.25],
      [31, 2.7], [34, 5.25], [37, 3.7], [39.5, 6], [41.5, 1.2],
    ],
    crows: [],
    notes: [[19.5, 1.5, 'I wedged my teaspoon between two teeth. If the clock stutters, Pip will know where to look. — Nell']],
    gate: [44, 50, 54],
  },
  {
    name: 'Pendulum Walk', scene: 'below', width: 60,
    // Paired escapements rise and fall on either side of the pendulum.
    platforms: [
      roof(0, 7), roof(9.5, 12, 2.5), roof(14.25, 17.25, 4.5),
      roof(19.5, 22.5, 3), roof(29, 31.75, 3), roof(34.25, 37.5, 5.5),
      roof(40, 42, 3), roof(44.25, 47, 1), roof(49.25, 60),
    ],
    coins: [
      [6, 1.2], [8.25, 3.75], [11, 3.7], [13, 6.25], [15.75, 5.7], [18.5, 8.25],
      [21, 4.2], [23, 6.5], [24.5, 7], [26, 7], [27.5, 7], [29, 6.5],
      [33, 6.75], [36, 6.7], [38.75, 9.25], [43.25, 6.75], [48.5, 5],
    ],
    crows: [[53, 0]],
    notes: [[56.5, 0, 'Seven birthdays in the dark, Pip. I kept a candle for each. Ring the Bell and let Sunday out. — Nell']],
  },
  {
    name: 'Thirteenth Hour', scene: 'boss', width: 64 / 3,
    platforms: [roof(0, 64 / 3)], coins: [], crows: [], notes: [],
  },
  {
    name: 'Sunday Garden', scene: 'garden', width: 64 / 3, nell: 14,
    platforms: [roof(0, 64 / 3)],
    coins: [
      [4, 1.2], [5.5, 1.2], [7, 1.2], [8.5, 1.2], [10, 1.2], [11.5, 1.2],
      [4, 2.6], [5.5, 3.4], [7, 3.9], [8.5, 3.9], [10, 3.4], [11.5, 2.6],
    ],
    crows: [], notes: [],
  },
  {
    name: 'Swallow Orchard', scene: 'garden', width: 38,
    // The old orchard terraces end at the trunk with the carved initials.
    platforms: [
      roof(0, 5.5), roof(7.5, 11.75, 2.5), roof(13.5, 18.5, 5.25),
      roof(20.5, 23.5, 3), roof(25.5, 30, 2.5), roof(33, 38),
    ],
    coins: [
      [5, 2], [6.5, 3.75], [8, 4], [10.5, 3.7], [12.75, 6.25], [14.5, 6.5],
      [18, 6.45], [19.5, 9], [21, 8.75], [22.5, 4.2], [24, 6], [25, 6.75],
      [26, 6.5], [27.5, 3.7], [29, 3.7], [31, 6], [32.5, 6.25], [35, 1.2],
    ],
    crows: [],
    notes: [[16.25, 5.25, 'Pip and Nell, age six. A crooked pair of initials. The bark never grew around them.']],
  },
  {
    name: 'The Sugarworks', scene: 'springs', width: 42,
    // Broken vats lead up to Nell’s bakery. The narrow flues form the way down.
    platforms: [
      roof(0, 6), roof(8, 11.5, 1.75), roof(13.5, 16, 0.5),
      roof(19, 22, 2.5), roof(24, 27, 5.25), roof(29.5, 31.5, 3.75),
      roof(33.5, 35.5, 1.5), roof(37, 42),
    ],
    coins: [
      [4.5, 1.2], [7, 3.75], [9, 2.95], [12, 5], [13.5, 5.5], [15, 1.7],
      [17.25, 4.25], [18.75, 4.25], [21, 3.7], [23, 6.25], [24.5, 6.5], [27, 8],
      [28.5, 9], [30.5, 4.95], [32.5, 7.25], [34.5, 2.7], [36.5, 5], [39, 1.2],
    ],
    crows: [],
    notes: [[25.75, 5.25, 'Seven little cakes. Each says “Happy Birthday, Pip” in firmer icing than the one before.']],
  },
]
