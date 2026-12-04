<div align="center">

<img src="https://pokecatch-online.app/assets/items/poke-ball.png" width="72" alt="Poké Ball">

# PokeCatch Tools

**Replays that hunt for you, the next wild shiny, every egg ahead, and the Game Corner's sequences.**

A helper userscript for [Poke'Catch](https://pokecatch-online.app/). Formerly Catch Compass; Egg Stargazing is now its Eggs tab.

**English** · [简体中文](README.zh-CN.md)

<br>

[![Install PokeCatch Tools](https://img.shields.io/badge/Install-PokeCatch%20Tools-f4c430?style=for-the-badge&logo=tampermonkey&logoColor=f4c430&labelColor=1c2030)](https://raw.githubusercontent.com/SeaL773/pokecatch-catch-compass/main/pokecatch-catch-compass.user.js)

![Tampermonkey](https://img.shields.io/badge/Tampermonkey-supported-45c4d9?style=flat-square)
![Violentmonkey](https://img.shields.io/badge/Violentmonkey-supported-45c4d9?style=flat-square)
![Automation](https://img.shields.io/badge/automation-opt--in-8b7be8?style=flat-square)
[![License](https://img.shields.io/github/license/SeaL773/pokecatch-catch-compass?style=flat-square&color=6b7594)](LICENSE)

<br>

<img src="docs/chapter-en.png" width="260" alt="Chapter tab: Boulder Badge at step 8 of 20, Caterpie and Pikachu targeted, the last target at step 14">
&nbsp;
<img src="docs/queue-en.png" width="260" alt="Queue tab: Pikachu queued and catchable in Boulder Badge, the run's target steps marked">
&nbsp;
<img src="docs/casino-en.png" width="260" alt="Casino tab: for every slot bet on 5 lines, the cost per spin and the spins to the next 777 and BAR">

<sub>Chapter targets, the catch queue, and the slot sequence of every bet.</sub>

</div>

---

## Install

1. Get a userscript manager: [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/).
2. Click **[Install PokeCatch Tools](https://raw.githubusercontent.com/SeaL773/pokecatch-catch-compass/main/pokecatch-catch-compass.user.js)** and confirm in the page your manager opens.
3. Open or refresh [Poke'Catch](https://pokecatch-online.app/) after installing. On a supported game build, a Poké Ball button appears in the bottom-right corner.

Updates arrive automatically through your manager.

- **Coming from Catch Compass:** nothing to do. The automatic update renames the installed script and keeps your settings, targets and queue. If you install from the link above instead, your manager may add it as a second script; delete the old Catch Compass entry. Only one copy runs on a page, whichever starts first.
- **Coming from Egg Stargazing:** uninstall it in your userscript manager. From v1.6.0 it stands down by itself whenever PokeCatch Tools runs, and its server-check records carry over to the Eggs tab.

> [!TIP]
> On Chrome or Edge, if nothing happens after installing, open the extension's details page and turn on **Allow User Scripts**.

## What you see

Seven tabs. **Chapter**, **Queue**, **Roam** and **Shiny** share a current-run card; **Dex** browses the Pokédex itself; **Eggs** and **Casino** stand on their own. The panel keeps one fixed height (smaller only on short windows), with longer lists scrolling inside it.

| Section | Shows |
| --- | --- |
| **Current run** (Chapter, Queue, Roam, Shiny) | The current chapter, step, time and weather, with target steps and replay point marked (item steps while item replay is on). The line names the current hunt and follows queue automation first, then item replay or chapter targets; without automation it previews the selected tab. |
| **Encounter preview** (Chapter, Queue, Roam, Shiny) | Upcoming wild and static steps with names and levels. Existing enemies, fixed encounters and placed roamers are **Known**; calculated encounters are **Expected**. Random evolution stages show conditional percentages. Expand or hide the list; the setting is remembered. |
| **Catchable now** (Chapter tab) | Every Pokémon the chapter spawns right now. Green dots and faded icons follow the game's current-ownership Pokédex, not historical regional catches. Pokémon that need another time or weather sit in a second row; phenomenon-only species carry a phenomenon icon. |
| **Queue** | Your priority list of Pokémon to catch, and where each one can be caught right now. |
| **Roam** | Your unlocked roaming legendaries, the chapter each one is in, the minutes until it moves, and a button to add it to the queue. |
| **Dex** | The whole national Pokédex by default, or the current region's Pokédex, all opened regions, or any single region, including one you have not opened yet. Filter by status (all, missing, owned, no longer owned, never registered), search by name or number, narrow by type and include alternate forms; a progress line counts owned entries in the selection. Rows are compact: expand one for its sources, or click it to open the game's own Pokédex card. Add individual missing entries or queue everything missing and huntable in the selection. Forms you can evolve from a huntable lower form queue that lower form instead. Fixed encounters and legend zones can be queued too; every other missing species names the way the game hands it out. |
| **Shiny** | The next wild shiny: its battle number, when it comes at your pace, what a shiny berry changes, the catch chance its one ball needs, and the chapter steps a fresh run would put it on. Shiny targets are picked here. See [Wild shinies](#wild-shinies). |
| **Eggs** | The incubator, the next egg and the next shiny egg with parent and species, the next 20 eggs, and how the server's results compared. See [Eggs](#eggs). |
| **Casino** | Slots: each bet's next 777 and BAR, its next 12 spins and where to stop. Pachinko: the prizes of the boxes ahead. See [Game Corner](#game-corner). |

Click a Pokémon in **Chapter** to set a replay target. Add to **Queue** through **Dex**, name/number search, or **+ Add to queue** on a game Pokédex card (click again to remove). Drag ⋮⋮ to reorder. Each species is queued once; its stored region is a hunting destination, not a separate ownership requirement. A source in the current region is preferred, otherwise the best open-region source; roamers belong to their own region. The queue travels automatically; see [Automation](#automation).

In **Queue**, click **Sort by location** to group hunting destinations once: the current region first, then other regions in their existing order; within each region, the current chapter first, then chapter order. Available destinations use the same encounter-rate/overlap choice as hunting; waiting entries use their first unlocked source, and entries without a source go last in their region. Caught entries go to the end. Equal-destination entries keep their relative priority. Sorting preserves every entry and its region, saves the new order, and cancels any move scheduled for the old order; it does not enable automation. Manual dragging still works. Weather changes and moving roamers can change the best destination later; click again when you want to regroup.

The preview is read-only and assumes you continue along this run. It recalculates from the current encounter counter, time, weather, Pokédex and active encounter berries; a catch, berry expiry, time change or route switch can change later results. An enemy already generated with a berry in effect is shown as it is and not boosted again. It does not advance the counter, start a battle, simulate the run or write the save itself. It reads the weather through the game's own lookup; like the game's weather refresh every 30 seconds, that lookup lets the game move a roaming legendary whose time is up, at most 30 seconds before the game's own refresh would. Evolution percentages are conditional on the predicted base encounter, not the whole route's spawn rates. It does not predict capture success or shiny status. Yellow route marks still mean a target is in the encounter pool, not that it will definitely appear; automation continues to use those pools, never the forecast.

## Fill the Pokédex

Open **Dex**, choose a region scope and the missing status (optionally narrowing by search, type or forms), then add individual entries or click **Queue … huntable species**. Bulk addition covers the whole filtered list, not just the visible page, but only its missing, huntable entries: owned entries are never queued, even when the filter shows all or owned entries. It appends in Pokédex order without changing existing priorities. Open **Queue** and enable **Hunt the queue automatically**, with the game's auto capture on. Adding entries alone does not enable automation.

The default national scope covers every national species, plus unique event forms. The current-region, opened-regions and single-region scopes follow those regions' Pokédex ranges. Browsing a region you have not opened shows its species and sources but does not make it a destination: the queue still skips unopened regions until you have been there. With forms included, alternate forms whose base species is in the scope's range are listed with it. A numeric search matches that exact number (a leading `#` is allowed); any other text matches the displayed or internal name.

Owned and missing status, and ordinary queue completion, use the game's `Game.inDex(id)` current-ownership check, including Pokémon the game counts in daycare, the underground and pending trades. Historical `S.dex` records alone are not completion. A lower form lost to evolution therefore appears as **No longer owned** and can be hunted again; a Pokémon still owned in another region does not need recatching just for this list. Entries left in the queue become pending again if that form is lost; remove finished entries if you do not want that behavior.

Only species with an unlocked regular/phenomenon encounter source, a fixed encounter in an unlocked chapter, a legend zone in an opened region that is not permanently spent, or an available, uncaught roamer are bulk-queued, either themselves or as the lower form described below. Time/weather-dependent sources can be queued and wait as usual; so can fixed encounters still waiting for items, registrations or a story event, and legend zones the game has not opened yet. A historically registered Deoxys form cannot be caught again from its zone and is excluded from bulk addition even if no longer owned. See [Fixed encounters and legend zones](#fixed-encounters-and-legend-zones).

Every other missing species lists all its acquisition methods, read from the same tables as the game's own Pokédex "where to find" list: story gifts (a calmed spirit's too), story eggs, revived fossils, eggs found on a route (with their badge, hatch-count and weather conditions), town trades, Game Corner prizes, daycare eggs, honey trees, daily spots, the weather Castform's forms hatch in, Arceus plates and the world boss. Wild and fixed encounters in chapters you have not reached are listed alongside these methods, not instead of them. Opened, unspent methods come first, then unopened methods, then claimed or starter-incompatible ones. Hints identify one-time rewards, choices of one out of two or three, and starter-specific branches; a claimed gift is not offered again if you later lose that Pokémon, but other unclaimed gifts remain listed. Porygon's Sinnoh gift therefore does not hide Kanto's 600-coin Game Corner prize. These are listed only, never automated. Alternate forms are listed only with forms included; search and Pokédex cards can still queue specific forms. Captured roamers are never re-hunted. The helper does not breed, evolve, de-evolve, use items, change family retention settings, or edit the game save.

### Evolve instead of hunting evolved forms

Evolved forms mostly appear as rare wild evolutions, so a missing form you can get by evolving a lower form with a source queues that lower form instead; the row shows the steps, for example *Catch Caterpie and evolve it (Lv 7 → Lv 10)*. With several lower forms, the one needing the fewest items wins, then the lowest stage. Level-up chains always qualify. A chain that needs an item (most evolution items cost 100,000 or 500,000 in the game's shop) qualifies only when the form has no source of its own, so a catchable form is never swapped for a purchase. Family links the game does not evolve, such as Porygon2, are not treated as evolutions.

The lower form stays in the queue after you own it: when you evolve it away, the queue hunts it again. The game's own auto capture also keeps extra lower forms while the family still needs them and turns further duplicates into family candies. Evolving is up to you. **Use lower forms (N)** in **Queue** applies the same rule to entries already queued: each pending evolved form becomes its lower form in place, or is dropped when that lower form is already queued. Caught entries and roamers stay; search or a Pokédex card still adds an evolved form directly if you prefer hunting it.

## Reading the panel

| Mark | Where | Means |
| --- | :---: | --- |
| ![Target](https://img.shields.io/badge/Target-f4c430?style=flat-square) | Route | This step can spawn a target; with item replay on, an item step. |
| ![Catchable](https://img.shields.io/badge/Catchable-333a52?style=flat-square) | Route | This step can spawn something, but no target. |
| ![Replay point](https://img.shields.io/badge/Replay%20point-4cc96a?style=flat-square) | Route | The run restarts after this step. |
| Phenomenon icon | Route | A phenomenon on this step: bright for a wild Pokémon, faded for an item. Hover for the kind. |
| **▶ Chapter** | Queue | Being hunted right now. Hover for how often it comes there. |
| **Region · Chapter** | Queue | A chapter in another region; going there changes region. |
| **Moving…** | Queue | A queued roaming legendary between chapters. |
| **Chapter** in green | Queue | Catchable there right now. |
| Condition icon + **Chapter** + time | Queue | Spawns there, but only at another time of day, weather, tide or season. The time is when that is next expected within 24 hours; without a time, not within 24 hours. |
| **—** | Queue | Not in any chapter you have unlocked in its region. |
| **Zone · condition** | Queue | A legend zone and what the game says it waits for, in the game's words; green while it is open. |
| **Needs …** + **Chapter · spot** | Queue | A fixed encounter still waiting for items, registrations or a story event. |
| **Region** | Queue | Its region is not open yet; hunted once you have been there. |
| **✓** | Queue | Caught. |
| Phenomenon icon + **Chapter** | Queue | Only a phenomenon gives it there. Rare. |

## Phenomena

Rustling grass, dust clouds, passing shadows and rippling water (Unova only for now). Every node of a run is fixed when the run starts, so a phenomenon is visible on the route from step 1. Hovering shows whether it is *Wild · Dust cloud* or *Item · Dust cloud*. Which Pokémon a wild phenomenon gives is only drawn when the battle starts; the icon cannot tell.

Target a Pokémon only a phenomenon gives, such as Drilbur from dust clouds, and the automation follows the same routine you would: a run without a wild phenomenon of that kind, or with only an item one, replays right away; a run with one plays through it, then replays. In the game's settings, each step with wild Pokémon gets a phenomenon 5–10% of the time and one in five is an item; a wild dust cloud then gives Drilbur 5% and Excadrill 1% of the time. Like the game's Pokédex, only the species a phenomenon adds are tracked.

## Roaming legendaries

Beating a region's Champion releases its roaming legendaries: Raikou, Entei and Suicune in Johto, Latias and Latios in Hoenn, Mesprit in Sinnoh, Tornadus and Thundurus in Unova. Each stays in one chapter of its region for 15 minutes (30 while a Rowap Berry is active), then the game moves it to another chapter at random. The next chapter is only drawn at the moment it moves, so nobody can predict it; the game's own map also shows where each one is now.

The **Roam** tab lists the ones you have unlocked, the chapter each one is in, and the minutes until it moves. **+ Add to queue** puts one in the queue; Pokédex cards and the queue search do the same, and a roamer always belongs to its own region wherever you add it. With **Hunt the queue automatically** on, the queue hunts it like any other entry, in queue order:

- goes to its chapter and replays after the last catchable queue target in that run, plus the extra steps set at the bottom; with auto capture off, ordinary targets do not extend this route;
- follows it when it moves; if the current run still holds it ahead, plays that encounter first; while it is between chapters, waits for it to land;
- allows up to 5 consecutive replays of runs without that roamer; if the next run still lacks it, tries the next eligible entry until it moves. Other queued species appearing or being caught do not reset this count;
- once it is caught, moves straight on to the next entry; with nothing left, heads back to your newest chapter.

The game always throws a ball at a roamer, so a queued roamer is hunted even with the game's auto capture off. Like every queue entry it is hunted from whichever region you are in: when its turn comes, the queue travels to its chapter.

To catch it you have to win the battle first: it is level 100 or the level of your highest Pokémon, whichever is higher (up to the level cap). Each win gives one 4% catch chance, raised by capture boosts. If you have a Master Ball, the game uses it by itself, whether or not its auto capture is on; with a full PC, no ball is thrown.

## Fixed encounters and legend zones

**Fixed encounters** sit on a chapter's path: Snorlax, Sudowoodo, Electrode, Rotom and its appliance forms, Spiritomb, Axew and others. The queue treats one as a source in its chapter once the game would build it into a run: no catch through it yet, the story event before it done, the items it costs in your bag (the game spends them only on a catch), the species it wants registered, the right time of day, its weather (read for the encounter's own climate) and, for Rotom's forms, a 25% chance per run. Time and weather wait and are forecast like route conditions. Items, registrations and story events show on Queue and Dex with your progress and wait for you. When a run can hold the targets only by such a chance, the empty-run guard allows enough runs that bad luck alone trips it 1% of the time (17 at 25%). As in the game's Pokédex, a spirit battle (it ends in a gift) and a shiny one-off are not sources.

An ordinary fixed encounter already generated at or ahead of your current step remains a source for that run, even if the time, weather or prerequisites have changed: the queue plays through it first. Once you pass it or start another run, it is no longer kept as a source just because it was there before. Item requirements are read from the destination's wallet and bag, including the other side of a separated expedition; this lookup leaves your current wallet unchanged.

**Legend zones** are the legendary panels on the map. Queue a zone's legendary from Dex, search or a Pokédex card, and the entry shows the game's own condition text and progress for the zone (in the game's language, for example *Catch every Ice-type Pokémon 0/4*), its opening time, or this week's form. With **Hunt the queue automatically** on, when the entry's turn comes and the game calls the zone open (its condition met, its time or moon window open and, for a zone with weekly forms, that Pokémon's week), the queue goes in with the map's own fight call. It never reads a wall inscription for you, never enters an elite round, and leaves the world boss alone. Inside, the game repeats the zone by itself, win or lose, until that Pokémon is caught or the zone's window shuts, then returns to the chapter you came from; the queue only watches. The game always throws a ball in a zone, so its auto capture setting does not matter there.

- A zone entry holds the queue until it is caught or given up: put entries you want first above it.
- If 5 runs in a row end without a single throw at the legendary (your team keeps losing before it), the queue goes back to the chapter the zone came from and passes that Pokémon over until you switch **Hunt the queue automatically** off and on.
- Removing the target from the queue while automatic hunting is still on returns from a queue-entered zone to its original chapter after the usual delay, without marking that Pokémon as given up. Before leaving, the queue checks that it still owns this zone run and that the target is still absent.
- Switching queue hunting off inside a zone leaves you in it, and the game keeps repeating it. After a page reload, a zone the queue had entered counts as yours, and the queue waits until it ends.
- A weekly-form zone such as Deoxys cannot give a form already in your historical Pokédex, even if you no longer own it. The panel marks it as no longer catchable, never open, and Dex does not bulk-queue it. Ordinary zones without this form restriction can still be hunted again after losing their Pokémon.
- The game counts each capture attempt on a legendary in the save (`legTries`, kept on the Pokémon once caught) and records zone wins; when you are signed in, it submits the winning team to its zone board (`Cloud.raids.zoneSubmit`), exactly as for a zone you play by hand. Automated runs leave the same records, and the random delay does not hide them.

## Item steps

Each route marked with items gets an item step in about 70% of runs (always while a guaranteed route loot is due), at a random place among that route's steps. Towns can add an item or money event in front of the Pokémon Center, story finds come back every run until collected, and an item phenomenon counts too. What a route's item step gives is drawn when the run reaches it: berries (some need badges), money or an evolution stone. Each kind of stone comes once per region, after that it turns into a little money. Town item events are often Exp. Candies. Some routes add rarer loot of their own, such as the Prism Scale or the Adamant and Lustrous Orbs, some of it only under conditions.

With **Replay the chapter after its item steps** on, the route card marks the current run's item steps and its replay point. Once the run passes the last item step and the random **N–M** extra steps set at the bottom, the chapter replays; a run without any item step skips those extra steps and replays without playing on, still after the usual random delay. Chapters where no route can hold an item step right now (League chapters, or day, night and tide routes at other times) are not replayed, and 10 runs in a row without an item step pause it in that chapter until you turn it off and on. A one-time find near the end of a chapter, such as the one at the Pewter Museum, keeps every run going until you have collected it. Catching a chapter target only shows the banner; item replay keeps going.

The game limits town events itself: a run gets one at most every 2 minutes, and runs started by a restart or chapter switch, which replays use, at most every 10 minutes, so replaying does not bring more of them. While the tab is hidden, the game's own chapter loop takes over as described under [Automation](#automation); the catch-up the game plays when you return keeps items other than stones only half the time. The game records every item it gives in the save's item ledger (an `itemSince` snapshot plus `stats.itemIn`), and the server can lower item and money counts and remove Pokémon through messages the game applies. In v0.5.191 the game removed a one-click chapter restart it had just added, citing an exploit it did not describe; restarting from Progress, the handler PokeCatch Tools uses, is still offered. What the server checks is not visible from the client. Replaying much faster than by hand can stand out, and the random wait does not hide automation.

## Wild shinies

Each wild battle of a chapter run takes the save's next wild-battle number as it starts; free roamers, events and legend zones take none. That number decides the battle through the game's seeded roll for your trainer (`fixedRoll`): whether it is shiny (under the region's shiny rate, doubled once that region's Pokédex is complete, times an active shiny berry), which species the step draws, and whether the single ball thrown after a won wild battle holds. Only the evolution stage is random. The **Shiny** tab reads these rolls; it never takes a number.

- **Next wild shiny:** its battle number, how many wild battles away it is, and when, at the pace this page saw over the last hour.
- **Shiny berry:** with one active, when the shiny comes after it runs out; otherwise how far the strongest shiny berry would bring it forward, and whether one berry lasts that long.
- **The ball:** the capture chance that battle's ball needs. It holds when the species' chance (the game's capture rate, times an active capture berry) is higher; the kind of ball makes no difference.
- **Where it lands:** a fresh run numbers its wild battles in step order, so a restart or chapter switch decides which step the shiny falls on. The tab lists the chapter steps it can land on, with the species each one draws and, for your targets, whether the ball holds.

Search to add shiny targets. With **Steer shinies to the targets** on, and the game's auto capture on, once the next shiny is at most 40 wild battles away the helper keeps the current run if the shiny falls on a target there, or restarts or switches chapters so a fresh run puts it on the step that gives a target most often. A shiny battle of another species already under way is left, which hands its number to the next wild battle. It makes at most 10 moves for one shiny, and a target caught shiny drops off the list. Moves use the map's own buttons with the usual 1.5–4 second delay; other automation waits meanwhile.

Steering means repeated restarts or chapter switches around one battle, and every caught Pokémon keeps its battle number in the save. Whether the server analyses such patterns is not visible from the client.

## Eggs

The **Eggs** tab is Egg Stargazing, merged. Egg number k is shiny when the game's roll `fixedRoll('egg', k)` is under its rate: 1/512, or 1/16 when the laying parent is shiny, doubled for as many eggs as Ditto has Belue Berry charges. `fixedRoll('egg', k, 1)` picks which daycare Pokémon lays it, and it hatches as that parent's lowest form in the regions you have opened.

- **Incubator:** each egg's number, time left and, once known, whether it is shiny.
- **Next egg** and **next shiny egg:** number, parent and the species that hatches, and how many eggs away the shiny one is; then the next 20 eggs.
- **Record:** eggs hatched, and how the shiny results the server decided compared with the formula.

Since game v0.5.192, a game linked to an account asks the server whether a numbered egg is shiny. The tab marks those eggs as guesses until the server answers, and turns predictions off once the server has disagreed with the formula. The records stay under `eggq-check`, so Egg Stargazing's carry over. The [Egg Stargazing README](https://github.com/SeaL773/pokecatch-egg-stargazing#readme) explains the method in full.

## Game Corner

The **Casino** tab is read only: it never spins, launches or exchanges anything.

**Slots.** Each bet multiplier (×1 to ×250) and line count (1, 3 or 5 lines) has its own spin count, shared by every Game Corner. A spin's three reels stop at `fixedRoll('slot', '<bet>x<tier>:<count>', reel)`, so each of the 18 sequences is fixed for your trainer and moves on only when you spin that pair. A spin costs 2,500 × the multiplier in money, whatever the lines, and pays its points × the multiplier in coins.

For the chosen line count, the table lists each bet's cost, the spins to its next 777 and BAR (green when your money covers that many) and how many spins your money covers. Click a row for that bet's next spin, its next 12 spins, and where to stop for each jackpot, with the money spent and coins won up to it. Averaged over every reel stop, a spin pays 0.46 (1 line), 1.39 (3 lines) or 2.31 (5 lines) × the multiplier in coins, the same figures the game computes. Knowing the sequence does not raise that average; it tells you when to stop.

**Pachinko.** A ball that drops into a cup opens a box, and box n always holds the prize `fixedRoll('mys', n)` draws on the game's prize table, whichever ball got there. A stone is picked among the stones the shop sells, and an Exp. Candy steps down to the largest one the shop sells. The tab lists the valuable boxes (Rare Candy, Exp. Candy XL, Starf and Belue Berries) among the next 400, and the next 30 boxes. Which ball finds a cup, and what the holes at the bottom give, is the ball's physics (`Math.random`), so shots are not forecast; the game rolls a shot by its number only to settle balls a page reload interrupted.

## Automation

Every switch is off until you turn it on. Saved switch settings are kept, but cannot activate automation when the build check rejects the page.

| Switch | What it does |
| --- | --- |
| **Replay the chapter after the targets** | Once the run passes the last step with a target, replays the chapter. Turns itself off when a target is caught, even if that species is also queued. Allows up to 5 consecutive empty-run replays (100 for phenomenon-only targets), then pauses if the next run is still empty. |
| **Replay the chapter after its item steps** | Once the run passes its last item step plus the **N–M** extra steps, replays the chapter; a run without one replays at once, after the usual delay. Turning it on turns target replay off, and the other way round. Skips chapters whose routes cannot hold item steps now, and pauses after 10 runs in a row without one. See [Item steps](#item-steps). |
| **Hunt the queue automatically** | Goes to the best chapter for the first Pokémon in the queue that can be caught right now (roaming legendaries, fixed encounters and legend zones included), in any region you have opened, replays there until it is caught, then moves on. With nothing catchable, heads back to your newest chapter to keep progressing. |
| **Steer shinies to the targets** | On the Shiny tab: keeps the run, or restarts or switches chapters, so the next wild shiny lands on a target's step. Works up to 40 wild battles ahead, at most 10 moves per shiny, and needs the game's auto capture. See [Wild shinies](#wild-shinies). |

Every move waits 1.5 to 4 seconds and happens on any screen while the game is not paused or catching up. On the Adventure screen it uses the same handlers as the map's buttons; on any other screen (Events, Shop, Team and so on) it makes the chapter or zone call those handlers make, so the game stays on the screen you are using. A random **N–M** extra steps follow the last target, or the last item step during item replay; a completely empty run skips those extra steps, not the random delay. Changing **N–M** cancels a pending replay and redraws this run's extra steps. Before acting, the script rechecks the current run, targets, automation mode and capture status. Editing targets or the queue cancels the pending move. The queue needs the game's own **auto capture** turned on for everything except roaming legendaries and legend zones. When a target is caught you get a banner at the top of the page, and a ★ in the tab title if the tab is in the background.

**Order and waiting.** Entries are taken in queue order. One that cannot be caught right now (another time of day, weather, tide or season) is passed over for the next one that can, and the queue comes back to it once its condition holds. The panel shows when that is expected within the next 24 hours: day phases, tides and seasons follow the clock (the game keeps its first chapter in daytime until you clear it), and the weather comes from the game's own hourly forecast for each step. Where a roaming legendary goes next is only drawn when it moves, so that cannot be forecast.

**Choosing the chapter.** When an entry can be caught in several chapters, the queue goes where it comes most often per battle played: its share of the encounters at each step times that step's wild Pokémon, divided by the battles a run plays up to the replay point. A chapter that has it early beats one where the run has to go further for the same share. Other queued Pokémon that the same runs can give count half, as long as the first one keeps at least half its best rate there, so overlapping entries are caught together. The current chapter stays unless another one is more than 10% better.

**Encounter rates and berries.** Encounter shares on the route, in Queue and in the preview are the game's encounter weights, normalized after applying the encounter berries active for the destination: a rare berry raises rare-tier species, and a Pokédex berry raises species not yet registered in the destination region's own catch record (historical registration, not current ownership). Berries count only while active, so an expiry changes the rates at once. During a separated expedition, an old-side berry does not apply in the new region, as in the game. Fixed encounters and the species a wild phenomenon adds keep their own chances and are not multiplied, because the game applies no such berry there. An encounter rate is not a catch chance: the catch chance does not depend on the place, and the game takes it from the species and your capture boosts. Capture berries change only that chance and are never counted as encounter boosts.

**Regions.** Going to another region uses the game's own chapter switch. Separate wallets, bags, teams and team sets apply only while a new-region expedition is still separated (`S.link` exists): switching between the new region and the old regions swaps those two sides. The old side's berry boosts do not apply on the new side. Completing that expedition's League triggers the game's reunion, merges money and items, and removes `S.link`; travel between completed regions then keeps the shared wallet and bag, and berry boosts are no longer blocked by that separation. You do not need to finish every region first. During a separated expedition, a weak team or missing balls can still interrupt hunting. Unopened regions are skipped.

**Newest chapter.** While you are pushing your newest chapter in an opened region, the queue lets the run in progress finish and leaves right after, at any step of the next run. With nothing catchable, it goes back to that newest open-region chapter unless it is a league. An `unlocked` chapter in a region you have not departed for is not a destination; use the game's departure flow yourself.

**Background tabs:** the game pauses while its tab is hidden and plays the time back when you return, so nothing can replay at the right step. If you switch away while an active hunt or item replay is running in an older chapter, PokeCatch Tools cancels any pending move, points the game's own chapter loop (the ↻ on the map) at that chapter, and puts your loops back once the catch-up has run. A paused game, an empty-run guard pause, item replay in a chapter it skips, or queue mode with auto capture disabled (unless it is hunting a roaming legendary) does not start this handoff. The guard's pause message stays visible; toggle that switch off and on, or change the chapter targets, to resume.

Your original loops, including League loop keys, are saved under `cc-loopsBackup` together with the trainer they belong to. If that backup cannot be saved, the helper leaves your loops untouched. Only the tab that holds the game's lock may automate, hand off or restore loops, or consume the shared backup; losing the lock while waiting for catch-up also cancels restoration. Loops are put back only for the same trainer, and only while they are still the ones PokeCatch Tools set; if you changed them yourself in the meantime, yours stay. If you close the tab while it is hidden, or the next load is an unsupported build, the ↻ stays on that chapter until PokeCatch Tools runs on a supported build again or you turn it off on the map.

## Server tool warning

The server can send a warning that names a tool and sets a ban date. The game keeps it in the save and shows a red banner at the top of the page. On detecting either, PokeCatch Tools immediately stops work without waiting for you: it cancels pending moves, clears its saved automatic modes and legacy roaming lock, restores eligible backed-up chapter and League loops while holding the game lock, stops its observers and timers, removes its normal UI, and records `seal-pc-off` in this site's storage. Egg Stargazing reads the same key, so either script disables both. Only a static shared notice remains; PokeCatch Tools reloads after a randomly selected 2–5 minutes to remove its module hook. No hunting, replaying or prediction continues during that grace period. Browser timer throttling can postpone the reload, but cannot resume plugin work. Later starts exit immediately while the flag exists. Random cleanup timing does not hide the script or prevent detection or penalties.

Both scripts reuse one notice deadline. If the off flag cannot be saved, PokeCatch Tools stays stopped in this page, shows an explicit storage-failure notice and skips automatic reload; uninstall manually when you see it. It also removes its automatic-mode settings so that, when deletion succeeds, a later reload cannot silently resume the old hunt after the game's warning expires. If storage itself is unavailable, persistent disablement cannot be guaranteed. A tab displaced by another game tab, or one unable to confirm that it holds the game lock, also skips the reload, so it cannot take the active tab's game lock.

Neither script can uninstall itself; remove them in your userscript manager. Turning off does not undo a warning or a ban. The game's banner names the cause as an extension or tool connected to the game that overloads the server; what the server bases a warning on is not visible from the client.

## v3.0.0 changes

- Renamed to **PokeCatch Tools** (PokeCatch 工具箱). Same install link; settings, targets and queue carry over.
- **Eggs** tab: Egg Stargazing merged in, with its server-check records. Uninstall Egg Stargazing; from v1.6.0 it stands down whenever PokeCatch Tools runs. See [Eggs](#eggs).
- **Casino** tab, read only. Slots: every bet's next 777 and BAR on the chosen line count, and for one bet its next 12 spins and where to stop. Pachinko: the valuable boxes ahead and the next 30 boxes; shots are not forecast. See [Game Corner](#game-corner).
- **Shiny** tab: the next wild shiny battle, what a shiny berry changes, the capture chance its ball needs and where a fresh run puts it. **Steer shinies to the targets** keeps or moves the run so it lands on a target. See [Wild shinies](#wild-shinies).
- Redesigned panel: one visual style, icons on all seven tabs, and shorter text with the details in tooltips. The Roamers tab is now **Roam**.
- **Dex** browses the whole Pokédex: national by default (unique event forms included), or the current region, all opened regions, or any single region, unopened ones included for browsing only. Filter by all, missing, owned, no longer owned or never registered; search by name or exact number; filter by type; optionally include alternate forms. A progress line counts owned entries, rows are compact with expandable sources, and clicking a row opens the game's own Pokédex card. Bulk addition still queues only missing, huntable entries.
- Encounter shares, chapter choice and the encounter preview apply the rare and Pokédex berries active for the destination, normalized over the encounter pool. Expiry takes effect at once, an old-side berry does not apply in the new region during a separated expedition, and the Pokédex berry follows the destination region's catch record. Capture berries are not treated as encounter boosts, and encounter rates are not catch chances.
- Item replay now also plays the random **N–M** extra steps after the last item step; a run without item steps still replays without them, after the usual delay. The **N–M** setting stays usable while item replay is on, and changing it cancels a pending replay and redraws this run's extra steps.
- In an isolated test tab on game v0.5.21, the slot reels and payouts matched the game's own line evaluation on 7,200 spins across all 18 sequences, and the next 30 box prizes matched its prize table.

## v2.11.1 fixes

- Keep already-generated fixed encounters as current-run sources after conditions change; stop counting them once passed or on a new run.
- Read fixed-encounter item counts from the destination's wallet during separated expeditions without leaving the active wallet changed.
- Removing an automatically hunted zone target returns to the original chapter without marking it as given up; switching queue hunting off still leaves you in the zone.
- List every acquisition method, prioritizing opened, unspent options. Show claimed rewards, one-time and choose-one limits, and starter-specific restrictions instead of letting one gift or unopened chapter hide other methods.
- Mark historically registered Deoxys forms as no longer catchable from their zone and exclude them from bulk queue addition; ordinary zones remain repeatable after losing their Pokémon.

## v2.11.0 changes

- **Dex** names how to get each missing species with no huntable source: the first chapter you have not reached where it is wild, unless the story hands it out earlier; otherwise the way the game's own Pokédex "where to find" list gives, read from the same tables: story gift, story egg, fossil, egg found on a route, trade, Game Corner prize, daycare egg, honey tree, daily spot, Castform's hatching weather, Arceus plate or world boss. The [Poke'Catch online guide's Pokédex](https://eeeeeeeedison.github.io/pokecatch-online-guide/reference/pokedex) served as the coverage reference. These stay hints; nothing is automated for them.
- Fixed encounters are hunting sources once the game would build them into a run. Missing items, registrations and story events are shown, and chance encounters such as Rotom's forms get a longer empty-run guard. Spirit battles and shiny one-offs are excluded, as in the game's Pokédex. See [Fixed encounters and legend zones](#fixed-encounters-and-legend-zones).
- Legend zones can be queued. The queue enters one only while the game calls it open, lets the game repeat it until the catch, and goes back after 5 runs in a row without a throw at the legendary.
- In an isolated test tab on game v0.5.21, not signed in, the Dex and Queue tabs gave a source line for every Pokédex entry and showed the game's zone conditions. Entering and leaving a zone is covered by the regression tests against the game's zone calls; it was not exercised live.

## v2.10.0 changes

- New **Replay the chapter after its item steps** switch on the Chapter tab: the route card marks the run's item steps, and the chapter replays once the run passes the last one; a run without any replays at once. See [Item steps](#item-steps).
- It is exclusive with target replay (turning one on turns the other off), and queue mode takes over while on. It skips chapters whose routes cannot hold item steps now and pauses after 10 runs in a row without one. Background tabs hand it to the game's own loop like the other modes, and a server warning clears it with the other saved modes.
- Catching a chapter target during item replay shows only the catch and leaves item replay on.
- Reviewed the game's checks in v0.5.21: the clock and timer check, session reporting and warning handling are unchanged from v0.5.20. In an isolated test with both scripts, the game recorded no timer patch (`patched`) and no warning. Correction to the v2.7.1 note: session statistics go out every 30 minutes, or with a cloud save at least 5 minutes after the last report, not every 5 minutes.

## v2.9.4 changes

- Verified game v0.5.21 (`451b9f1a63`, `app.6cf4932077.js`); unknown builds remain disabled.
- Rechecked encounter pools, chapter/region travel, weather, evolution planning, ownership and tab-lock interfaces. Rotom's increased post-quest encounter weights are read from the game's updated habitat data; no separate probability table is needed.
- Queue/replay behavior, the 1.5–4 second action delay, immediate warning shutdown and the 2–5 minute reload grace period are unchanged. Reviewed client integrity, reporting and warning paths retain their existing contracts; this is not a guarantee about server-side detection.

## v2.9.3 changes

- Preserved unattended warning shutdown and the 2–5 minute reload grace period; automatic reload now requires a saved off flag and confirmed game-lock ownership.
- Restored League loop keys as well as chapter numbers. A failed backup write no longer changes the user's loops.
- Stopped displaced tabs from automating, restoring loops or consuming the active tab's shared backup, including lock loss during catch-up waits.
- Cleared saved automatic modes and the legacy roaming lock on shutdown; added an explicit notice when the off flag cannot be saved.

## v2.9.2 changes

- **Dex** queues the lower form for missing forms you can evolve from it: level-up chains always, item chains only when the form has no source. Rows show the evolution steps and any lower form you already own.
- Added **Use lower forms (N)** above the queue to convert evolved entries already queued, keeping their place.
- Porygon2 and Porygon-Z are no longer shown as evolving from Porygon and Porygon2; the game keeps them in one candy family without an evolution.

## v2.9.1 changes

- Added **Sort by location** above the queue: group by region and selected chapter, keep equal-location priorities stable, and put caught entries last.
- Sorting reuses encounter-rate/overlap selection, preserves manual reordering, and cancels delayed travel based on the old priorities.

## v2.9.0 changes

- Added **Dex** with region/status filters, individual and bulk queue addition, and 30-row pages.
- Ordinary queue completion now matches the live game Pokédex: evolved-away or released forms can be hunted again despite historical catches. Daycare/underground/trade ownership follows the game's own result.
- Queue search and chapter indicators distinguish current ownership from history; adding through different regions no longer duplicates a species.

## v2.8.1 fixes

- A warning stops plugin work immediately; only a static notice remains during a random 2–5 minute wait before reloading. Pending moves and background handoffs also check for a warning before acting.
- Corrected the region explanation: wallets and old-side berry boosts are separated only during an unfinished new-region expedition, not permanently per region.
- Returning to the newest chapter now checks region access, including immediately before the move, and never bypasses the game's departure flow.
- The two helpers share one notice deadline. Failed storage cannot cause repeated reloads, and an inactive game tab cannot steal the active tab's lock by reloading.

## v2.8.0 changes

- The queue travels between chapters and regions by itself, in queue order and roaming legendaries included, and goes back to your newest chapter when nothing is catchable. Regions you have not opened are skipped until you have.
- Replays and chapter switches work on any screen, not only Adventure, and the game stays on the screen you are using.
- An entry that needs another time of day, weather, tide or season is passed over and picked up again once its condition holds. The panel shows when that is expected, from the clock and the game's own weather forecast. The cave room open only at low tide is now taken into account.
- Chapter choice compares encounters per battle played, and catches overlapping queue entries together.
- A Pokémon that cannot be caught in your current region is queued for the open region where it comes most often.
- In your newest chapter, the queue lets the run in progress finish, then leaves right away.
- A server tool warning turns Catch Compass off for good, together with Egg Stargazing.

## v2.7.1 fixes

- Security review. Save data and stored settings are checked before use: sprite paths take numeric ids only and phenomenon icons only the game's own kinds, so a crafted or imported save cannot inject markup into the panel. Malformed settings fall back to their defaults instead of breaking replays or the panel.
- The background loop backup now records its trainer and the loop the handoff set, and is put back only under the conditions above. It no longer overwrites loops you changed yourself, or another save's. A backup left by v2.7.0 is put back only while a single loop is set.
- Language files are fetched only from the game's own origin, using the game's language list, and names stay available when storage is full. The module-table hook can no longer throw into the game's `Object.freeze` call.
- Reviewed the game's checks and reporting in v0.5.20 in full. Every 5 seconds the game checks that its clock and timer functions are native and writes any failure into the save. Every 5 minutes it reports session statistics: play time, Pokédex and badge counts, trainer tag and feed events. Cloud requests carry their reason, and the server can send a warning that names a tool and sets a ban date. Catch Compass changes none of these. An isolated test on v0.5.20 recorded no integrity flag and no warning, but the server's criteria are not visible from the client, so this is no guarantee against detection or bans.

## v2.7.0 changes

- Added a read-only encounter preview to the shared run card, including deterministic ordinary/phenomenon draws, fixed encounters, roamers and conditional evolution probabilities. It handles an ongoing battle without consuming its encounter number again, and recalculates as conditions change.
- Verified game v0.5.20 (`0971e7400f`, `app.f382fb907a.js`). Unknown builds remain disabled. Existing queue and replay decisions are unchanged.
- Reviewed client checks and reporting. The game added a canvas-read compatibility check for sprite rendering; no new plugin-reporting path was found in the reviewed code. This does not establish server-side policy or guarantee undetectability. No checks, reporting or records were modified.

## v2.6.2 compatibility

- Verified the encounter tables, chapter replay/switch interfaces, roaming state and module-table capture against game v0.5.1922 (`01dd294b96`, `app.f0f2fa4e23.js`). Only the supported-build gate changed; queue and replay behavior are unchanged.
- Unknown builds still stay disabled. This is a compatibility update, not an anti-detection change: browser hooks, identifiers, game checks and reporting are untouched, and server-side enforcement cannot be verified from the public client.

## v2.6.1 fixes

- Replay targets now use the same capture eligibility as queue planning. With auto capture off, ordinary Pokémon no longer extend a roamer hunt's replay point. A pending replay rechecks eligibility if capture is enabled during its delay.
- Count consecutive misses for the current priority target and chapter, separately from the route's other targets. Incidental encounters and catches no longer hide a missing roamer; changing the priority target or chapter starts a fresh count. The phenomenon-only allowance remains 100 empty-run replays.
- These are correctness fixes only. Browser hooks, identifiers, game checks and reporting are unchanged; this release does not make the userscript undetectable.

## v2.6.0 changes

- Roaming legendaries are hunted through the queue. The Roamers tab's Lock button became **+ Add to queue**; queue order sets the priority, and catching one moves straight on to the next entry. A lock saved by v2.5 becomes the first queue entry, with **Hunt the queue automatically** turned on.
- A queued roamer is hunted even with the game's auto capture off, and adding one anywhere files it under its own region.
- The run card names the Pokémon the queue is after, even when other targets share the run.

## v2.5.2 changes

- The panel keeps a fixed height across tabs and updates; only the middle scrolls, with the switches and status line pinned at the bottom. The status line stays on one line (hover for the full text).
- Removed the explanation text from the Roamers tab; this README covers it.

## v2.5.1 changes

- The route bar is now a shared run card at the top of the Chapter, Queue and Roamers tabs, and the line under the bar names a single target and the replay step, extra steps included.

## v2.4.1 fixes

- Cancel or reject stale replay/chapter-switch tasks after pauses, target edits, captures or run changes.
- Stop chapter automation on capture even when the same species is also in the queue; preserve stop conditions when handing off to background loops.
- Keep empty-run pause status visible. Respect whole-route day/night restrictions in chapter and queue lists, showing unavailable species with their condition.
- A free roaming Pokémon takes precedence over regular and phenomenon encounters on its node.

Regression checks: `node --test tests/runtime.test.mjs` (Node.js, no extra dependencies). These cover automation state transitions, encounter selection and input validation, not server detection or account safety.


## How it works

**Build check (since v2.3.3):** At `document-start` in the top frame only, PokeCatch Tools uses a `MutationObserver` to wait up to 3 minutes for a newly inserted external main script. If the game's own script preload list already names another main script or build, it stops right away. Pages without the game's boot script, such as the privacy page, are skipped silently. It only starts for the verified game v0.5.21: `window.BUILD === '451b9f1a63'` and `https://pokecatch-online.app/bundle/app.6cf4932077.js` or `app.d9070633e4.js` (the same build with re-obfuscated domain-lock code), with either no query or `?r=451b9f1a63`. Until both match, it creates no plugin globals, reads or writes no storage, wraps no browser functions, and starts no UI or automation. A main script already present at startup (late injection), an unknown or mismatched build or URL, a missing build, or a timeout leaves it disabled, with only a bilingual console warning and no in-game notice. There is no network version check, version cache, or manual override.

After this check passes, PokeCatch Tools watches for Poke'Catch to gather its modules into one object and freeze it with `Object.freeze`. It forwards calls through a stable proxy and retains a read-only reference to that module table; it does not restore or swap the callable later. It then uses the game's encounter tables, phenomenon settings, clock, weather system and weather forecast, and reads phenomena from the nodes of the current run. The Shiny, Eggs and Casino tabs read the game's seeded roll (`fixedRoll`), its shiny rate and its shop lookups; they call nothing that draws, spins, launches or spends. Automatic moves call the game's own chapter switch, replay and legend zone fight call, the same as pressing the buttons; on other screens they make the same chapter or zone call without changing screens. The button, panel and catch notifications mount inside the game's `#app` container.

**Planning tip:** When you unlock a new chapter, queue everything it offers that you have not caught and turn on **Hunt the queue automatically**. It works through the list and goes back to pushing the story by itself.

## Privacy

- **No direct save edits.** It reads the running game's state and writes nothing to the save itself. Changes use the game's own controls: chapter/region switches (including wallet and team swaps only while a separated expedition is active), legend zone entry (the game heals your team and saves, as from the map), and background chapter loops, restored when you return. Weather lookups can let the game move an overdue roamer, as described above.
- **Own keys only.** Settings and the queue live under `cc-*` keys. Pokémon names are cached under `eggq-names-*` and egg check records kept under `eggq-check`, both shared with Egg Stargazing. `seal-pc-off`, shared with Egg Stargazing, records a server tool warning; both scripts stay off while it exists. It reads the game's language setting (`pokecatch.lang`) to pick its own default. To tell whether the game is linked to an account, it checks whether the game's `pokecatch-cloud-user` and sign-in session keys exist; it does not store, show or send their values.
- **Untrusted input.** Save data, including imported saves, and stored settings are checked before they reach the panel or the automation; anything malformed is skipped or falls back to its default.
- **Same site only.** Pokémon names come from the game's own language files. When the panel's language is not the one the game loaded, it downloads that file from the game's own list, and only from `pokecatch-online.app`. Sprites and icons are the game's own images. No analytics, no other hosts.
- **Debug flag.** With `cc-debug` set to `1` in this site's storage, the game's module table is exposed as `window.__ccNS` for development. Any script on the page could then reach the game's internals, so leave it unset.
- **Scoped.** `@grant none`, and it only runs on `pokecatch-online.app` and `pokecatch-online.pages.dev`.

## Notes

- Events, leagues and the tower are not tracked, nor legend zones you enter yourself; the queue follows only a zone it entered.
- No button or panel after a game update? Unknown builds deliberately stay disabled until a compatible PokeCatch Tools update arrives. Keep using the same install link above; your manager receives updates there. If the script was installed or injected after the game loaded, refresh so it can start before the main script. The browser console shows the rejection reason in English and Chinese; no warning appears inside the game.
- It relies on the game's internals. If a supported build still fails after refreshing, please [open an issue](https://github.com/SeaL773/pokecatch-catch-compass/issues).
- The guard checks build and script-URL/hash metadata, not the executed response bytes cryptographically. A server-side rewrite keeping the same filename and `BUILD` cannot be detected. The game records any non-native replacement of its clock and timer functions in the save; PokeCatch Tools replaces none of them, but its `Object.freeze` hook, panel, page flag and storage keys are visible to any code on the page, and a later build could look for them. This is not an undetectability guarantee. The script does not change the game's checks or clear existing records. Automation does not hide what it does: the save the game syncs carries its results, such as the current run, items and money with their ledgers, and each catch with its place and time; the session statistics carry play time, badge and Pokédex counts, trainer tag and feed events.

## License

[MIT](LICENSE) © 2026 [SeaL773](https://github.com/SeaL773)

---

<div align="center">
<sub>Made by <a href="https://github.com/SeaL773">SeaL773</a>. Not affiliated with Poke'Catch, Nintendo, Game Freak, or The Pokémon Company.</sub>
</div>
