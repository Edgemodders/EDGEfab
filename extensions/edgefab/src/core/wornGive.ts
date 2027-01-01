// The script that gives V what a mod lets V wear (FW; the owner's yes, 2027-01-01): an item in TweakDB is only there to
// be had, so without it a player of the mod has no way to it but the console. As carProject.ts's unlockScript does for cars.

/**
 * The redscript: each item once in a save, kept as a fact there, so one V sold or threw away doesn't come back. Given a
 * few seconds after V arrives, when V's own things are loaded; not while V is someone else (Johnny); an item whose record
 * isn't there (no TweakXL) is left for later. Only what the game's own scripts have, since one script that doesn't
 * compile stops every mod's: compiled with the game's scc.exe by scripts/carunlock-check.mjs.
 */
export function giveScript(mod: string, items: { record: string; title: string }[]): string {
  const plain = (s: string) => s.replace(/[\r\n]+/g, " "); // a title goes in a comment: on one line
  const system = `EDGEfabItems_${mod}`, request = `EDGEfabGiveItems_${mod}`;
  return [
    "// Made by EDGEfab: gives V what this mod lets V wear, each thing once in a save, a few seconds after it loads.",
    "// EDGEfab writes this file again with each worn prop added or taken out. Needs redscript.",
    `public class ${request} extends ScriptableSystemRequest {}`,
    "",
    `public class ${system} extends ScriptableSystem {`,
    "",
    "  private func OnPlayerAttach(request: ref<PlayerAttachRequest>) -> Void {",
    "    if !IsDefined(request.owner as PlayerPuppet) {",
    "      return;",
    "    }",
    `    GameInstance.GetDelaySystem(this.GetGameInstance()).DelayScriptableSystemRequest(n"${system}", new ${request}(), 3.0, false);`,
    "  }",
    "",
    `  private final func OnGiveItems(request: ref<${request}>) -> Void {`,
    "    let player: ref<PlayerPuppet> = GameInstance.GetPlayerSystem(this.GetGameInstance()).GetLocalPlayerMainGameObject() as PlayerPuppet;",
    "    if !IsDefined(player) || player.IsReplacer() {",
    "      return;",
    "    }",
    ...items.flatMap((i) => [`    // ${plain(i.title)}`, `    this.GiveOnce(player, t"${i.record}", n"${givenFact(i.record)}");`]),
    "  }",
    "",
    "  private final func GiveOnce(player: ref<PlayerPuppet>, record: TweakDBID, given: CName) -> Void {",
    "    let facts: ref<QuestsSystem> = GameInstance.GetQuestsSystem(this.GetGameInstance());",
    "    if facts.GetFact(given) != 0 || !IsDefined(TweakDBInterface.GetItemRecord(record)) {",
    "      return;",
    "    }",
    "    let item: ItemID = ItemID.FromTDBID(record);",
    "    let bag: ref<TransactionSystem> = GameInstance.GetTransactionSystem(this.GetGameInstance());",
    "    if !bag.HasItem(player, item) {",
    "      bag.GiveItem(player, item, 1);",
    "    }",
    "    if bag.HasItem(player, item) {",
    "      facts.SetFact(given, 1);",
    "    }",
    "  }",
    "}",
    "",
  ].join("\n");
}

/** What a save remembers an item by, once given. */
export const givenFact = (record: string) => `edgefab_given_${record.replace(/^Items\./, "")}`;
