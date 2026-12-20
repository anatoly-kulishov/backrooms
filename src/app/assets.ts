const mobileVariants = new Set([
  'armchair.glb',
  'ladderback_chair.glb',
  'movie_chair.glb',
  'caveman_cutout.glb',
  'backrooms-wall-diffuse.webp',
  'backrooms-wall-normal.webp',
  'backrooms-wall-roughness.webp',
  'backrooms-ceiling-tile-diffuse.webp',
  'backrooms-ceiling-tile-normal.webp',
  'backrooms-ceiling-tile-roughness.webp',
  'carpet011-color.webp',
  'carpet011-normal.webp',
  'carpet011-roughness.webp',
  'furniture/boxes.glb',
  'furniture/cabinet.glb',
  'furniture/carton.glb',
  'furniture/chair.glb',
  'furniture/crt.glb',
  'furniture/dresser.glb',
  'furniture/sofa.glb',
  'furniture/table.glb',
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
  'kiosk_machine',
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
for (const still of ['doorway', 'stockroom', 'armchair', 'depth']) mobileVariants.add('/loading/' + still + '.webp')

let useMobileAssets = false

export function setMobileAssets(enabled: boolean) {
  useMobileAssets = enabled
}

export function level0Asset(url: string, mobile = useMobileAssets) {
  return mobile && mobileVariants.has(url) ? '/mobile' + url : url
}
