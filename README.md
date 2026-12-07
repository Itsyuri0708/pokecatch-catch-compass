<div align="center">

<img src="https://pokecatch-online.app/assets/items/poke-ball.png" width="72" alt="Poké Ball">

# PokeCatch Tools

**Replays that hunt for you, the next wild shiny, every egg ahead, the Game Corner's sequences, what each Underground expedition brings, and your odds in a fight with the best team from your PC, today's raid with its best allies, Arceus, the Pokéblock boss, the Candy Factory and the Battle Tower included.**

A helper userscript for [Poke'Catch](https://pokecatch-online.app/). Formerly Catch Compass; Egg Stargazing is now the **Eggs** view of its Shiny tab.

**English** · [简体中文](README.zh-CN.md)

<br>

[![Install PokeCatch Tools](https://img.shields.io/badge/Install-PokeCatch%20Tools-f4c430?style=for-the-badge&logo=tampermonkey&logoColor=f4c430&labelColor=1c2030)](https://raw.githubusercontent.com/SeaL773/pokecatch-catch-compass/main/pokecatch-catch-compass.user.js)

![Tampermonkey](https://img.shields.io/badge/Tampermonkey-supported-45c4d9?style=flat-square)
![Violentmonkey](https://img.shields.io/badge/Violentmonkey-supported-45c4d9?style=flat-square)
![Automation](https://img.shields.io/badge/automation-opt--in-8b7be8?style=flat-square)
[![Release](https://img.shields.io/github/v/release/SeaL773/pokecatch-catch-compass?style=flat-square&color=4cc96a)](https://github.com/SeaL773/pokecatch-catch-compass/releases)
[![License](https://img.shields.io/github/license/SeaL773/pokecatch-catch-compass?style=flat-square&color=6b7594)](LICENSE)

<br>

<img src="docs/chapter-en.png" width="260" alt="Chapter tab: Boulder Badge with Caterpie and Pikachu targeted, their steps marked on the route, and the mode bar at the bottom">
&nbsp;
<img src="docs/queue-en.png" width="260" alt="Hunt tab: the run with Pikachu's steps marked, Pikachu queued and catchable in Boulder Badge, and the roaming legendaries">
&nbsp;
<img src="docs/casino-en.png" width="260" alt="Casino tab: a card for every slot bet on 5 lines with the cost per spin, the spins to the next 777, BAR and small win, drawn as its three symbols, and how many spins your money covers">

<sub>Chapter targets, the hunt queue, and the slot sequence of every bet.</sub>

</div>

---

## Install

1. Install a userscript manager: [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/). On a phone, use a browser that runs one, such as Firefox for Android.
2. Click **[Install PokeCatch Tools](https://raw.githubusercontent.com/SeaL773/pokecatch-catch-compass/main/pokecatch-catch-compass.user.js)** and confirm in the page your manager opens.
3. Open or refresh [Poke'Catch](https://pokecatch-online.app/). A red toolbox button appears in the bottom-right corner; click it to open the panel. Drag the button, or the panel by its header, to move them; both stay a little inside the window's edges. Drag the panel's bottom edge to set its height. On a phone, where the game's menu is a bar along the bottom, the button sits just above that bar and the panel opens as a sheet above it, half the screen high so the game stays in view. Drag the sheet's grabber or header to any height, or near the bottom to close it; tap the grabber to switch between full height and yours. Opening a Pokémon's card from the Dex tab hides the panel.

Your manager keeps the script up to date. When a newer version is out, a notice at the top of the page says so once, and the panel's header shows **Update** with its number: click it to open the install link, where your manager offers the update. Settings (the sliders button) show the version you run with **Check now** to ask at once, link to what's new, and can turn the automatic check off. What changed in each version is on the [Releases](https://github.com/SeaL773/pokecatch-catch-compass/releases) page.

- **Coming from Catch Compass:** nothing to do. The automatic update renames the installed script and keeps your settings, targets and queue. If you install from the link above instead, your manager may add it as a second script; delete the old Catch Compass entry. Only one copy runs on a page, whichever starts first.
- **Coming from Egg Stargazing:** uninstall it in your manager. From v1.6.0 it stands down by itself whenever PokeCatch Tools runs, and its server-check records carry over to **Eggs** on the Shiny tab.

> [!TIP]
> On Chrome or Edge, if nothing happens after installing, open the extension's details page and turn on **Allow User Scripts**.

## The panel

| Tab | What it is for |
| --- | --- |
| **Chapter** | What this chapter spawns right now, and what it has given you since you started it. Click Pokémon to make them replay targets. |
| **Hunt** | Your catch queue in priority order and where each one can be caught now, then the roaming legendaries you have not caught. |
| **Dex** | The whole Pokédex: filter, search, see how to get each species, and queue what is missing. |
| **Shiny** | **Wild:** the next wild shiny, when it comes and which step it lands on. **Eggs:** the next daycare eggs, their parent and species, and which ones are shiny. |
| **Casino** | Slot results for every bet, and what the pachinko's middle hole gives next. |
| **Mining** | The Underground: on which floors each of today's expeditions holds its geodes, each tunnel's first and second team with the floor they get to, the order to send them in (bay, team and start floor for each number, strong teams kept for the numbers only they do well on), and each team's deepest run. |
| **Battles** | Legend zones, Elite legends, Elite leagues and gyms: the chance your team wins, the team from your PC with the best chance, and **Apply** to use it. Under **Raids**, as on the game's Raids page: Arceus's attacks planned for the day, today's raid with your two and the best allies (friends first), the Pokéblock boss worked out exactly, how far your team gets in the Candy Factory, and how far this week's Battle Tower run goes. |

**Chapter** and **Hunt** start with a card for the current run: chapter, time or weather, and step, with target steps and the replay point marked on the route, which wraps into rows of up to 15 steps on long chapters. Each step shows the game's own icon: the grass or the phenomenon, the Pokémon Center, the gym's badge, the game's icons for a gift, a berry tree, a static encounter and an item, and a dot for a trainer. On **Chapter**, **Drops** folds out below the Pokémon.

The bar at the bottom picks the automatic mode; see [Automation](#automation). The **?** on a section explains it. The sliders button in the header holds the language and the extra steps played before a replay.

**Drops** counts what this chapter has given you since you started it here, or since **Reset**: time, battles, catches (shinies marked), eggs hatched, the EXP your team took in, prize money, coins, and every item that came into the bag, bought ones included. After ten minutes the battles, EXP and money also show an hourly rate. Numbers from 10,000 up shorten to K, M and B; hover one for the exact figure. It reads the game's own counters; EXP comes from each team member's level and progress, so EXP lost at the level cap is not counted. Another chapter starts it over and a reload carries on. A new count waits until the game has played any time away, which belongs to before it.

| Mark | Where | Meaning |
| --- | :---: | --- |
| ![Target](https://img.shields.io/badge/Target-f4c430?style=flat-square) | Route | This step can spawn a target; with item replay on, an item step. |
| ![Catchable](https://img.shields.io/badge/Catchable-333a52?style=flat-square) | Route | This step can spawn something, but no target. |
| ![Replay point](https://img.shields.io/badge/Replay%20point-4cc96a?style=flat-square) | Route | The run restarts after this step. |
| Phenomenon icon | Route | A phenomenon on this step: bright for a wild Pokémon, faded for an item. |
| **▶ Chapter** | Queue | Being hunted now. Hover for how often it comes there. |
| **Chapter** in green | Queue | Catchable there now. |
| **Region · Chapter** | Queue | In another region; going there changes region. |
| Condition icon + **Chapter** + time | Queue | Needs another time of day, weather, tide or season. The time is when that is next expected within 24 hours. |
| Phenomenon icon + **Chapter** | Queue | Only a phenomenon gives it there. |
| **Moving…** | Queue | A roaming legendary between chapters. |
| **Needs …** | Queue | A fixed encounter waiting for items, registrations or a story event. |
| **Zone · condition** | Queue | A legend zone and what it waits for, in the game's words; green while open. |
| **Region** | Queue | That region is not open yet; hunted once you have been there. |
| **—** | Queue | Not in any chapter you have unlocked in its region. |

## Catching

### Chapter targets

Click Pokémon on **Chapter** to make them targets. Green dots and faded icons follow the game's current-ownership Pokédex; during a separated expedition only the Pokémon on the side you play count. Pokémon that need another time or weather sit in a second row, and species only a phenomenon gives carry its icon. With the mode bar on **Targets**, the run replays once it passes the last target step; **Step N** replays after a set step instead, targets or not. See [Automation](#automation).

### The queue

Add Pokémon from **Dex**, with the search box on **Hunt**, or with **+ Add to queue** on the game's own Pokédex card (click again to remove). Each addition sorts the list by place: current region first, then by chapter, keeping your order within a chapter. To reorder, drag a row by ⋮⋮ (on a phone, hold ⋮⋮; the rest of a row scrolls the list) or, with a mouse, anywhere on it; near the top or bottom of the list it scrolls. A caught entry leaves the list, and comes back if you no longer own that Pokémon.

With the mode bar on **Queue**, the queue goes after the first entry that can be caught right now, in any region you have opened, replays there until it is caught, then moves to the next. With nothing catchable, it goes back to pushing your newest chapter.

- **Waiting.** An entry that needs another time of day, weather, tide or season is passed over and picked up again once its condition holds. Times within 24 hours come from the game's clock and its hourly weather forecast.
- **Choosing the chapter.** It goes where the Pokémon comes most often per battle played, so a chapter that has it early wins. Other queued Pokémon the same runs can give count half, so overlapping entries get caught together. It stays in the current chapter unless another one is more than 10% better.
- **Encounter rates** are the game's encounter weights with the encounter berries active at the destination: a rare berry raises rare-tier species, a Pokédex berry raises species not yet registered in that region. They are not catch chances.
- **Regions.** Travel uses the game's own chapter switch. During a separated expedition the game swaps wallets, bags and teams between the two sides, and old-side berries do not apply on the new side. Regions you have not opened are skipped.
- **Newest chapter.** While you are pushing the newest chapter of an opened region, the queue lets the current run finish before it leaves.

When a new chapter unlocks, queue everything there you have not caught and set the mode bar to **Queue**. It works through the list, then goes back to the story.

### Pokédex

**Dex** shows the national Pokédex by default, or the current region, all opened regions, or any single region (unopened ones for browsing only). Filter by status (all statuses, missing, owned, no longer owned, never registered), search by name or number, narrow by type, and include alternate forms. Forms go by their names in the game, such as Black Kyurem or Tornadus (Therian Forme), here and in every tab. Each place a row names says about how many battles it takes to meet the species there; a place that needs another time of day, weather or requirement gives that for while it holds. Click a row for all its sources and a link to the game's Pokédex card.

Ownership follows the game's own check (`Game.inDex`), which counts the daycare, the underground and pending trades. A lower form lost to evolution shows as **No longer owned** and can be hunted again. During a separated expedition, until the new region's league joins your two PCs, the game keeps the Pokémon of each side apart, and its auto capture catches a species again on the side that has none. The queue does the same: a Pokémon held only on the other side counts as missing where the queue hunts it (the current region when it is met there), shows **In your other PC**, and can be queued.

An evolved form you can get by levelling up a huntable lower form queues that lower form instead, for example *Catch Caterpie and evolve it (Lv 7 → Lv 10)*; so does adding it by search or on the game's Pokédex card. Evolutions that need an item count only when the form has no source of its own. The lower form stays queued: once you evolve it away, the queue hunts it again. Evolving is up to you.

A missing species with no huntable source lists every way the game hands it out: story gifts and eggs, fossils, eggs found on routes, trades, Game Corner prizes, daycare eggs, honey trees, daily spots, Arceus plates, the world boss, and chapters you have not reached yet. These are listed only. The script never breeds, evolves, uses items or edits the save.

### Roaming legendaries

**Hunt** lists the roamers you have not caught, the chapter each one is in and when it moves, with a button that queues it.

Beating a region's Champion releases its roamers: Raikou, Entei and Suicune in Johto, Latias and Latios in Hoenn, Mesprit in Sinnoh, Tornadus and Thundurus in Unova. Each stays in one chapter for 15 minutes (30 with a Rowap Berry active), then the game moves it at random; the next chapter is drawn only when it moves, so nobody can predict it.

A queued roamer is hunted like any other entry: the queue goes to its chapter, follows it when it moves and waits while it is between chapters. After 5 runs in a row without it, the queue tries the next entry until it moves. You have to win the battle first (level 100, or your highest level if that is higher, up to the cap); each win gives one 4% catch chance, raised by capture boosts. The game always throws a ball at a roamer, so its auto capture setting does not matter, and it uses a Master Ball by itself if you have one. With a full PC, no ball is thrown.

### Fixed encounters and legend zones

**Fixed encounters** stand on a chapter's path: Snorlax, Sudowoodo, Electrode, Rotom and its forms, Spiritomb, Axew and others. One counts as a source once the game would put it in a run: not caught through it yet, the story event before it done, its items in your bag (spent only on a catch), the species it asks for registered, and the right time and weather. Rotom's forms add a 25% chance per run. **Hunt** and **Dex** show what is still missing. As in the game's Pokédex, spirit battles and shiny one-offs are not sources.

**Legend zones** are the legendary panels on the map. A queued zone legendary shows the game's own condition and progress (in the game's language), its opening time, or this week's form. When its turn comes and the game calls the zone open, the queue enters with the map's own fight call. The game then repeats the zone by itself until that Pokémon is caught or the zone closes, and returns to the chapter you came from. The queue never solves a wall inscription, enters an elite round or touches the world boss.

- A zone entry holds the queue until it is caught, so put what you want first above it.
- After 5 runs in a row without a single throw at the legendary, the queue leaves and skips it until you switch the mode bar to **Off** and back to **Queue**.
- Leaving **Queue** inside a zone, for any other mode, leaves you there, and the game keeps repeating the zone.
- A weekly-form zone such as Deoxys cannot give a form already in your historical Pokédex.
- The game keeps each legendary's capture attempts (`legTries`) and your zone wins in the save, and when you are signed in it submits winning teams to the zone board, the same as for zones you play by hand.

### Phenomena

Rustling grass, dust clouds, passing shadows and rippling water (Unova only for now) are fixed when a run starts, so they show on the route from step 1; hover to see whether one gives a Pokémon or an item. Which Pokémon a wild phenomenon gives is drawn only when the battle starts. For a target only a phenomenon gives, such as Drilbur from dust clouds, a run without a wild phenomenon of that kind replays right away. The game puts a phenomenon on 5–10% of wild steps, one in five of them an item.

### Item steps

A route marked with items gets an item step in about 70% of runs, at a random step. It gives berries, money or an evolution stone (each stone once per region, then a little money). Towns add item or money events, often Exp. Candies, and some routes have rarer finds.

With the mode bar on **Items**, the run replays after the last item step plus the **N–M** extra steps; a run without item steps replays right away, after the usual delay. Chapters where no route can hold an item step right now are skipped, and 10 runs in a row without one pause it in that chapter. A one-time find near the end of a chapter keeps every run going until you have it. Catching a target only shows the banner; item replay keeps going.

The game limits town events to one every 2 minutes, and one every 10 minutes for runs started by a restart or chapter switch, so replays do not bring more of them. In a hidden tab, the catch-up the game plays when you return keeps items other than stones only half the time. The game records every item it gives in the save (`itemSince`, `stats.itemIn`), and the server can take items, money and Pokémon back through messages the game applies.

## Wild shinies

Every wild battle in a chapter run takes the save's next wild-battle number; roaming legendaries, events, leagues, the tower and legend zones take none. That number fixes, through the game's seeded roll for your trainer (`fixedRoll`), whether the battle is shiny, which species the step draws, and whether the one ball thrown after a won battle holds: it does when the species' chance (the game's capture rate times an active capture berry) is higher than that battle needs, whatever the ball. Only the evolution stage is random. The shiny rate is the region's rate, doubled once that region's Pokédex is complete, times an active shiny berry, so with one region's Pokédex complete some battles are shiny there only: the tab names that region on them, and steering takes them there. The **Shiny** tab reads these rolls and never takes a number. During an event, league, tower or legend zone it keeps showing all of the below, so you can plan from there.

- **Next wild shiny:** how many wild battles away and its battle number; after 10 minutes of play on this page, also about when, at your recent pace. When a shiny berry will be eaten for an earlier battle (**Eat a Starf Berry when it's time** on, or a pick for that battle with steering on, and a berry in the bag), it counts down to that battle instead, marked with the berry, and the line below names the next shiny that needs no berry.
- **Shinies ahead:** the shinies here up to the third one that every opened region gives at its base rate, so the list reaches the same battle wherever you are, and moving to a region whose complete Pokédex doubles its rate drops no later shiny or its pick; between them, every battle the strongest shiny berry makes shiny. Those battles are shiny only while the berry is active, and once your pace is known the row says when to eat one: the active berry lasts until then, one eaten now covers it, or after which battle to eat one, about 5 minutes before it at your recent pace and at least 3 battles before, so the berry's time runs on past it. Another of the same berry adds its time to the active one. Battles shiny only in another opened region, whose Pokédex is complete, are listed too, with that region, and so are those the berry makes shiny only there, marked with the berry as well. With steering on, it goes there for those and has a berry eaten for them as for one here; the berry switch alone eats none for them, as you stay here. When one shiny there without a berry comes before the next shiny here, it is named under the count. Runs of ordinary battles fold into one line. **Eat a Starf Berry when it's time**, in the **Auto** card above, eats one then for you.
- **What it can be:** a fresh run numbers its wild battles in step order, so a restart or chapter switch decides which step the shiny falls on. At the bottom, the tab lists what the next shiny can be where steering can still put it: on this run, or at a step a restart can still give it. It keeps what the one ball catches, or catches after a capture berry, one row per evolution line: the stage to catch there (the one whose ball holds, then the one met most often, then the lower stage) and, as **N% chance**, the chance the battle shows as that stage there, the rest being other stages of the line, drawn again on each retry. That is not a catch chance: a listed row is caught, its ball fixed by the battle number. Then its best place and how many others give it. A row whose ball needs a capture berry says so, or, with steering on and one in the bag, that steering eats one in time. **Worth it**, the default, shows the lines of your targets, numbered and first; then of the first 100 in the 全部终局 (all endgame) ranking of the [PokeCatch Online guide's shiny priority page](https://eeeeeeeedison.github.io/pokecatch-online-guide/guide/shiny-priority) by EEEEEEEEdison (embedded as of its commit bff2cfc) whose shiny you do not own yet, by rank, naming the recommended form a stage evolves into; then, marked **Rare**, those the game ranks rare or higher, the ones whose shiny you do not own first: a shiny has 10% higher stats, so one you own is still worth another. **All** adds every other line. Both list, after the rows caught as things are now, the lines this shiny gives only at another time of day, weather or tide within the next 24 hours: each such row starts with those conditions (🌤️ for no weather) and when they hold, as the game's own clock and weather forecast have it, with your berries as they are now. The battle has to come then, so pace yourself for it. **Pick** chooses a line: steering then goes for it alone with this shiny, ahead of your targets, which take over after it; **Cancel** undoes it. A pick that the time of day, the weather or your progress puts out of reach for that battle stays, marked **not catchable now** with the reason: steering goes for your targets meanwhile, and back to the pick once it can be caught again. A pick caught only later stays the same way, marked **waits for its time**, and is steered for once its time comes; **Pick for me** never picks one. With **Pick for me** on, once the next shiny is within 40 wild battles with no pick and no target it can land on, the script picks the guide's best-ranked line in **Worth it** whose one ball holds, or holds after a capture berry in the bag; change it, or cancel it and that shiny gets no automatic pick. Turning the switch off drops what it picked. Buttons above the list switch it between up to six shinies ahead (the next one, then the others in **Shinies ahead**; ✓ marks one with a pick), so shinies that come close together can be picked ahead of time; **Shinies ahead** names each pick. With a shiny berry in the bag, the battles only the berry makes shiny are among them, marked with the berry: a pick for one has steering eat a berry for it in time, with the berry switch off too. Above the list, a target the battle cannot be anywhere in reach is named with the reason: wherever it can be met the battle is another Pokémon, the battle is no shiny in its region, a roaming Pokémon is in the chapters that give it, no route gives it right now, its one ball does not hold, or the battle is too close to steer there. With **Eat a Starf Berry when it's time** on, or a pick for that battle, and a berry in the bag, the battle is the first one only the berry makes shiny when it comes before the next shiny, marked as shiny once the berry is eaten; steering plans for it the same way.

Add shiny targets with **+ Add** under **Shiny targets**, which opens a search box. It adds the species' best form: of the species and the lower forms that evolve into it, the one met on a route whose single ball lands most often, the lowest on a tie. The battle number fixes the ball, while each retry draws the evolution stage again, and a wild line shows its stages 70%, 25% and 5% of the time: so Deino for Hydreigon, whose ball holds just as often. The search row names it, such as Vileplume → Oddish, and a target from an earlier version that no route gives moves to it. Targets are numbered in the order added, and earlier ones come first. **Steer to shinies**, in the **Auto** card, turns steering on. With it and the game's auto capture on, once the next shiny is at most 40 wild battles away, the script steers for the species picked for that shiny or, with no pick, for the first target, or the first two and so on, as soon as some place lands the shiny on them more likely than not in the tries left; a later target takes over when an earlier one is out of reach for that shiny. Steering keeps the current run if the shiny lands on what it goes for there. Otherwise it picks the chapter whose fresh run, started when a given number of battles are left, puts the shiny on the step that gives them most often, moves there right away and waits: when a run's wild battles are used up before the shiny, it restarts the chapter so the game does not move on to the next one, and it restarts once more exactly when that number of battles is left. When the one ball there needs a capture berry and one is in the bag, it taps the strongest capture berry in the game's Consumables box about 5 minutes and at least 3 battles before the shiny at your recent pace (within 5 battles while your pace is unknown), or at once if the shiny battle is already on. A shiny battle of another species than the pick (with no pick: not a target, or a later target while an earlier one is in reach) is left, which hands its number to the next wild battle. It makes at most 10 moves to land one shiny, not counting moving ahead and keeping the chapter, and a target caught shiny drops off the list. Moves use the map's own buttons with the usual 1.5–4 second delay; other automation waits meanwhile.

Steering restarts or switches chapters repeatedly around one battle, and every caught Pokémon keeps its battle number in the save. Whether the server analyses such patterns is not visible from the client.

## Eggs

**Shiny** switches to the eggs with **Eggs** at the top.

Egg number k is shiny when the game's roll `fixedRoll('egg', k)` is under its rate: 1/512, or 1/16 when the laying parent is shiny, doubled for as many eggs as Ditto has Belue Berry charges. `fixedRoll('egg', k, 1)` picks which daycare Pokémon lays it, and it hatches as that parent's lowest form in the regions you have opened.

- **Incubator:** each egg's number, time left and, once known, whether it is shiny. Its heading counts the eggs hatched; on a linked account it carries a **Local guess** tag, or **Guesses off** once the server has disagreed with the formula.
- **Next egg**, **Next shiny** and **Shiny after that:** number, parent and species, and how many eggs away; then the next 20 eggs.

Since game v0.5.192, a game linked to an account asks the server whether a numbered egg is shiny. The tab marks those eggs **Shiny?** until the server answers, and turns predictions off once the server has disagreed with the formula. Records stay under `eggq-check`, so Egg Stargazing's carry over. The [Egg Stargazing README](https://github.com/SeaL773/pokecatch-egg-stargazing#readme) explains the method in full.

## Game Corner

The **Casino** tab only reads: it never spins, launches or exchanges anything.

**Slots.** The game always plays all five lines: its line tier starts at 3 and no control in the game changes it. Each bet (×1 to ×250) has its own spin count, shared by every Game Corner. A spin's three reels stop at `fixedRoll('slot', '<bet>x3:<count>', reel)`, so each of the 6 sequences is fixed for your trainer and moves on only when you spin at that bet. A spin costs 2,500 × the bet in money and pays its points × the bet in coins.

Each bet gets a card: its cost per spin; the spins to its next 777 and BAR on any of the five lines; the spins to its next small win, three of a kind on a line other than 777 or BAR, shown as those three symbols the way the game draws them (three Pikachu, three Magnemite, three Razz Berries), with all the coins that spin pays at that bet; and how many spins your money covers. A count is green when your money reaches that far, and a bet your money cannot spin once is dimmed. On a phone the cards become one table, a row per bet.

**Pachinko.** Every ball ends in a slot, and the hole in the middle sometimes keeps one and gives an item: the nth ball it keeps always gives the item `fixedRoll('mys', n)` draws from the game's prize table, whichever ball it was. A stone is picked among the stones the shop sells, and an Exp. Candy steps down to the largest one the shop sells. Counting from now, the tab lists the valuable items (Rare Candy, Exp. Candy XL, Starf and Belue Berries) among the next 400 balls the hole keeps, and what the next 30 give. Which ball the hole keeps, and which slot each ball ends in, is the ball's physics (`Math.random`), so shots are not forecast. The game rolls a shot by its number only to settle balls that a page reload interrupted.

## Underground

The **Mining** tab opens with the Forest Badge, like the Underground. It never sends, recalls or collects an expedition. Bays and expeditions a day come from your save and the game's settings: one bay at first and up to four once bought, each bought bay adding expeditions a day (8, then 9, 10 and 12).

**Loot is fixed by the expedition's number.** Expeditions are numbered in the order they leave, counting from your first, not by day, and each floor's loot comes from `fixedRoll('under', '<number>:<floor>')`, whatever the team: the team only decides how deep it gets. The tunnel only picks which plate, and plates drop only while Arceus is out. **Rewards ahead** lists, for each expedition left today (or tomorrow's first), the floors of its geodes within 400 floors, legendary first, from the start floor you pick.

**Today** shows the expeditions left, the next number, and each bay with its tunnel, progress and next tunnel. A bay's next tunnel is drawn by chance when its expedition leaves, so one tunnel per bay is known ahead.

**Teams.** **Work it out** first finds each of the six tunnels a first and a second team with the game's own simulation, in the game's sandbox, which saves nothing. The Pokémon that can go (party and buddy included, since sending takes them out; not those on a Candy Factory run or sent today) are ranked in each tunnel by the sum of their stats now times a type factor. The factor follows the game's type chart: each tunnel has two or three types (Water, Grass and Electric for one), and its wild Pokémon and guards all carry one of them, so it weighs how a Pokémon's own types hit those and how those hit it. The 12 strongest there each go alone; the 8 going deepest alone then go in threes, the 20 threes deepest alone together first. A number's dice decide close fights at a guard, so the 4 deepest threes go again on the next two numbers, and the deepest on average is the first team. The second team is found the same way among the Pokémon left. A three keeps to the rules of the game's team picker (`Game.holdsOne`): one of each Pokémon (a shiny one and a plain one of a kind count apart), Reshiram never with Kyurem or White Kyurem, and Zekrom never with Kyurem or Black Kyurem. Each team then starts from the floor you have opened that brings the most on those numbers: legendary geodes first, then geodes (at the shard price of the gem each opens into, a tier higher by chance: about 108, 181, 360 and 1,000 for the four tiers), then floors; it tries deeper starts as long as it still clears the floor it starts on. Both teams come from your whole PC, only to show how deep each tunnel can go: tunnels share Pokémon (one may lead several), so send what the order (below), made from these teams, says. A team shows its Pokémon, the floor it gets to on average (hover for each number) and its start floor; when several of one species show, the shiny one is marked (shiny), and hovering shows level and stat total. The tunnels the bays go to next come first, each saying which bay sends it on which number, now or later, or that the bay drawing it after this round does. A Pokémon sent since, gone from the PC or on a Candy Factory run fades, and one gone on a Candy Factory run since the teams were worked out asks to work them out again; once expeditions leave or a new day begins, work it out again for the new numbers. A full box takes a minute or two; **Stop** keeps the last result.

**Order.** What each number brings is fixed and the next expedition always takes the next number, so a strong team should wait for a number whose geodes only it reaches while weaker teams take the numbers before. Worked out with the teams, the order gives each bay whose next tunnel is known one of today's next 6 numbers, with that tunnel's first or second team and the start floor bringing the most on that very number: the simulation plays the team on that number from each start floor you have opened. The game settles an expedition with that same simulation, so as long as the team does not change, the expedition gets exactly that deep; the order its Pokémon go in makes no difference. A number the order leaves still goes later today, from a bay come back, so on each number a team counts only for what it brings beyond what most of these teams bring there (their median): what the others reach as well is no reason to wait. Of all such choices the order takes the one counting the most in all (legendary geodes, then geodes, then floors; of two alike, the one bringing more), with no Pokémon twice, the next number from a bay free now and no free bay idle while a number is open. A bay kept back waits, so each number later counts a common geode less: a bay waits only for a legendary geode most teams miss, or for more geodes than that. A bay draws its next tunnel at random as its expedition leaves, never the one it goes to nor one another bay is in or goes to next. So with three bays and six tunnels, once each bay has gone, their next tunnels are sure to be the three this round leaves out (which bay gets which is chance), and the order plans those too: a tunnel's team reaching more legendary geodes than most on a later number is kept for it, to go once the bay that drew that tunnel is back; a note says so. Then each number, in turn, looks the same way for the three going deepest in its tunnel among the Pokémon the other numbers' teams leave, and sends them when they bring more there: with a tunnel's first team gone to another number, the best of the rest often beats its second. A line at the top says which numbers to send now, in turn and from which bays, and which free bays to keep for which later numbers. Each number then shows its bay (or the bay drawing its tunnel), tunnel, team (first, second or the best three left), start floor, the floor it gets to, the floors of its legendary geodes and the loot up to there. A number no bay takes waits for a bay sent before it to come back (the bays kept for later numbers stay put). Work it out again after each one leaves: what follows may change. **Today** marks each bay with its number.

**Out now** lists each expedition out with its team, floor, return time and the loot still to come.

**Mining record** keeps each team's deepest expedition. Every expedition seen in a bay counts once, its three Pokémon as one team in whatever order they went, with the deepest floor, that run's tunnel, start floor and day, and how many times the team went. The ten deepest of the trainer playing show; the record stays in this browser.

## Battles

The **Battles** tab lists the fights you can pick a team for: legend zones whose legend you have not caught (open now, waiting for their hours, or still sealed), the next Elite tier of each legend you caught (roaming ones included), the next Elite tier of each region's league, and the gyms of the chapter you play and of the furthest one you reached; and under **Raids**, as on the game's Raids page, Arceus (the World Boss) while its shield can be hit or it can be caught, today's raids, the Pokéblock boss and the Candy Factory once open, and the Battle Tower. Tabs along the top switch between **Raids**, **Legends**, **Elite** (Elite legends), **Leagues** (Elite leagues) and **Gyms**, showing only the kinds you have fights for; Legends and Elite have a tab per region, in the game's region order, starting from the region you are in. The tabs you pick stay picked, and a dot marks the tab of a fight being worked out.

**Work it out** plays the fight in the game's own battle engine, on a copy of your save in the game's sandbox, which saves nothing and sends nothing. The fight is set up as the game starts it: a legend zone with its 4 wild battles on the way, an Elite tier with the legend alone, an Elite league with a Pokémon Center before each member, a gym from its first trainer to the leader, each with the team at full health. A run is won on the game's victory in the last fight, and lost on a defeat or when the legend flees once the team is down. Each run seeds the game's dice by its number, so every team meets the same rolls on the same run. A legend zone or Elite tier shut now by its hours or the moon is played as when it next opens, on the game's own clock, since the game sends a team out of a shut zone at its first step; the row says so.

First comes the team the game would send now: the fight's own team, else your main team, less the Pokémon the fight's rules leave out. Then the best team from your PC. The Pokémon that can fight there are ranked by the game's matchup reckoning against the foes, the one its team optimiser sorts by. The team in place (filled up with the strongest when short of a full one), the optimiser's pick and the strongest by matchup are tried first; then each place in turn takes each of the strongest, kept when it does better on the same runs. Teams keep to the game's rules, checked with its own functions: one of each Pokémon (one of each species in Elite and leagues), no Reshiram or Zekrom alongside the Kyurem the game keeps them from, at most one legendary or mythical in Elite, and only Pokémon the game lets fight there. Pokémon out on an expedition count as your PC's, faded and marked **On an expedition**; of two teams doing as well on the same runs, the one with fewer of them is kept, so it can go in now.

A result shows the team in place and the best team found, each with its chance (**Wins 98%**), or the team in place alone, marked **Already best**. The team in place shows as the game holds it: the Pokémon this fight's rules leave out are faded, and a line under the teams says who will not fight and why, for example a second legendary in Elite, or White Kyurem beside Black Kyurem (one species for the game). The chances are counted over 60 more runs, not the ones used to pick the team, and hovering one tells how many it won; 60 runs can still be a few points off, up to about 13 near 50%. A new team is offered only when it wins more of these runs than the team in place. A team in place short of a full one (five Pokémon, say) is weighed filled up with the strongest that fit, so the team offered is always full. When no team wins any of them, the fight shows 0% and **No team wins**, and the team in your PC that comes closest to winning is still offered, such as the team in place filled up to six. A search takes up to about 20 seconds; **Stop** keeps the last result.

**Work out all**, beside the list's title, works out every fight of the tab picked (under Legends and Elite, the region picked) one after another, in the list's order. The ones waiting say **Queued**, the title shows which one it is at, and **Stop** stops the rest.

**Apply**, beside the best team, writes it as the fight's team and saves, as picking it in the game does; for a gym it becomes your main team. It is off while that fight is under way, and while a Pokémon of the team is out on an expedition: hovering Apply tells when it is back, and Apply works once it is collected.

**Today's raid.** Each region the game lists for today has a row: its shiny boss, today's tries and the Master Ball gauge, or that it is caught today. A raid team is your two and two allies, each bringing a pair: the allies are those the game offers, your friends' pairs first (from the friends list the game has loaded, as its picker shows them), then its trainers'. **Work it out** plays the raid in the game's own engine on a copy of your save in its sandbox: the raid started as the game starts it, the boss fought until it falls or your side does. Your two come from your PC by the game's matchup reckoning against the boss, the allies from all offered. The team in place with the allies picked, and the strongest two with those allies and with the strongest allies, are played first; then each place, yours and the allies', takes each of the others in turn, kept when it does better: more runs won, then the boss down in fewer turns (each loop of a raid throws one ball, so a faster team throws more), then more friends. In the copy the boss's catch rate is 0 and the Master Ball gauge empty, so the ball the game throws at its fall never catches: nothing is caught, recorded or shared. **Apply** writes your two as the raid's team and picks the allies, and saves, as the game's raid picker does. Raids need you signed in to the game, which loads today's from its server when you open its Raids page; until then the row says so. Until the game has drawn a region's trainers in your save, which it does when you first open that raid there, the row says to open it once.

**Arceus.** The game reckons an attack on Arceus's shield from the team's power alone: the longer a team holds the more it deals, and how long it holds grows with its power, up to a cap. So the tab works the day out with the game's own reckoning (`WorldBoss.plan`, the one its attack plays), at the middle of its ±10% roll, with no runs. Today's attacks left are planned together, a Pokémon attacking once a day: first as the game picks each attack's team (the strongest by power not resting, one of each Pokémon), then Pokémon swap between the attacks while the day's damage grows, since past the cap a team's power adds less than it would to another. The rows show each attack's damage in order (hover for its spread and how long the team holds) and the day's total, with the game's own picks' total when they would deal less. **Current** is the team the game sends next: the one picked today, or the game's own pick, which it puts in when its World Boss page opens with none picked today. **Apply** writes the next attack's team and marks today's pick made, so the game keeps it; the attack is yours to launch in the game.

**Pokéblock boss.** The game settles the attack from the day and the team in order: each Pokémon strikes on a timetable set by its place, and the dice are seeded by the day and the team. So the tab works a team out with the game's own reckoning (`BlocBoss.plan`, the one its attack plays), exactly and with no runs: on the same day, the same team in the same order attacks just so. It shows the step the boss is raised to (Lv. 50, up to the ranks past Lv. 100); hovering it tells the share of its last bar taken and the Pokéblocks it brings. The best team of 10 is searched with its order: each place takes each of the strongest by matchup, and places swap, kept whenever the boss goes further. **Apply** writes it in that order.

**Candy Factory.** Each run is today's from floor 1 until the team falls, played in the game's own tower on a copy of your save in its sandbox, with a camp every 5 floors as in the game. Teams compare by the floor reached on average; the floor shown is the average over 12 more runs, the furthest of them on hover. A run takes a fraction of a second, so a search takes about 20 seconds. Not while a run is under way: the game keeps that run's Pokémon in a cache of its own, which a run worked out beside it would disturb, and **Apply** waits too.

Both need today's boss or type, which the game fetches from its server when you open them; until then the row says to open it once in the game.

**Battle Tower.** The game fields the team itself: of each kind the Pokémon with the highest stat total, the first six still standing; those knocked out stay out for the run, and those more than 10 levels under the floor's level cannot go. So there is no team to find, only how far it goes this week. **Work it out** plays runs of this week's tower in the game's own tower on a copy of your save in its sandbox, each until no Pokémon can go on: **Start over** from floor 1 with your whole box and, with a run under way, **This run** from its floor with the Pokémon it has left. Each shows the floor reached on average and where it starts from (the floor and how many can fight); hovering tells the runs played and the lowest and highest. Up to 30 runs each, in about 15 seconds at most. On the copy the week's record is set out of reach, so nothing played sets a record, reaches the leaderboard or posts to the news feed. The game keeps a run's Pokémon in a cache of its own; it is emptied before and after each run, so a run worked out never plays the Pokémon of the run under way, and the game reads them from the save again.

## Automation

Automation is off until you pick a mode in the bar at the bottom of the panel. One mode runs at a time; while one runs, or steering is on, the panel button shows a green dot and the header names the mode.

| Mode | What it does |
| --- | --- |
| **Off** | No automatic moves. |
| **Targets** | Replays the chapter once the run passes the last target step. Turns itself off when a target is caught. |
| **Items** | Replays the chapter after its last item step. |
| **Step N** | Replays the chapter after step N, 1–99, set in the row that opens under the bar. |
| **Queue** | Goes to the best chapter for the first catchable entry, replays until it is caught, then takes the next. |

Three switches in the **Auto** card on **Shiny** work alongside any mode:

| Switch | What it does |
| --- | --- |
| **Steer to shinies** | Within 40 wild battles of the next shiny, moves to the chapter where it lands on the species picked for it, or else on a target, waits there and restarts at the right moment. Eats a capture berry for it when its one ball needs one. |
| **Pick for me** | Within 40 wild battles of the next shiny, with no pick and no target it can land on, picks the best-ranked line in **Worth it** whose one ball holds. Change it, or cancel it and that shiny gets no automatic pick; turning the switch off drops what it picked. Off by default, since steering eats a capture berry for a pick whose ball needs one. |
| **Eat a Starf Berry when it's time** | For the first battle only the berry makes shiny, eats one at the time its row gives, or within 5 battles of it before your pace is known. Not while the active berry lasts until then. With a berry in the bag, the list of what it can be and steering count that battle as the next shiny. With this switch off, a battle you picked for, with steering on, still gets one. |

- **Timing.** Each move waits a random 1.5–4 seconds and happens on any screen while the game is not paused or catching up. After the last target or item step, or the set step, the run plays a random **N–M** more steps (**Extra steps before a replay**, under the sliders button); an empty run skips them.
- **Same controls.** On the Adventure screen, moves use the map's own button handlers; on other screens they make the same chapter or zone call without changing screens.
- **Checks.** Before each move, the script rechecks the run, targets, mode and capture status. Editing targets or the queue cancels a pending move.
- **Back to your chapter.** Steering moves to other chapters for its own ends. Once it lets go (its shiny has passed, the next is out of reach, or it gave up), **Targets**, **Items** or **Step N** goes back to the chapter it was on. Otherwise it would replay wherever steering left you, a run that never ends for the game's ↻ loop to take you back. Steering on its own goes back as well. While you are away, a run the game finishes and moves on from still counts as away, and a tab hidden before the move back hands the game's loop that chapter. A chapter you move to yourself, or another mode, keeps you where you are. The queue keeps no chapter: with nothing to hunt it goes to the newest one.
- **Auto capture.** The queue needs the game's own auto capture for everything except roamers and legend zones.
- **Empty runs.** Target replay pauses after 5 runs in a row without a target (100 for phenomenon-only targets; for chance encounters, enough runs that bad luck alone trips it 1% of the time). Switch to **Off** and back to resume.
- **Berries.** The berry switch, and steering when it needs a capture berry, click that berry in the game's Consumables box, which the Adventure screen shows, and the game's own handler eats it. After two clicks the game does not take, they stop for that battle.
- **Catches** show a banner at the top of the page, and a ★ in the tab title while the tab is in the background.

**Background tabs.** The game pauses while its tab is hidden and plays the time back when you return, so nothing can replay at the right step. If you switch away during a hunt or item replay in an older chapter, the script points the game's own chapter loop (the ↻ on the map) at that chapter and puts your loops back after the catch-up. It saves your loops in `cc-loopsBackup` first and leaves them alone if that fails; loops you change yourself in the meantime are kept. Only the tab that holds the game's lock does this. If the tab closes while hidden, the ↻ stays on that chapter until the script runs again or you turn it off on the map.

## Risks

- Automation leaves a trail. The save the game syncs holds the current run, items and money with their ledgers, every catch with its place, time and battle number, legendary capture attempts and zone wins. Session statistics report play time, badges, Pokédex counts, trainer tag and feed events.
- Replaying much faster than by hand can stand out, and the random wait does not hide automation. Steering shinies restarts or switches chapters repeatedly around one battle.
- Every 5 seconds the game checks that its clock and timer functions are native and records any failure in the save. The script replaces none of them, but its `Object.freeze` hook, panel, page flag and storage keys are visible to any code on the page, and a later build could look for them.
- In v0.5.191 the game removed a one-click chapter restart it had just added, citing an exploit it did not describe. Restarting from Progress, which the script uses, is still offered.
- What the server checks is not visible from the client. Nothing here guarantees against detection or penalties.

## Server tool warning

The server can send a warning that names a tool and sets a ban date; the game keeps it in the save and shows a red banner. As soon as the script sees either, it stops: it cancels pending moves, clears its automatic modes, restores your chapter and League loops, removes its panel and records `seal-pc-off` in this site's storage. Egg Stargazing reads the same key, so either script turns both off. A static notice stays for a random 2–5 minutes, then the page reloads to drop the module hook; nothing runs in between, and the random wait hides nothing. While the flag exists, the script exits at startup.

If the flag cannot be saved, the script stays stopped in that page and says so instead of reloading; uninstall it in your manager. Neither script can uninstall itself, and turning off does not undo a warning or a ban. The banner names the cause as an extension or tool connected to the game that overloads the server; what the server bases a warning on is not visible from the client.

## How it works

**Build check.** The script starts at `document-start` and waits up to 3 minutes for the game's main script. It runs only on the verified game v0.5.22: `window.BUILD === 'ad27572ea1'`, with a main script from the game's own `/bundle/app.<10 hex digits>.js`. The game rebuilds that file under a new name on every deploy, even one that only changes settings in `boot.js`; every one seen under this build differed only in its re-obfuscated domain-lock code. Anything else, such as another build, a main script from elsewhere, a missing build, a late start or a timeout, leaves it off with a console warning in English and Chinese and nothing in the game. Until the check passes it creates no globals and touches no storage. There is no network version check and no override. The check compares the build and where the main script comes from, not its contents, so a game change released under the same build would go unnoticed.

**Game access.** Once the check passes, the script catches the moment the game freezes its module table with `Object.freeze` and keeps a read-only reference through a stable proxy. It uses the game's own encounter tables, phenomena, clock, weather and forecast. The Shiny and Casino tabs read the game's seeded roll (`fixedRoll`), its shiny rate and its shop lookups; they call nothing that draws a random number, spins, launches or spends. For what a shiny can be later, the Shiny tab sets the game's clock (`Game.setClock`) to each moment it looks at in the next 24 hours while it reads the encounter tables and the weather, and sets it back before anything else runs; it does not while the game has set its clock itself, as when catching up. The Mining tab reads the expedition rolls the same way; only when you press **Work it out** does it run the game's own `Underground.simulate`, which plays in the game's sandbox and saves nothing. It never sends, recalls or collects. The Battles tab runs the game's own battle engine only when you press **Work it out**, on a copy of the save in the game's sandbox, which saves nothing (for the Battle Tower it also empties the game's cache of a run's Pokémon before and after each run, which the game fills from the save again); today's raids are read from the game's Raids module on such a copy too, as its getters set their record up in the save, and Arceus's attacks are reckoned with the game's own `WorldBoss.plan`, which changes nothing. **Apply** writes the fight's team (for a raid also the allies picked, for Arceus today's pick marked made) and saves, like the game's team pickers. Drops read the save's own counters and the team's levels, converted with the game's EXP table. Automatic moves call the game's own chapter switch, restart and zone fight; the berry switch clicks the berry in the game's Consumables box, whose own handler eats it. The button and panel mount inside the game's `#app` container.

## Privacy

- **No save edits.** It reads the running game and writes nothing to the save on its own. Changes go through the game's own controls: chapter and region switches, legend zone entry (the game heals your team and saves, as from the map), the chapter loop, and **Apply** on the Battles tab, which sets a fight's team (and a raid's allies) as the game's team pickers do and saves.
- **Own keys only.** Settings, the queue and the drop count live under `cc-*`. Pokémon names are cached under `eggq-names-*` and egg check records under `eggq-check`, both shared with Egg Stargazing, as is `seal-pc-off`. It reads the game's language setting (`pokecatch.lang`). To tell whether the game is linked to an account, it checks that the game's `pokecatch-cloud-user` and sign-in session keys exist, without storing, showing or sending their values.
- **Checked input.** Save data, imported saves included, and stored settings are validated before use; anything malformed is skipped or reset to its default.
- **Same site, plus an update check.** Names come from the game's own language files, downloaded only from `pokecatch-online.app`; sprites and item icons are the game's images, and the panel's own pixel icons are embedded in the script. The only other request is the update check: with **Auto update check** on (the default), it asks GitHub's API for this script's latest release (`api.github.com/repos/SeaL773/pokecatch-catch-compass/releases/latest`) at most every 6 hours, and **Check now** asks at once; both without cookies or referrer. GitHub sees your IP address and, as with any cross-site request, the game's address; scripts on the game page can see the request too. Turn the automatic check off in Settings. No analytics.
- **Debug flag.** Setting `cc-debug` to `1` exposes the game's module table as `window.__ccNS` for development, where any script on the page can reach it. Leave it unset.
- **Scope.** `@grant none`. It matches `pokecatch-online.app` and `pokecatch-online.pages.dev`, and runs only on the first; the second redirects there.

## Troubleshooting

- **No button after a game update.** Unknown builds stay off until a compatible update arrives at the same install link. Check for updates in your manager, then refresh the game. The browser console says why the script stopped.
- **Installed while the game was open.** Refresh so the script starts before the game.
- **Not tracked:** events, leagues, the tower, and legend zones you enter yourself.
- Something else broken on a supported build? [Open an issue](https://github.com/SeaL773/pokecatch-catch-compass/issues).

## License

[MIT](LICENSE) © 2026 [SeaL773](https://github.com/SeaL773)

---

<div align="center">
<sub>Made by <a href="https://github.com/SeaL773">SeaL773</a>. Not affiliated with Poke'Catch, Nintendo, Game Freak, or The Pokémon Company.</sub>
</div>
