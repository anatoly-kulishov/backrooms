const mobileVariants = new Set([
  'models/armchair.glb',
  'models/ladderback_chair.glb',
  'models/sunk_chair.glb',
  'models/dinner_head.glb',
  'models/dinner_suit.glb',
  'models/dinner_knit.glb',
  'models/dinner_dress.glb',
  'models/greeter.glb',
  'models/almond.glb',
  'devices/radio.glb',
  'devices/crt.glb',
  'devices/stockroom_cabinet.glb',
  'devices/outlet.glb',
  'devices/switch.glb',
  'devices/vhs.glb',
  'decals/wall-marks.webp',
  'decals/lore-en.webp',
  'decals/lore-ru.webp',
  'surfaces/backrooms-wall-diffuse.ktx2',
  'surfaces/backrooms-wall-normal.ktx2',
  'surfaces/backrooms-wall-roughness.ktx2',
  'surfaces/backrooms-ceiling-tile-diffuse.ktx2',
  'surfaces/backrooms-ceiling-tile-normal.ktx2',
  'surfaces/backrooms-ceiling-tile-roughness.ktx2',
  'surfaces/carpet011-color.ktx2',
  'surfaces/carpet011-normal.ktx2',
  'surfaces/carpet011-roughness.ktx2',
  'furniture/boxes.glb',
  'furniture/cabinet.glb',
  'furniture/carton.glb',
  'furniture/chair.glb',
  'furniture/crt.glb',
  'furniture/dresser.glb',
  'furniture/sofa.glb',
  'furniture/table.glb',
  'setpieces/ladder.glb',
  'setpieces/furniture_pile.glb',
  'setpieces/hazmat.glb',
  'setpieces/hazmat_case.glb',
].map(file => '/artwork/level0/' + file))
for (const prop of [
  'boxes',
  'broken_crt_monitor',
  'broken_office_chair_1',
  'computer_case',
  'computer_mouse',
  'damaged_boxes',
  'damaged_cardboard_pile',
  'filing_cabinet',
  'keyboard',
  'office_chair',
  'office_table',
  'on_crt_monitor',
  'printer',
  'recorder',
  'stack_of_paper',
  'telephone',
  'trash_can',
  'vhs_tape',
  'wall_cctv_camera',
  'warning_sign_1',
  'warning_sign_2',
  'water_cooler',
  'worm_dossier',
]) mobileVariants.add('/artwork/level0/props/' + prop + '.glb')
for (const still of ['spawn', 'doorway', 'stockroom', 'armchair', 'depth']) mobileVariants.add('/loading/' + still + '.webp')

let useMobileAssets = false

export function setMobileAssets(enabled: boolean) {
  useMobileAssets = enabled
}

export function level0Asset(url: string, mobile = useMobileAssets) {
  return mobile && mobileVariants.has(url) ? '/mobile' + url : url
}
