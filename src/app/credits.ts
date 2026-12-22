import { showDialog } from './dialogs'
import { t } from './i18n'

export type Credit = {
  title: string
  author: string
  license: string
  source: string
  changed?: boolean
}

/** Third-party art, audio and libraries. Keep in sync with ASSETS.md and public CREDITS files. */
export const CREDITS: readonly Credit[] = [
  {
    title: 'Bacteria_lifeform_backrooms',
    author: 'timothyOculos',
    license: 'CC BY 4.0',
    source: 'https://sketchfab.com/3d-models/bacteria-lifeform-backrooms-a820e6b211e145a89a012c1c4fa416c4',
    changed: true,
  },
  {
    title: 'Backrooms movie armchair',
    author: 'ilovedrywallyumm',
    license: 'CC BY 4.0',
    source: 'https://sketchfab.com/3d-models/backrooms-movie-armchair-4f3a576de7684c518faded42ad837eed',
    changed: true,
  },
  {
    title: 'Backrooms Movie Ladderback Restaurant Chair',
    author: 'fordev3d',
    license: 'CC BY 4.0',
    source: 'https://sketchfab.com/3d-models/backrooms-movie-ladderback-restaurant-chair-1ce6e2e3f9914fa49e6b20264b52438f',
    changed: true,
  },
  {
    title: 'Backrooms Movie - Acurrate Chair Movie',
    author: 'estefannih7',
    license: 'CC BY 4.0',
    source: 'https://sketchfab.com/3d-models/backrooms-movie-acurrate-chair-movie-693de82e2d8d41e0b650208c157b23cb',
    changed: true,
  },
  {
    title: 'Backrooms Blender Kit',
    author: 'rjh41',
    license: 'CC BY 4.0',
    source: 'https://sketchfab.com/3d-models/backrooms-blender-kit-89fad66d968e44aabedf65ac5a06f877',
    changed: true,
  },
  {
    title: 'Window [Backrooms]',
    author: 'SamelCookie',
    license: 'CC BY 4.0',
    source: 'https://sketchfab.com/3d-models/window-backrooms-3168eac4cca9477e92c4dbc06d9d82f4',
    changed: true,
  },
  {
    title: 'GAME READY BACKROOMS ASSET PACK VOL. 2',
    author: 'Oxygen3D',
    license: 'CC BY 4.0',
    source: 'https://sketchfab.com/3d-models/game-ready-backrooms-asset-pack-vol-2-4d0ee1ba795140b69288819764db10e8',
    changed: true,
  },
  {
    title: 'Worm Dossier M.E.G Game Ready',
    author: 'NightmareBunny',
    license: 'CC BY 4.0',
    source: 'https://sketchfab.com/3d-models/worm-dossier-meg-game-ready-e94be6e9166440e69bbfd58be613957e',
    changed: true,
  },
  {
    title: 'Kiosk Machine - Retro Horror Vending Automat',
    author: 'ZwiebelGames',
    license: 'CC BY 4.0',
    source: 'https://sketchfab.com/3d-models/kiosk-machine-retro-horror-vending-automat-300c0c705eea4c0f9d510021c847646f',
    changed: true,
  },
  {
    title: 'Backrooms Movie : Hazmat',
    author: 'Set Planer',
    license: 'CC BY 4.0',
    source: 'https://sketchfab.com/3d-models/backrooms-movie-hazmat-997c1fa3c2a54a62bc27b8a8b21985fe',
    changed: true,
  },
  {
    title: 'Async Flight Case',
    author: 'OmarVFX',
    license: 'CC BY 4.0',
    source: 'https://sketchfab.com/3d-models/async-flight-case-0019eb94f708434b856890c70cc625fa',
    changed: true,
  },
  {
    title: "Yasu's Backrooms Material Pack, Wallpaper 04",
    author: '@mvyasu',
    license: 'CC BY 4.0',
    source: 'https://github.com/avbr1982-png/yasus-backrooms-materials',
    changed: true,
  },
  {
    title: 'Rooftop Access Hatch',
    author: 'tevy.dev',
    license: 'CC0 1.0',
    source: 'https://tevy.dev/models/rooftop-access-hatch',
    changed: true,
  },
  {
    title: 'Ladder Sectioned 01',
    author: 'MP',
    license: 'CC0 1.0',
    source: 'https://polyhaven.com/a/ladder_sectioned_01',
    changed: true,
  },
  {
    title: 'Television 02',
    author: 'Benny Weimer',
    license: 'CC0 1.0',
    source: 'https://polyhaven.com/a/television_02',
    changed: true,
  },
  {
    title: 'Sofa 01',
    author: 'Kirill Sannikov',
    license: 'CC0 1.0',
    source: 'https://polyhaven.com/a/Sofa_01',
    changed: true,
  },
  {
    title: 'Sofa 02',
    author: 'Kirill Sannikov',
    license: 'CC0 1.0',
    source: 'https://polyhaven.com/a/sofa_02',
    changed: true,
  },
  {
    title: 'Green Chair 01',
    author: 'Kirill Sannikov',
    license: 'CC0 1.0',
    source: 'https://polyhaven.com/a/GreenChair_01',
    changed: true,
  },
  {
    title: 'Painted Wooden Cabinet',
    author: 'Kirill Sannikov',
    license: 'CC0 1.0',
    source: 'https://polyhaven.com/a/painted_wooden_cabinet',
    changed: true,
  },
  {
    title: 'Painted Wooden Chair 02',
    author: 'Kirill Sannikov',
    license: 'CC0 1.0',
    source: 'https://polyhaven.com/a/painted_wooden_chair_02',
    changed: true,
  },
  {
    title: 'Vintage Wooden Drawer 01',
    author: 'James Ray Cock',
    license: 'CC0 1.0',
    source: 'https://polyhaven.com/a/vintage_wooden_drawer_01',
    changed: true,
  },
  {
    title: 'Wooden Table 02',
    author: 'Fran Calvente',
    license: 'CC0 1.0',
    source: 'https://polyhaven.com/a/WoodenTable_02',
    changed: true,
  },
  {
    title: 'Carpet011',
    author: 'ambientCG',
    license: 'CC0 1.0',
    source: 'https://ambientcg.com/view?id=Carpet011',
    changed: true,
  },
  {
    title: 'Backrooms textures',
    author: 'amini-allight',
    license: 'CC0 1.0',
    source: 'https://github.com/amini-allight/backrooms-textures',
    changed: true,
  },
  {
    title: 'Creepy (CrEEP)',
    author: 'TokyoGeisha',
    license: 'CC0 1.0',
    source: 'https://opengameart.org/content/creepy',
    changed: true,
  },
  {
    title: 'Barlow Condensed',
    author: 'The Barlow Project Authors',
    license: 'SIL Open Font License 1.1',
    source: 'https://github.com/jpt/barlow/blob/main/OFL.txt',
  },
  {
    title: 'IBM Plex Mono',
    author: 'IBM Corp.',
    license: 'SIL Open Font License 1.1',
    source: 'https://github.com/IBM/plex/blob/master/LICENSE.txt',
  },
  {
    title: 'Aileron Regular',
    author: 'Sora Sagano',
    license: 'CC0 1.0',
    source: 'https://fontsource.org/fonts/aileron/about',
  },
  {
    title: 'Basis Universal transcoder',
    author: 'Binomial LLC',
    license: 'Apache License 2.0',
    source: 'https://github.com/BinomialLLC/basis_universal',
  },
  {
    title: 'Three.js',
    author: 'Three.js contributors',
    license: 'MIT',
    source: 'https://github.com/mrdoob/three.js',
  },
]

/** Render the attribution list once and open it from the menu and pause screen. */
export function bindCredits() {
  const dialog = document.querySelector<HTMLDialogElement>('#credits')
  const trigger = document.getElementById('show-credits')
  const list = document.getElementById('credits-list')
  if (!dialog || !trigger || !list) return
  if (!list.childElementCount) {
    for (const credit of CREDITS) {
      const item = document.createElement('li')
      const title = document.createElement('strong')
      title.textContent = credit.title
      const meta = document.createElement('span')
      meta.textContent = `${credit.author} · ${credit.license}${credit.changed ? ` · ${t('creditsChanged')}` : ''}`
      const source = document.createElement('small')
      source.textContent = credit.source
      item.append(title, meta, source)
      list.append(item)
    }
  }
  trigger.addEventListener('click', () => showDialog(dialog, trigger, document.getElementById('credits-title') ?? undefined))
}
