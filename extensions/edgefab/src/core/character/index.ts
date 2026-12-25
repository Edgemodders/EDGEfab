// The Character Designer's core (docs/character-designer.md), no VS Code: shared by the extension and the MCP server.

export {
  choicesOf, describeCharacter, dollInBox, findCharacter, genderWord, isCharacterFolder, listCharacters, newCharacter, readCharacter, setChoices, setGender,
  CharacterError, CharacterGenders, CharacterSuffix, Doll,
  type CharacterAsset, type CharacterGender, type CharacterItem, type CharacterRecord, type DollBody, type NewCharacterRequest,
} from "./character";
export {
  activeOptions, chooseIn, controlStates, findControl, keptCreator, parseCreator, randomChoices, readCreator, readPreset, valueOf,
  CreatorError, CreatorFiles, CreatorGroups,
  type ControlState, type Creator, type CreatorChoice, type CreatorControl, type CreatorGroup, type CreatorKind, type CreatorOption, type CreatorPart,
} from "./creator";
export { changedControls, characterControls, chooseControls, randomize, startOver, usePreset, type DesignResult } from "./choose";
export { clothesOf, setClothes } from "./character";
export {
  findItem, findSlot, iconFile, itemIcon, itemMeshes, keptWardrobe, readWardrobe, slotItems, BaseSlots, WardrobeError,
  type IconRef, type Wardrobe, type WardrobeItem, type WardrobeSlot,
} from "./wardrobe";
export { characterWardrobe, dress, dressIn, dressedWords, wornOf, type DressPick, type DressResult, type Worn } from "./dress";
export { addCharacterToProject, npcNames, npcParts, NpcBase, NpcError, NpcFaceGraph, type NpcAddRequest, type NpcAddResult, type NpcNames, type NpcPart } from "./npc";
export { addCharacterToLibrary, type CharacterLibraryResult } from "./characterLibrary";
export { projectCharacters, type ProjectCharacter } from "./projectCharacters";
export { bakeGlb, composeFaceRig, facePicks, faceRigs, rigModelSpace, FaceFeatures, type BakeResult, type FaceFeature, type FacePicks } from "./faceBake";
