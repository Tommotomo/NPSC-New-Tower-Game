// Canonical originals and their local WebP copies from the Tower Atlas.
const portraits = [
  ["차무연", "npc-01.webp", "https://i.ibb.co/8n1nqvBZ/1.png"],
  ["사현서", "npc-02.webp", "https://i.ibb.co/Hpdcjfr5/2.png"],
  ["사현우", "npc-03.webp", "https://i.ibb.co/1tXwTwVy/3.png"],
  ["원새벽", "npc-04.webp", "https://i.ibb.co/xtxgfnRf/4.png"],
  ["사공묵", "npc-05.webp", "https://i.ibb.co/dw0w4JHC/16.png"],
  ["백해든", "npc-06.webp", "https://i.ibb.co/S779W0jW/18.png"],
  ["위재이", "npc-07.webp", "https://i.ibb.co/q3PpCNQ7/17.png"],
  ["편도아", "npc-08.webp", "https://i.ibb.co/HLjh221X/5.png"],
  ["단우주", "npc-09.webp", "https://i.ibb.co/mrmwSc7d/7.png"],
  ["하늘", "npc-10.webp", "https://i.ibb.co/fYs0qKgS/15.png"],
  ["남라온", "npc-11.webp", "https://i.ibb.co/93rmW7St/9.png"],
  ["채이레", "npc-12.webp", "https://i.ibb.co/2084X54H/13.png"],
  ["도의현", "npc-13.webp", "https://i.ibb.co/6c6rjQPH/0273c13b-1280-4440-b4a9-26e2e9f3e08e.png"],
  ["위새봄", "npc-14.webp", "https://i.ibb.co/LD6gZmbT/14.png"],
  ["해원결", "npc-15.webp", "https://i.ibb.co/0p2xVCkQ/8.png"],
  ["천태율", "npc-16.webp", "https://i.ibb.co/Kp2cXy34/21.png"],
  ["권파도", "npc-17.webp", "https://i.ibb.co/BM9q0Xn/22.png"],
  ["연혜성", "npc-18.webp", "https://i.ibb.co/VYZfqL7v/12.png"],
  ["주연호", "npc-19.webp", "https://i.ibb.co/21S8Q8sR/11.png"],
  ["태사랑", "npc-20.webp", "https://i.ibb.co/dJH0nYBT/10.png"],
  ["명이한", "npc-21.webp", "https://i.ibb.co/RTJzK8Zj/27.png"],
  ["탁나비", "npc-22.webp", "https://i.ibb.co/Q34qh92x/26.png"],
  ["남궁헌", "npc-23.webp", "https://i.ibb.co/M56GpyCY/23.png"],
  ["강서하", "npc-24.webp", "https://i.ibb.co/fzLZgtWW/25.png"],
  ["모세", "npc-25.webp", "https://i.ibb.co/TB8Cj5YF/20.png"],
  ["미리암", "npc-26.webp", "https://i.ibb.co/nqLq8xtd/6.png"],
  ["카인", "npc-27.webp", "https://i.ibb.co/wFRCsYNX/19.png"],
];
// 비공식 NPC 실루엣 초상 (흉상 l/m/s + 전신 portraits-full 보관).
const unofficialPortraits = [
  ["NPC01", "마고", "npc-r01.webp", "50% 14%"],
  ["NPC02", "울바", "npc-r02.webp", "50% 4%"],
  ["NPC03", "보리 영감", "npc-r03.webp", "50% 8%"],
  ["NPC04", "도톰", "npc-r04.webp", "44% 10%"],
  ["NPC05", "핀", "npc-r05.webp", "50% 6%"],
  ["NPC06", "소해", "npc-r06.webp", "48% 8%"],
  ["NPC07", "모로", "npc-r07.webp", "52% 16%"],
  ["NPC08", "오디", "npc-r08.webp", "50% 14%"],
  ["NPC09", "도레", "npc-r09.webp", "48% 12%"],
  ["NPC10", "티스푼 경", "npc-r10.webp", "50% 10%"],
  ["NPC11", "쿠두니", "npc-r11.webp", "50% 6%"],
];
// 도시록에 새로 올린 인물 가운데 아직 그림이 없는 사람. 그림이 오기 전까지 실루엣을 쓴다.
export const PORTRAIT_PENDING = Object.freeze(['윤가람']);
export const PORTRAIT_SIZES = Object.freeze(['s', 'm', 'l']);
export const NPC_PORTRAITS = Object.freeze({
  ...Object.fromEntries(portraits.map(([name,,source])=>[name,source])),
  ...Object.fromEntries(unofficialPortraits.map(([,name,file])=>[name,`./assets/portraits/${file}`])),
});
export const EXTRA_NPC_PORTRAIT = './assets/portraits/npc-extra-silhouette.webp';
const localFiles = new Map(portraits.map(([,file,source])=>[source,{file,cutout:true}]));
const randomById = new Map();
const randomByName = new Map();
for (const [npcId, name, file, bannerPos] of unofficialPortraits) {
  const source = `./assets/portraits/${file}`;
  const meta = {npcId, name, file, bannerPos, cutout: false};
  localFiles.set(source, meta);
  randomById.set(npcId, meta);
  randomByName.set(name, meta);
}
const sizeSubdir = size => (size === 's' || size === 'm') ? `${size}/` : '';

export function localNpcPortrait(source, {size = 'l', cutout = false} = {}) {
  const entry = localFiles.get(source);
  if (!entry) return '';
  const base = (cutout && entry.cutout) ? './assets/portraits-cutout/' : './assets/portraits/';
  return `${base}${sizeSubdir(size)}${entry.file}`;
}

export function fullNpcPortrait(nameOrId) {
  if (typeof nameOrId !== 'string') return '';
  const key = nameOrId.trim().replace(/^[「『"']|[」』"']$/gu, '');
  const entry = randomById.get(key) || randomByName.get(key);
  return entry ? `./assets/portraits-full/${entry.file}` : '';
}

export function towerNpcPortrait(npcId, {size = 'm', full = false} = {}) {
  const entry = randomById.get(npcId);
  if (!entry) return '';
  return full ? `./assets/portraits-full/${entry.file}` : `./assets/portraits/${sizeSubdir(size)}${entry.file}`;
}

export function towerNpcBannerFocus(npcId) {
  return randomById.get(npcId)?.bannerPos || '50% 12%';
}

export function extraNpcPortrait(size = 'l') {
  return `./assets/portraits/${sizeSubdir(size)}npc-extra-silhouette.webp`;
}

export function npcPortraitUrl(name) {
  if (typeof name !== 'string') return '';
  const key = name.trim().replace(/^[「『"']|[」』"']$/gu, '');
  return Object.hasOwn(NPC_PORTRAITS, key) ? NPC_PORTRAITS[key] : '';
}
