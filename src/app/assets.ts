const mobileVariants = new Set([
  'armchair.glb',
  'ladderback_chair.glb',
  'movie_chair.glb',
  'caveman_cutout.glb',
  'backrooms-wall-diffuse.webp',
  'backrooms-wall-normal.webp',
  'backrooms-wall-roughness.webp',
  'backrooms-ceiling-tile-diffuse.webp',
  'carpet011-color.webp',
  'carpet011-normal.webp',
  'furniture/boxes.glb',
  'furniture/cabinet.glb',
  'furniture/carton.glb',
  'furniture/chair.glb',
  'furniture/crt.glb',
  'furniture/dresser.glb',
  'furniture/sofa.glb',
  'furniture/table.glb',
].map(file => '/artwork/level0/' + file))
for (const still of ['doorway', 'armchair', 'depth']) mobileVariants.add('/loading/' + still + '.webp')

let useMobileAssets = false

export function setMobileAssets(enabled: boolean) {
  useMobileAssets = enabled
}

export function level0Asset(url: string, mobile = useMobileAssets) {
  return mobile && mobileVariants.has(url) ? '/mobile' + url : url
}
