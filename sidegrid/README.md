# Sidegrid for Stream Deck

Keys and a dial for [Sidegrid](https://github.com/F3NN3X/sidegrid) 2.0 or later: open pages, show another screen, lock, dim, and
see how many alerts and coding agents wait. The keys show how it is now, and follow it by themselves.

It needs Windows 10 or later, and Stream Deck 7.1 or later. It isn't released yet.

This is another plugin than [InfoPanel Studio](../README.md), which is for the versions before 2.0. Both can be installed at the
same time. Nothing is taken over from the old one: you place the keys once more.

## Let it in

Sidegrid only obeys a Stream Deck that you let in. You do this once, for all keys.

1. Put any key from **Sidegrid** on your Stream Deck, and click it to see its settings.
2. If Sidegrid runs on another PC, type its address there. Switch on "Let other devices connect" in Sidegrid first.
3. Press **Get a code**.
4. In Sidegrid, open **Screens**, press **Add a display**, then **A browser or another device**. Type the code, choose **A remote**,
   and press **Let in**.

To end it, press **Send away** beside the remote, under **Screens** in Sidegrid.

## The keys

| Key | What it shows | What a press does |
| --- | --- | --- |
| Page | The page, lit while it is shown | Opens it |
| Next page, Page before | The page that comes | Opens it |
| Screen | The screen, lit while it is shown | Shows it, or the display's own screen again |
| Lock the page | Whether the page is locked | Locks it, or unlocks it |
| Alerts | How many alerts nobody has seen, or that they are muted | Says that you have seen them |
| Test an alert | The alert | Tries it out |
| Mute the alerts | For how long, or how long still | Mutes them, or ends that |
| Load again | Its name | Has the page of a display load again. Needs a display that is connected |
| Dim | How bright it is | Goes between dark and bright. You choose how much both are |
| Island | Whether the island is shown | Shows or hides it |
| Agents | How many requests of coding agents wait | Nothing. You answer them on a display, or in Sidegrid |

On a Stream Deck +, **Brightness** is a dial: turn it to change how bright a display is, and press it to go between dark and bright.
For all displays, turning it makes them all as bright as each other.

Most keys can be for one display or for all. With several displays, a key says which one it is for. A small lock in the corner says
that the page is locked, so a press can't turn it. A yellow sign after a press says that it couldn't be done.

## When a key can't do anything

| The key says | What it means | What to do |
| --- | --- | --- |
| Not let in | Sidegrid doesn't know this Stream Deck yet | Get a code in the settings of the key |
| Sent away | Somebody sent the remote away in Sidegrid | Get a new code, if you want it back |
| No Sidegrid | Nobody answers at the address | Start Sidegrid, or correct the address in the settings of the key. The keys come back by themselves |

## What it knows, and where that goes

- Sidegrid gives the plugin a key. It lies in the Stream Deck app's own settings on this PC, as the settings of every plugin do, and
  isn't encrypted there. Whoever has it can do what these keys can. When you send the remote away in Sidegrid, the key is no good
  any more.
- The key is never written in a log.
- The plugin talks only to the address in its settings. When Sidegrid moves to another port of the same PC, it follows.
- What goes to another PC isn't encrypted, and that includes the key. Only do that in a network you trust.
- It is told what your displays, pages, screens and alerts are called, and how many alerts and agents wait. It is told no values, no
  text of an alert, and nothing that an agent asks.

## Work on it

Run these in the folder above:

```
npm install
npm run typecheck           # both plugins
npm run sidegrid:build      # makes sidegrid/build/dev.themely.sidegrid.sdPlugin
npm run sidegrid:validate   # Elgato's check of that folder
npm run sidegrid:pictures   # every key in every state: sidegrid/build/keys.html
npm run sidegrid:pack       # makes sidegrid/build/dev.themely.sidegrid.streamDeckPlugin
```

`npm run sidegrid:test` needs a debug build of Sidegrid's server, from its own repository: set `SIDEGRID_SERVER` to its
`target/debug/sidegrid-server.exe`. The test starts it on a folder of its own, with a made-up Stream Deck app. It touches neither the
Stream Deck app nor the Sidegrid of this PC. Building needs Node 22.18 or newer.

- `src/id.ts`: the id, the name and the version. The manifest, the folder and the program take them from here.
- `src/link.ts`: the connection, and being let in. What it speaks is in Sidegrid's `docs/formats/guide-remotes.md`.
- `src/keys/faces.ts`: what each key shows and sends. `src/draw/`: how that is drawn.
- `plugin/`: the settings page and the pictures.

The icons are from [Lucide](https://lucide.dev), the same that Sidegrid uses: ISC, and MIT for those from Feather
(`plugin/ICONS-LICENSE.txt`). The settings use Elgato's `sdpi-components`, which lies with the other plugin.
