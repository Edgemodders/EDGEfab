// EDGEfab's core: everything that is not UI. No VS Code imports, so the MCP server bundles it as it is.

export { dataDir, readSettings, renameFolder, slug, deskDir, writeSettings, type SharedSettings, type TripoPlan } from "./config";
export { checkKey, envKey, KeyServices, type KeyService } from "./keys";
export {
  DefaultFaceLimit, generateModel, startTextToModel, startTexture, tripoBalance, tripoCredits, tripoTask, uploadPicture, waitForTask, TripoError, TripoModel, ViewNames, DetailLevels, type Detail, type ViewName,
  type Generated, type TextToModel, type TripoBalance, type TripoCall, type TripoTask,
} from "./tripo";
export {
  DefaultLods, KeptPieces, MaxParts, MaxSubmeshVertices, prepareModel, readPrepared, whoMade, PrepareError, type Facing, type MadeBy, type PreparedPart,
  type LodLevel, type PrepareOptions, type PrepareResult, type PreparedSubmesh, type PreparedTexture, type PreparedGlow,
} from "./prepare";
export { blenderToGlb, describeReport, findBlender, needsBlender, BlenderError, BlenderExtensions, ModelExtensions, type BlenderReport } from "./blender";
export { blenderFix, describeFix, fixMesh, fixState, undoFix, DefaultFixAngle, FixError, type FixRecord, type FixReport, type FixResult } from "./fix";
export {
  blenderEditArgs, checkEdit, editFiles, editState, lastEdit, openInBlender, recordRefused, takeEdit, undoEdit, writeEditScript, EditError, EditFiles, EditScript,
  type EditRecord, type EditResult, type EditSession, type LastEdit,
} from "./edit";
export { gamePathOf, readRecord, upgradeRecord } from "./record";
export { drawPicture, makeModel, renameItem, setSize, type AssetRecord, type FromPictureRequest, type MadeModel, type MakeRequest } from "./make";
export {
  addToProject, boxOf, deskItem, entityJson, movingEntityJson, movingPropJson, fitMesh, projectFolders, readItem, AddError, DefaultCollision, DefaultTemplate,
  type AddRequest, type AddResult, type AddedLook, type Collision, type LayerPartAsk, type LayerPartCall, type ProjectFolders, type SwappedPart,
} from "./addToProject";
export { entryLooks, isSwapped, MaterialRecipe, type EntryLook, type MaterialSource } from "./keep";
export { callOf, gameFolder, startBridge } from "./bridge";
export { bridgePid, RestingBridge, type FreeResult, type RestOptions } from "./bridgeRest";
export {
  addFromLibrary, addToLibrary, assetById, editOnDesk, isInside, libraryAssets, libraryConfigFile, libraryFolder, libraryFolders, libraryProp, libraryRoot,
  modderFolder, propFiles, propGameFolder, readAsset, readNote, recordedLibraryRoot, refreshList, safeFolder, setLibraryRoot, setModderFolder, suggestedLibraryRoot,
  LibraryError, ModelFiles,
  type FromLibraryResult, type LibraryAddRequest, type LibraryAddResult, type LibraryAsset, type LibraryFolder, type Note, type NoteItem, type RefreshLine,
} from "./library";
export {
  glowOff, glowWords, lightsMap, percent, paintedLightsGlow, setGlowStrength, DefaultGlowStrength, DefaultLightsAmount, GlowError, GlowLevels, type GlowResult,
} from "./glow";
export { layerPartFrom } from "./layers";
export { projectCarLooks, projectMeshes, projectProps, propRecords, ProjectPropsWhere, type ProjectCarLook, type ProjectMesh, type ProjectProp } from "./projectProps";
export { filterMeshes, gameMeshes, gameMeshesFile, keptGameMeshes, MeshTree, searchWords, SearchMinLetters, type MeshNode } from "./gameAssets";
export { compileFilter } from "./treeFilter";
export {
  describeKit, drawKit, findPieces, findStyle, keptKit, kitsDir, pieceOf, readKit, KitError, KitStyles, PieceKinds,
  type Kit, type KitPiece, type KitSheet, type KitStyle, type PieceKind, type PieceQuery, type PieceWith,
} from "./kit";
export { cornerShape, facadePieces, readFaces, roofTiles, type CornerShape, type Face } from "./kitFaces";
export * from "./building";
export * from "./buildingItem";
export * from "./buildingPlace";
export * from "./buildingWear";
export { weatheredBuilding, wearZone } from "./buildingWeather";
export { drawPlaced, keepMeshes, trianglesOf, type DrawPlacedRequest, type DrawPlacedResult, type PlacedThing } from "./placed";
export { canUndoMatch, matchMaterials, undoMatch, whyKept, LitShare, PictureVariation, type MatchPassRequest, type MatchPassResult, type MatchRow, type MatchState } from "./matchMaterials";
export { benchNormal, canMatch, kindsFor, NeedsMatch } from "./matchBuild";
export {
  editDirOf, editingDir, editMeshFile, editPartLayers, editSetupFile, openedPartEdit, openPartEdit, readPartEdit, takePartEdit,
  type LayerNow, type PartEdit, type TakenEdit,
} from "./editPart";
export { boxKey, packPreview, previewDir, previewLooks, showPartMaterials, type Preview, type PreviewRequest } from "./boxPreview";
export { fullestWindow, keptPartPictures, partPictures } from "./partPictures";
export {
  choosePartMaterial, describeParts, drawModel, drawnBeforeLive, isLocked, keepOwnPicture, lockPart, wornMaterials, findPartMaterials, CoverageWords, DefaultMicroblends, WearPatterns, plainChoice, readPartMaterials, partMaterialsView, PartMaterialError,
  type ChooseResult, type MaterialFound, type PartChoice, type PartLook, type SurfaceFound,
} from "./partMaterials";
export { bareLive, liveOf, type LiveMaterial } from "./liveMaterial";
export {
  bakeMask, loadWeatherModel, partOf, readWeather, removeWeather, weatherBase, weatherPart, weatherRecipe, DefaultMaskSize, DefaultWeatherAmount, WeatherAmounts, WeatherBases, WeatherError, WeatherPresets,
  type BakedMask, type LookDecal, type MaskOptions, type WeatherLayer, type WeatherLook, type WeatherModel, type WeatherRecipe, type WeatherRecord, type WeatherRequest, type WeatherResult, type WeatherWhere,
} from "./weather";
export {
  decalCatalogFile, decalSide, findDecal, gameDecals, glbWithDecals, makePatch, placeDecal, removeDecal, ChunkInvisible, DecalError, DecalSides,
  type DecalRequest, type DecalResult, type GameDecal, type Patch,
} from "./decal";
export { findGameMeshes, gamePath, openGameMesh, GamePropError, type OpenGameRequest, type OpenGameResult } from "./gameProp";
export { gameFile, isGameItem, notForGameProps, readGame, type GamePart, type GameRecord } from "./gameRecord";
export {
  compose, describeLook, findLook, findVehicles, groupOf, isVehicleItem, openVehicle, plainLook, plainPart, readVehicle, readVehicleItem, showLook, vehicleFile, vehicleName, vehicleRaw, VehicleError,
  type FoundVehicle, type OpenVehicleRequest, type OpenVehicleResult, type PaintEdit, type Place, type ShowOptions, type ShowResult, type VehicleAsset, type VehicleGroup, type VehicleLook, type VehiclePart, type VehicleRecord,
} from "./vehicle";
export {
  changeLook, deleteLook, findPart, hangingOn, lookChanges, lookPaints, lookPieces, newLook, ownLooks, paintLook, paintStem, partPieces, pieceKind, unpaintLook,
  type CarPieces, type ChangeResult, type LookChange, type LookPaint, type NewLookRequest, type PaintRequest, type PaintResult, type PartPieces,
} from "./carLook";
export {
  carPaintsToWeather, describeCarWeathering, unweatherCar, weatherCar,
  type CarPaintToWeather, type CarUnweatherResult, type CarWeatherRequest, type CarWeatherResult,
} from "./carWeather";
export type { CarDecal, CarWeatherLayer, CarWeathering } from "./vehicle";
export { CarDecalSides, decalCar, describeCarDecals, undecalCar, type CarDecalRequest, type CarDecalResult } from "./carDecal";
export { addCarLook, carLooksInProject, carLookTitle, removeCarLook, unlockScript, CarAddError, type CarAddRequest, type CarAddResult } from "./carProject";
export {
  allRecipes, describeWeathering, findRecipe, libraryRecipes, markRecipe, readRecipe, saveRecipe, weatheringOf, RecipeError, StarterRecipes,
  type SaveRecipeRequest, type SaveRecipeResult, type Weathering, type WeatheringRecipe,
} from "./recipe";
export { changePrompt, drawViews, readPictures, takeWhat, viewsPrompt, PictureError, PictureModel, type PictureCall, type PictureRecord, type PictureTake } from "./picture";
export {
  addMotion, describeMotions, hasMotion, motionsWords, planMotion, readMotions, removeMotion, viewMotions, PivotWords, MotionError,
  type MotionDraft, type MotionPlan, type MotionRecord, type MotionTarget, type PivotPlace, type PropMotion, type ViewMotion, type ViewMotions,
} from "./propMotion";
export { makeBoxArchive } from "./shadowBoxAssets";
export { BoxInstallError, installShadowBox, NoGameFolder, shadowBoxPlace, type BoxPlace } from "./shadowBoxInstall";
export { givenFact, giveScript } from "./wornGive";
export { addWorn, ExtraSlots, findSlot, wornInProject, wornSlots, type WornItem, type WornRecord, type WornResult, type WornSlots } from "./wornItem";
export { bodyBones, DollBodies, DollClips, DollError, dollFile, hasDoll, makeDoll, readDoll, type Doll, type DollBody } from "./doll";
export {
  changeWear, describeWear, drawWorn, findSpot, guessSpot, matchWear, mirrorWear, readWear, refitWear, restoreWear, setPlace, setWornItem, spotFrame, takeOff, wearAt, wearFile, wearOutOfDate, wearProp, wearWords, WearError, WearSpots,
  type WearChange, type WearPlace, type WearRecord, type WearSpot,
} from "./wear";
export { motionWords, readMotion, AxisWords, MotionDefaults, type Axis, type Motion, type MotionKind, type Piece } from "./motion";
export { isWear, maskId, PaintWords, sortPaint, SortSize, WearKinds, type PaintKind, type PaintLayer, type PaintSort, type Where } from "./paintSort";
export { drawingOf, drawnNow, lookPainted, maskFile, paintedDir, paintedOn, PaintedOnError, plainThing, readPaintedOn, regionsOf, sayPainted, thinWear, thingsOn, writePaintedOn, type PaintedKeep, type PaintedOn, type PaintedRegion, type PaintedThing } from "./paintedOn";
export { drawnDecals, drawnLarge, drawnPicture, lookOver, type DrawnDecal } from "./drawnDecals";
export { fitTo, layIn, patchIn, placesOf, spotsOn, straight, type Place as DrawnPlace, type Spot as DrawnSpot } from "./drawnSpots";
export { readShape } from "./weather";
export { decalSheet, likeDrawing, partDrawings, swapDrawing, type PartDrawing, type SwapRequest, type Redrawn, type SwapResult } from "./decalSwap";
export { keepAsPainted, keptPicture, unkeep, type KeepRequest, type KeepResult } from "./keepPainted";
export { spotSizes, type SpotSizes } from "./keepSpot";
export { partPicture } from "./matchBuild";
export { decalsOn, writeSwapPatch } from "./drawings";
export { drawingPicture, drawingsOn, withDrawing, withItemDrawing, writeDrawingPatch, type Drawing } from "./drawings";
