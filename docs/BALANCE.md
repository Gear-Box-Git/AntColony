# Balance

A day is 40 s, a year 60 days or 40 minutes. The numbers below come from `node tools/balance.js [map|all] [care] [seeds] [level]`,
which plays whole years with `src/sim/bot.js`. The bot uses only what a player has (four scents, the dig tool, the ring, the
door), does one thing at a time, and is slower and more forgetful the lower its care. It is not a person: it always knows where
food is and paints clean lines, so real first-time players will land nearer care 0.5 than care 1.

## Targets and where we ended

| | concept | careful bot |
|---|---|---|
| ants on day 9 / 22 / 31 / 42 | 48 / 86 / 112 / 140 | about 42 / 91 / 123 / 160 |
| late nest | 200 to 300 | 195 to 216 on average on day 60 |
| food on day 22 | 118 | 108 to 180 |
| one good trail at 86 ants | about 30 crumbs a minute | 48 on a full strength 17 unit trail, less as it fades or gets longer |
| first crumbs home / first new ant / first nursery | 25 s / 40 s / 60 to 80 s | 15 s / 28 s / 56 s (medians, first nursery 26 to 90 s) |
| princesses | about 9, at most 12 | 8.4 to 8.9, range 7 to 10 |

Day 9 is a little under the concept and day 42 a little over. More early eggs only made food run short in the first week.

## Results

Won = reached the flight. Day columns are ants, with food in brackets. "Lost on day" lists the years that ended early.

| map | care | level | won | day 9 | day 22 | day 31 | day 42 | day 60 | princesses | lost on day |
|---|---|---|---|---|---|---|---|---|---|---|
| lawn | 1 | normal | 8/8 | 42 (35) | 92 (108) | 126 (230) | 166 (295) | 214 (308) | 8.9 (8-10) | - |
| oak | 1 | normal | 8/8 | 43 (35) | 93 (180) | 125 (186) | 158 (211) | 207 (219) | 8.6 (8-9) | - |
| greenhouse | 1 | normal | 8/8 | 42 (46) | 89 (160) | 120 (248) | 155 (376) | 195 (503) | 8.4 (7-9) | - |
| house | 1 | normal | 8/8 | 40 (25) | 89 (178) | 122 (252) | 160 (280) | 216 (383) | 8.9 (8-9) | - |
| lawn | .5 | normal | 8/8 | 42 (30) | 85 (78) | 109 (173) | 135 (261) | 178 (277) | 7.3 (6-8) | - |
| oak | .5 | normal | 8/8 | 41 (27) | 83 (141) | 112 (222) | 144 (214) | 184 (175) | 7.6 (7-8) | - |
| greenhouse | .5 | normal | 8/8 | 44 (58) | 86 (123) | 109 (186) | 137 (297) | 180 (443) | 7.6 (6-9) | - |
| house | .5 | normal | 8/8 | 41 (30) | 82 (131) | 105 (205) | 125 (195) | 148 (256) | 6.4 (5-7) | - |
| lawn | 0 | normal | 1/8 | 22 (50) | 35 (32) | 45 (22) | 49 (23) | 3 (0) | 0 | 60 53 53 53 53 53 53 |
| oak | 0 | normal | 8/8 | 20 (45) | 36 (47) | 45 (45) | 52 (31) | 28 (1) | 0 | - |
| greenhouse | 0 | normal | 0/8 | 23 (59) | 38 (38) | 26 (5) | 4 (0) | - | - | 39 41 43 41 42 35 41 37 |
| house | 0 | normal | 1/8 | 20 (47) | 36 (45) | 38 (15) | 25 (1) | 1 (0) | 0 | 42 54 49 52 50 47 48 |
| lawn | 1 | wild | 4/4 | 44 (41) | 93 (105) | 127 (237) | 166 (312) | 212 (335) | 8.8 (8-9) | - |
| oak | 1 | wild | 4/4 | 43 (27) | 90 (206) | 124 (170) | 157 (176) | 206 (205) | 8.5 (8-9) | - |
| greenhouse | 1 | wild | 4/4 | 45 (54) | 88 (143) | 112 (234) | 135 (298) | 183 (516) | 7.5 (7-8) | - |
| house | 1 | wild | 4/4 | 40 (14) | 83 (121) | 114 (179) | 147 (160) | 188 (217) | 7.5 (7-8) | - |
| lawn | .5 | wild | 4/4 | 44 (29) | 85 (51) | 108 (131) | 129 (175) | 152 (158) | 6.3 (6-7) | - |
| oak | .5 | wild | 4/4 | 42 (21) | 83 (186) | 112 (175) | 142 (129) | 179 (178) | 7.5 (7-8) | - |
| greenhouse | .5 | wild | 4/4 | 44 (55) | 87 (109) | 110 (171) | 126 (266) | 145 (268) | 6.0 (4-7) | - |
| house | .5 | wild | 4/4 | 39 (20) | 74 (120) | 100 (164) | 121 (146) | 148 (145) | 6.3 (5-7) | - |
| lawn | .5 | gentle | 4/4 | 43 (36) | 89 (90) | 113 (165) | 146 (264) | 186 (335) | 7.5 (6-8) | - |
| oak | .5 | gentle | 4/4 | 41 (35) | 90 (175) | 121 (201) | 156 (222) | 200 (261) | 8.3 (8-9) | - |
| greenhouse | .5 | gentle | 4/4 | 45 (67) | 96 (188) | 129 (206) | 162 (266) | 211 (369) | 8.8 (8-9) | - |
| house | .5 | gentle | 4/4 | 38 (26) | 81 (164) | 96 (299) | 110 (355) | 149 (424) | 6.3 (6-7) | - |

Care 0 here means one gather trail every 22 seconds at most, no digging, no guards and no reaction to anything.

What the table says honestly:
- The year is forgiving. Anyone who keeps digging and answers most warnings reaches the flight, and care shows in ants and princesses.
- For a careful player the four gardens are about equally hard on normal. The order lawn, oak, greenhouse, house shows on wild, and house is hardest at care .5. The oak never kills a passive colony, because nothing there can reach the queen.
- Wild costs a careful player about one princess on the greenhouse and house, and almost nothing on the lawn and oak.
- Late larders are fuller than the concept pictures. That is deliberate: winter takes .35 food per sleeper (about 75 for 210 ants).

## The numbers and why

- **Eggs**: `(2.6 + ants * .005 + 4.6 * max(0, 1 - day / 11.5))` a day, times the season (1, 1.1, .9), times .4 to 1.2 for how many days of food there are. A steep start and then a steady rise makes the first week lively; the food factor pays for good foraging.
- **Appetite**: .25 food a day per ant, .13 more per guard, half a crumb per feeding of a grub. Guards are a real cost.
- **Trails**: one trail calls for `3 + 15 * strength` ants, counted until they have stored their load. 48 foragers therefore need about three trails, which is what keeps the player painting (3 to 8 strokes a minute).
- **Scent**: 100 at most, 84 a day, half that when thirsty. A trail costs 1.15 a unit, guards 1.5. A trail to the picnic takes about a third of the bar.
- **Fading**: about 60 s for a quiet trail. A loaded ant adds .021 to each spot, so around 28 loads a minute keep it up for good.
- **Mild scent**: up to 60% of gatherers search at once, by day and in dry weather. Searching lays .1 (at most .25), a load carried home .3 and then .09 more each time, walking out .04, at most .55. It fades like a painted trail and calls for `2 + 8 * strength` ants, 6 at most. Four years on each garden at care 1, .5 and 0 gave about the same ants and princesses as before it was added; the tables above are from before.
- **Digging**: diggers take three bites a trip, so the first nursery is done in about a minute.
- **Princesses**: from day 38, one at most every 34 s, at most one per 22 workers and 12 in all, four mushrooms each. Colony size decides the count.
- **Hunger**: an empty larder costs one ant about every 5 s after a grace period, and hungry foragers go searching sooner, so a mistake is not the end.

## Threats: what the right answer does

Each line is checked in `test/threats.test.js` by playing the same scene with and without the answer.

| threat | ignored | answered |
|---|---|---|
| beetle | flips foragers all day | keep-out cuts flips by two thirds or more; 8 guards drive him off, 4 cannot |
| spider | eats 5 or more | plugged door: at most 2, and she leaves at sunrise; 12 guards see her off before that |
| rival raid | one food per rival, every day again | guards plus Dig close it for good; a guard trail through the quiet gap brings loot |
| storm | about half the larder in low rooms, young at risk | plugged early nothing is lost; plugged late nurses carry the young up; ants float and never drown |
| mower, vacuum | kills those caught in its lanes, wipes trails | keep-out on the door brings everyone in, nobody is lost |
| mould | eats the full larder | a lower larder and a yellow stroke between the two empties the first until the mould goes |
| woodpecker | takes ants or young, leaves a hole | keep-out in the room: nobody is hurt, diggers patch the hole |

Raids are about 1.5 (early) to 1.9 (late) times the sizes first planned, because 9 rivals could not trouble 40 guards.

## Speed

About .6 ms a step on average with 200 or more ants in node, including the busiest days. Flow fields are shared and cached, jobs are
counted once a step, and lawn paths use a small heap (the old search caused single steps of 28 ms).

## The long war

`node tools/war-balance.js normal 24 player` plays wars with your side led by the rivals' own way of deciding, at your speed of growth. "idle" does nothing.

| Level | Wars | Won | Lost | Not over after 90 minutes | Won in, middle war |
|---|---|---|---|---|---|
| Gentle | 16 | 10 | 6 | 0 | 43 min |
| Normal | 24 | 18 | 6 | 0 | 31 min |
| Wild | 24 | 6 | 18 | 0 | 30 min |
| Normal, idle | 12 | 0 | 12 | 0 | |

These are small samples: a second set of the same size can differ by a few wars.

The computer player gets no quiet start. A person does: rivals leave you alone for 300, 260 or 180 seconds. It also never plans ahead, so a person should do better than this.
A step costs about .04 ms with 140 ants.
