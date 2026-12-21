// The Character Designer's core (docs/character-designer.md), no VS Code: shared by the extension and the MCP server.

export {
  describeCharacter, dollInBox, findCharacter, genderWord, isCharacterFolder, listCharacters, newCharacter, readCharacter, setGender,
  CharacterError, CharacterGenders, CharacterSuffix, Doll,
  type CharacterAsset, type CharacterGender, type CharacterItem, type CharacterRecord, type DollBody, type NewCharacterRequest,
} from "./character";
