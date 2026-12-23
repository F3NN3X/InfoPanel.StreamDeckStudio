import streamDeck from "@elgato/streamdeck";

import { DimDial } from "./keys/dim-dial";
import { KINDS } from "./keys/faces";
import { Key } from "./keys/key";
import { Link, type Kept } from "./sidegrid/link";
import { serveSettings } from "./settings";

// Never "trace": that writes down all that goes to the Stream Deck app, and Sidegrid's key is in that.
streamDeck.logger.setLevel("info");

const link = new Link((kept) => void streamDeck.settings.setGlobalSettings(kept));
for (const kind of KINDS) streamDeck.actions.registerAction(new Key(kind, link));
streamDeck.actions.registerAction(new DimDial(link));
serveSettings(link);

await streamDeck.connect();
link.start((await streamDeck.settings.getGlobalSettings<Kept>()) ?? {});
