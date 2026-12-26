# Themely for Stream Deck

Keys and a dial for the programs that show things on your displays. Open pages, show another screen, lock, dim, and see how many
alerts and coding agents wait. The keys show how it is now, and follow it by themselves.

| Works with | |
| --- | --- |
| [Sidegrid](https://github.com/F3NN3X/sidegrid) 2.0 or later | Yes |
| InfoPanel 2 | Planned, when it is out. You then choose the program where you set its address, and the keys you have stay as they are |
| InfoPanel Studio, and Sidegrid before 2.0 | No. For those there is [the plugin before this one](old/README.md). Both can be installed at the same time |

It needs Windows 10 or later, and Stream Deck 7.1 or later. **It isn't released yet**: it comes with Sidegrid 2.0. Until then you
can [build it](#work-on-it).

## Let it in

Sidegrid only obeys a Stream Deck that you let in. You do this once, for all keys.

1. Put any key from **Themely** on your Stream Deck, and click it to see its settings.
2. If Sidegrid runs on another PC, type its address there. Switch on "Let other devices connect" in Sidegrid first.
3. Press **Get a code**.
4. In Sidegrid, open **Screens**, press **Connect a Stream Deck or another remote**, type the code, and press
   **Let in**. Your displays and screens stay as they are.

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
| Value | One value of Sidegrid, such as the temperature of the processor | Nothing, or opens a page that you choose |

On a Stream Deck +, **Brightness** is a dial: turn it to change how bright a display is, and press it to go between dark and bright.
For all displays, turning it makes them all as bright as each other.

Most keys can be for one display or for all. With several displays, a key says which one it is for. A small lock in the corner says
that the page is locked, so a press can't turn it. A yellow sign after a press says that it couldn't be done.

**Value** needs one more switch, as a remote reads no values until you let it: in Sidegrid, under **Screens**, switch on **May read
values** beside the remote. Then choose a value in the settings of the key. A few aren't in the list, such as `ping.nas.ms`: type the
exact name of such a one. You can give it a title of your own, say how many decimals it has, and with a highest it gets a small bar.

## When a key can't do anything

| The key says | What it means | What to do |
| --- | --- | --- |
| Not let in | Sidegrid doesn't know this Stream Deck yet | Get a code in the settings of the key |
| Sent away | Somebody sent the remote away in Sidegrid | Get a new code, if you want it back |
| May not read values | Sidegrid lets this remote read no values | Switch on **May read values** beside the remote in Sidegrid, under **Screens**. The key follows within a few seconds |
| No value now | Sidegrid knows no value by this name at the moment, or it is private | Nothing, if it comes and goes. Else choose another one, or correct its name |
| Not a name | What was typed can't be the name of a value | Correct it: a name has no spaces and no stars |
| Sidegrid is too old | This Sidegrid gives no values to a key | Update Sidegrid. The other keys work as they did |
| No Sidegrid | Nobody answers at the address | Start Sidegrid, or correct the address in the settings of the key. The keys come back by themselves |

## What it knows, and where that goes

- Sidegrid gives the plugin a key. It lies in the Stream Deck app's own settings on this PC, as the settings of every plugin do, and
  isn't encrypted there. Whoever has it can do what these keys can. When you send the remote away in Sidegrid, the key is no good
  any more.
- The key is never written in a log.
- The plugin talks only to the address in its settings. When Sidegrid moves to another port of the same PC, it follows.
- What goes to another PC isn't encrypted, and that includes the key. Only do that in a network you trust.
- It is told what your displays, pages, screens and alerts are called, and how many alerts and agents wait. It is told no
  text of an alert, and nothing that an agent asks.
- It is told values only when you switch that on, and then it asks only which there are, and for those that a key shows at that
  moment. Sidegrid never gives it a private one.

## Work on it

```
npm install
npm run typecheck
npm run build      # makes build/dev.themely.streamdeck.sdPlugin
npm run validate   # Elgato's check of that folder
npm run pictures   # every key in every state: build/keys.html
npm run pack       # makes build/dev.themely.streamdeck.streamDeckPlugin
```

`npm test` needs a debug build of Sidegrid's server, from its own repository: set `SIDEGRID_SERVER` to its
`target/debug/sidegrid-server.exe`. The test starts it on a folder of its own, with a made-up Stream Deck app. It touches neither the
Stream Deck app nor the Sidegrid of this PC. Building needs Node 22.18 or newer.

- `src/id.ts`: the id, the name and the version. The manifest, the folder and the program take them from here. **The id never
  changes.**
- `src/sidegrid/`: all that is Sidegrid's own: the connection, being let in, what it tells, its values and how they are written. What it speaks is in Sidegrid's
  `docs/formats/guide-remotes.md`. Another program gets a folder beside it.
- `src/keys/faces.ts`: what each key shows and sends. `src/draw/`: how that is drawn.
- `plugin/`: the settings page and the pictures.
- `old/`: the plugin for InfoPanel Studio and Sidegrid before 2.0. It gets no new versions.

The icons are from [Lucide](https://lucide.dev), the same that Sidegrid uses: ISC, and MIT for those from Feather
(`plugin/ICONS-LICENSE.txt`). The settings use Elgato's `sdpi-components`
(`plugin/ui/SDPI-LICENSE.txt`).

### A release

1. Run `npm test` on a PC with Sidegrid's server. GitHub can't.
2. The same version in `src/id.ts`, `package.json` and `package-lock.json`, and `[Unreleased]` in `CHANGELOG.md` becomes `[X.Y.Z]`:
   that part is what the release says.
3. Merge it, then push the tag `vX.Y.Z`. Only a tag releases. The workflow run by hand only builds.
